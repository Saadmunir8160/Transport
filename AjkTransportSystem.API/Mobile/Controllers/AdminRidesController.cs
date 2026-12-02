using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Mobile.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Controllers
{
    public record VerificationBody(string Decision, string? Reason);
    public record FareBody(double BaseFare, double PerKm, double PerMin, int MinimumFare, int? MaximumFare, int Seats, bool Active, bool IsDemo);
    public record CityPatch(bool? Enabled, bool? Visible, double? RadiusKm, string? BookingMode, List<string>? PaymentMethods, List<string>? VehicleCategories, bool? PickupEnabled, bool? DropoffEnabled);
    public record PaymentSwitches(Dictionary<string, bool> Enabled);
    public record ComplaintPatch(string Status, string? AdminNote);

    /// <summary>
    /// Ride-hailing administration for the web dashboard (SuperAdmin / Admin):
    /// driver applications, rides, fares, bidding limits, cities, payments, complaints.
    /// </summary>
    [Route("m/api/admin")]
    [Authorize(Roles = "SuperAdmin,Admin")]
    public class MobileAdminController : MobileControllerBase
    {
        private readonly AppDbContext _db;
        private readonly RideViews _views;
        private readonly SettingsService _settings;
        private readonly PaymentService _payments;
        private readonly RideAudit _audit;
        private readonly RideNotifier _notify;
        private readonly RideRealtime _rt;
        private readonly IConfiguration _config;
        private readonly IWebHostEnvironment _env;

        public MobileAdminController(AppDbContext db, RideViews views, SettingsService settings, PaymentService payments, RideAudit audit, RideNotifier notify, RideRealtime rt, IConfiguration config, IWebHostEnvironment env)
        {
            _db = db;
            _views = views;
            _settings = settings;
            _payments = payments;
            _audit = audit;
            _notify = notify;
            _rt = rt;
            _config = config;
            _env = env;
        }

        [HttpGet("overview")]
        public async Task<IActionResult> Overview()
        {
            var since = DateTime.UtcNow.Date;
            return Ok(new
            {
                driversPending = await _db.DriverProfiles.CountAsync(d => d.VerificationStatus == "pending"),
                driversApproved = await _db.DriverProfiles.CountAsync(d => d.VerificationStatus == "approved"),
                driversOnline = await _db.DriverProfiles.CountAsync(d => d.IsOnline),
                ridesActive = await _db.Rides.CountAsync(r => r.Status == "searching" || r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress"),
                ridesToday = await _db.Rides.CountAsync(r => r.CreatedAt >= since),
                completedToday = await _db.Rides.CountAsync(r => r.Status == "completed" && r.CompletedAt >= since),
                cashPending = await _db.RidePayments.CountAsync(p => p.Method == "cash" && p.Status == "pending"),
                complaintsOpen = await _db.RideComplaints.CountAsync(c => c.Status != "resolved"),
            });
        }

        // ------------------------------------------------------------------ drivers

        private async Task<object> DriverRow(DriverProfile d)
        {
            var u = await _db.Users.IgnoreQueryFilters().AsNoTracking().Where(x => x.UserId == d.UserId).Select(x => new { x.Name, x.Phone, x.Email, x.Status }).FirstOrDefaultAsync();
            var docs = await _db.DriverDocuments.AsNoTracking().Where(x => x.DriverProfileId == d.Id).ToListAsync();
            var rating = await _views.RatingOf(d.UserId);
            return new
            {
                id = d.Id.ToString(),
                userId = d.UserId.ToString(),
                name = u?.Name ?? "",
                phone = u?.Phone,
                email = u?.Email,
                accountStatus = u?.Status ?? "Active",
                cnic = d.Cnic,
                vehicle = RideViews.Vehicle(d),
                verificationStatus = d.VerificationStatus,
                rejectionReason = d.RejectionReason,
                verifiedAt = Json.Ms(d.VerifiedAt),
                isOnline = d.IsOnline,
                isBusy = d.IsBusy,
                position = d.Lat is double la && d.Lng is double lo ? new { lat = la, lng = lo, at = Json.Ms(d.LastLocationAt) } : null,
                completedTrips = d.CompletedTrips,
                rating = rating.Avg,
                ratingCount = rating.Count,
                documents = docs.Select(x => new { id = x.Id.ToString(), kind = x.Kind, status = x.Status, mimeType = x.MimeType, size = x.Size, uploadedAt = Json.Ms(x.UploadedAt) }),
                createdAt = Json.Ms(d.CreatedAt),
            };
        }

        [HttpGet("drivers")]
        public async Task<IActionResult> Drivers([FromQuery] string? status)
        {
            var q = _db.DriverProfiles.AsNoTracking();
            if (!string.IsNullOrEmpty(status)) q = q.Where(d => d.VerificationStatus == status);
            var list = await q.OrderByDescending(d => d.CreatedAt).Take(200).ToListAsync();
            var rows = new List<object>();
            foreach (var d in list) rows.Add(await DriverRow(d));
            return Ok(rows);
        }

        [HttpGet("drivers/{id:int}")]
        public async Task<IActionResult> Driver(int id) =>
            Ok(await DriverRow(await _db.DriverProfiles.AsNoTracking().FirstOrDefaultAsync(d => d.Id == id) ?? throw ApiException.NotFound("Driver not found")));

        [HttpPost("drivers/{id:int}/verification")]
        public async Task<IActionResult> Verify(int id, VerificationBody b)
        {
            var d = await _db.DriverProfiles.FirstOrDefaultAsync(x => x.Id == id) ?? throw ApiException.NotFound("Driver not found");
            var reason = (b.Reason ?? "").Trim();
            if (b.Decision is not ("approve" or "reject" or "suspend")) throw Invalid("decision", "approve, reject or suspend");
            if (b.Decision != "approve" && reason.Length < 3) throw Invalid("reason", "Give the driver a reason");
            d.VerificationStatus = b.Decision switch { "approve" => "approved", "reject" => "rejected", _ => "suspended" };
            d.RejectionReason = b.Decision == "approve" ? null : reason;
            d.VerifiedAt = DateTime.UtcNow;
            d.VerifiedBy = UserId;
            if (b.Decision != "approve") d.IsOnline = false;
            await _db.DriverDocuments.Where(x => x.DriverProfileId == id).ExecuteUpdateAsync(s => s.SetProperty(x => x.Status, b.Decision == "approve" ? "approved" : "rejected"));
            await _db.SaveChangesAsync();
            await _audit.Write(UserId, $"driver.{d.VerificationStatus}", "DriverProfile", id.ToString(), new { reason });
            var title = d.VerificationStatus switch
            {
                "approved" => new Bilingual("You are approved", "آپ کی منظوری ہو گئی"),
                "rejected" => new Bilingual("Documents not accepted", "دستاویزات قبول نہیں ہوئیں"),
                _ => new Bilingual("Driver account suspended", "ڈرائیور اکاؤنٹ معطل"),
            };
            var body = d.VerificationStatus == "approved"
                ? new Bilingual("You can go online and receive rides.", "اب آپ آن لائن ہو کر سواریاں لے سکتے ہیں۔")
                : new Bilingual(reason, reason);
            await _notify.Notify(d.UserId, "driver.verification", title, body);
            return Ok(await DriverRow(d));
        }

        /// <summary>A driver's document photo. Private: admins only, never cached, every access audited.</summary>
        [HttpGet("documents/{id:int}/file")]
        public async Task<IActionResult> DocumentFile(int id)
        {
            var doc = await _db.DriverDocuments.AsNoTracking().FirstOrDefaultAsync(d => d.Id == id) ?? throw ApiException.NotFound("Document not found");
            var path = Path.Combine(MobileMeController.DocumentDir(_config, _env), doc.StorageKey);
            if (!System.IO.File.Exists(path)) throw ApiException.NotFound("File missing");
            await _audit.Write(UserId, "driver.document_viewed", "DriverDocument", id.ToString(), new { doc.Kind, driver = doc.DriverProfileId });
            Response.Headers.CacheControl = "no-store";
            return PhysicalFile(path, doc.MimeType);
        }

        // ------------------------------------------------------------------ rides

        [HttpGet("rides")]
        public async Task<IActionResult> Rides([FromQuery] string? status, [FromQuery] int limit = 100)
        {
            var q = _db.Rides.AsNoTracking();
            if (status == "active") q = q.Where(r => r.Status == "searching" || r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress");
            else if (!string.IsNullOrEmpty(status)) q = q.Where(r => r.Status == status);
            var list = await q.OrderByDescending(r => r.CreatedAt).Take(Math.Clamp(limit, 1, 500)).ToListAsync();
            var userIds = list.Select(r => r.PassengerId).Distinct().ToList();
            var names = await _db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => userIds.Contains(u.UserId)).Select(u => new { u.UserId, u.Name }).ToListAsync();
            var driverIds = list.Where(r => r.DriverProfileId != null).Select(r => r.DriverProfileId!.Value).Distinct().ToList();
            var drivers = await (from d in _db.DriverProfiles.AsNoTracking()
                                 join u in _db.Users.IgnoreQueryFilters().AsNoTracking() on d.UserId equals u.UserId
                                 where driverIds.Contains(d.Id)
                                 select new { d.Id, u.Name, d.VehiclePlate }).ToListAsync();
            return Ok(list.Select(r => new
            {
                id = r.Id.ToString(),
                reference = "AJ-" + r.Id.ToString("N")[^6..].ToUpperInvariant(),
                status = r.Status,
                category = r.Category,
                bookingMode = r.BookingMode,
                cityId = r.CityId,
                from = r.PickupLabel,
                to = r.DropoffLabel,
                distanceKm = r.RouteKm,
                fareEstimate = r.FareEstimateTotal,
                offeredFare = r.OfferedFare,
                agreedFare = r.AgreedFare,
                fareFinal = r.FareFinal,
                paymentMethod = r.PaymentMethod,
                hasComment = r.Comment.Length > 0,
                passenger = names.FirstOrDefault(n => n.UserId == r.PassengerId)?.Name ?? "",
                driver = r.DriverProfileId is int did ? drivers.FirstOrDefault(d => d.Id == did) is { } dd ? $"{dd.Name} ({dd.VehiclePlate})" : null : null,
                createdAt = Json.Ms(r.CreatedAt),
            }));
        }

        [HttpGet("rides/{id}")]
        public async Task<IActionResult> Ride(string id)
        {
            var rideId = Guid.TryParse(id, out var g) ? g : throw ApiException.NotFound("Ride not found");
            var r = await _db.Rides.AsNoTracking().FirstOrDefaultAsync(x => x.Id == rideId) ?? throw ApiException.NotFound("Ride not found");
            var bids = await _db.RideBids.AsNoTracking().Where(b => b.RideId == rideId).OrderBy(b => b.CreatedAt).ToListAsync();
            var bidViews = new List<object>();
            foreach (var b in bids) bidViews.Add(await _views.Bid(b));
            var payment = await _db.RidePayments.AsNoTracking().FirstOrDefaultAsync(p => p.RideId == rideId);
            return Ok(new
            {
                ride = await _views.Ride(r, "admin"),
                bids = bidViews,
                driversAsked = await _db.RideDriverMarks.CountAsync(m => m.RideId == rideId && m.Notified),
                payment = payment == null ? null : PaymentService.ViewWithEvents(payment),
                complaints = await _db.RideComplaints.AsNoTracking().Where(c => c.RideId == rideId).Select(c => new { id = c.Id, c.Category, c.Message, c.Status, c.AdminNote }).ToListAsync(),
            });
        }

        // ------------------------------------------------------------------ fares & settings

        [HttpGet("fares")]
        public async Task<IActionResult> Fares()
        {
            var fares = await _db.RideFares.AsNoTracking().ToListAsync();
            return Ok(RideService.Categories.Select(c => fares.FirstOrDefault(f => f.Category == c) is { } f
                ? (object)new { category = c, configured = true, f.BaseFare, f.PerKm, f.PerMin, f.MinimumFare, f.MaximumFare, f.Seats, f.Active, f.IsDemo, f.Version, updatedAt = Json.Ms(f.UpdatedAt) }
                : new { category = c, configured = false }));
        }

        [HttpPut("fares/{category}")]
        public async Task<IActionResult> SaveFare(string category, FareBody b)
        {
            if (!RideService.Categories.Contains(category)) throw ApiException.NotFound("Unknown vehicle type");
            if (b.BaseFare < 0 || b.PerKm < 0 || b.PerMin < 0 || b.MinimumFare < 0) throw Invalid("fare", "Rates can't be negative");
            if (b.MaximumFare is int max && max < b.MinimumFare) throw Invalid("maximumFare", "Must be at least the minimum fare");
            if (b.Seats is < 1 or > 8) throw Invalid("seats", "1-8");
            var f = await _db.RideFares.FirstOrDefaultAsync(x => x.Category == category);
            if (f == null)
            {
                f = new RideFare { Category = category };
                _db.RideFares.Add(f);
            }
            else f.Version++;
            f.BaseFare = b.BaseFare;
            f.PerKm = b.PerKm;
            f.PerMin = b.PerMin;
            f.MinimumFare = b.MinimumFare;
            f.MaximumFare = b.MaximumFare;
            f.Seats = b.Seats;
            f.Active = b.Active;
            f.IsDemo = b.IsDemo;
            f.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            await _audit.Write(UserId, "fare.updated", "RideFare", category, b);
            return Ok(f);
        }

        [HttpGet("settings/bidding")]
        public async Task<IActionResult> Bidding() => Ok(await _settings.Bidding());

        [HttpPut("settings/bidding")]
        public async Task<IActionResult> SaveBidding(BiddingSettings b)
        {
            if (b.Validate() is string err) throw Invalid("bidding", err);
            await _settings.SaveBidding(b);
            await _audit.Write(UserId, "settings.bidding_changed", "RideSetting", "bidding", b);
            return Ok(b);
        }

        [HttpGet("settings/payments")]
        public async Task<IActionResult> Payments()
        {
            var s = await _settings.Payments();
            return Ok(PaymentService.Methods.Select(m => new { method = m, gateway = PaymentService.GatewayState(m), enabled = s.Enabled.GetValueOrDefault(m) && PaymentService.GatewayState(m) == "ready" }));
        }

        [HttpPut("settings/payments")]
        public async Task<IActionResult> SavePayments(PaymentSwitches b)
        {
            foreach (var (m, on) in b.Enabled)
            {
                if (!PaymentService.Methods.Contains(m)) throw Invalid(m, "Unknown method");
                if (on && PaymentService.GatewayState(m) != "ready")
                    throw new ApiException(422, "gateway_not_configured", $"{m} is not configured: merchant credentials and the gateway integration are needed first");
            }
            var current = await _settings.Payments();
            var next = new Dictionary<string, bool>(current.Enabled);
            foreach (var (m, on) in b.Enabled) next[m] = on;
            if (!next.Any(kv => kv.Value)) throw Invalid("enabled", "At least one payment method must stay on");
            await _settings.SavePayments(new PaymentSettings { Enabled = next });
            await _audit.Write(UserId, "settings.payments_changed", "RideSetting", "payments", next);
            return await Payments();
        }

        // ------------------------------------------------------------------ cities

        [HttpGet("cities")]
        public async Task<IActionResult> Cities() => Ok(await _db.RideCities.AsNoTracking().OrderBy(c => c.SortOrder).ToListAsync());

        [HttpPut("cities/{id}")]
        public async Task<IActionResult> SaveCity(string id, CityPatch b)
        {
            var c = await _db.RideCities.FirstOrDefaultAsync(x => x.Id == id) ?? throw ApiException.NotFound("City not found");
            if (b.BookingMode != null)
            {
                if (b.BookingMode is not ("fixed" or "offers")) throw Invalid("bookingMode", "fixed or offers");
                c.BookingMode = b.BookingMode;
            }
            if (b.PaymentMethods != null)
            {
                var bad = b.PaymentMethods.FirstOrDefault(m => !PaymentService.Methods.Contains(m) || m == "card");
                if (bad != null) throw Invalid("paymentMethods", $"{bad} can't be offered");
                if (!b.PaymentMethods.Contains("cash")) throw Invalid("paymentMethods", "Cash must stay available");
                c.PaymentMethods = string.Join(',', b.PaymentMethods.Distinct());
            }
            if (b.VehicleCategories != null)
            {
                if (b.VehicleCategories.Any(v => !RideService.Categories.Contains(v))) throw Invalid("vehicleCategories", "Unknown vehicle type");
                c.VehicleCategories = string.Join(',', b.VehicleCategories.Distinct());
            }
            if (b.RadiusKm is double r)
            {
                if (r is < 1 or > 60) throw Invalid("radiusKm", "1-60 km");
                c.RadiusKm = r;
            }
            if (b.Enabled is bool en) c.Enabled = en;
            if (b.Visible is bool vi) c.Visible = vi;
            if (b.PickupEnabled is bool pe) c.PickupEnabled = pe;
            if (b.DropoffEnabled is bool de) c.DropoffEnabled = de;
            await _db.SaveChangesAsync();
            await _audit.Write(UserId, "city.updated", "RideCity", id, b);
            return Ok(c);
        }

        // ------------------------------------------------------------------ payments & complaints

        [HttpGet("payments")]
        public async Task<IActionResult> PaymentList([FromQuery] string? status, [FromQuery] string? method)
        {
            var q = _db.RidePayments.AsNoTracking();
            if (!string.IsNullOrEmpty(status)) q = q.Where(p => p.Status == status);
            if (!string.IsNullOrEmpty(method)) q = q.Where(p => p.Method == method);
            var list = await q.OrderByDescending(p => p.CreatedAt).Take(200).ToListAsync();
            var all = await _db.RidePayments.AsNoTracking().GroupBy(p => p.Status).Select(g => new { status = g.Key, count = g.Count(), amount = g.Sum(p => p.Amount) }).ToListAsync();
            return Ok(new { items = list.Select(PaymentService.ViewWithEvents), totals = all });
        }

        [HttpGet("complaints")]
        public async Task<IActionResult> Complaints([FromQuery] string? status) =>
            Ok(await _db.RideComplaints.AsNoTracking().Where(c => status == null || c.Status == status).OrderByDescending(c => c.CreatedAt).Take(200)
                .Select(c => new { id = c.Id, rideId = c.RideId.ToString(), c.Category, c.Message, c.Status, c.AdminNote, createdAt = c.CreatedAt }).ToListAsync());

        [HttpPatch("complaints/{id:int}")]
        public async Task<IActionResult> UpdateComplaint(int id, ComplaintPatch b)
        {
            var c = await _db.RideComplaints.FirstOrDefaultAsync(x => x.Id == id) ?? throw ApiException.NotFound("Complaint not found");
            if (b.Status is not ("open" or "in_review" or "resolved")) throw Invalid("status", "open, in_review or resolved");
            if (b.Status == "resolved" && string.IsNullOrWhiteSpace(b.AdminNote)) throw Invalid("adminNote", "Write what was done; the passenger receives it");
            c.Status = b.Status;
            c.AdminNote = b.AdminNote?.Trim();
            await _db.SaveChangesAsync();
            if (b.Status == "resolved")
                await _notify.Notify(c.PassengerId, "complaint.resolved", new("Your report was resolved", "آپ کی شکایت حل ہو گئی"), new(c.AdminNote!, c.AdminNote!));
            await _audit.Write(UserId, "complaint.updated", "RideComplaint", id.ToString(), new { b.Status });
            return Ok(c);
        }

        /// <summary>Online drivers and active rides for the live map.</summary>
        [HttpGet("live")]
        public async Task<IActionResult> Live()
        {
            var drivers = await _db.DriverProfiles.AsNoTracking().Where(d => d.IsOnline && d.Lat != null)
                .Select(d => new { id = d.Id.ToString(), lat = d.Lat, lng = d.Lng, heading = d.Heading, busy = d.IsBusy, category = d.VehicleCategory, plate = d.VehiclePlate, at = d.LastLocationAt }).ToListAsync();
            var rides = await _db.Rides.AsNoTracking().Where(r => r.Status == "searching" || r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress")
                .Select(r => new { id = r.Id.ToString(), status = r.Status, pickup = new { lat = r.PickupLat, lng = r.PickupLng, label = r.PickupLabel }, dropoff = new { lat = r.DropoffLat, lng = r.DropoffLng, label = r.DropoffLabel } }).ToListAsync();
            return Ok(new { drivers, rides });
        }
    }
}
