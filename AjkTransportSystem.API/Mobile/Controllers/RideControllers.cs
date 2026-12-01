using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Mobile.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Controllers
{
    public record ReasonBody(string? Reason);
    public record RateBody(int Stars, string? Feedback);
    public record AmountBody(int Amount);
    public record ComplaintBody(string Category, string Message);

    /// <summary>Passenger rides: quote, request, live offers, cancel, rate, history.</summary>
    [Route("m/api/rides")]
    [Authorize]
    public class MobileRidesController : MobileControllerBase
    {
        private readonly RideService _rides;
        private readonly RideDispatch _dispatch;
        private readonly RideViews _views;
        private readonly IServiceProvider _sp;

        public MobileRidesController(RideService rides, RideDispatch dispatch, RideViews views, IServiceProvider sp)
        {
            _rides = rides;
            _dispatch = dispatch;
            _views = views;
            _sp = sp;
        }

        private static Guid Id(string id) => Guid.TryParse(id, out var g) ? g : throw ApiException.NotFound("Ride not found");

        private async Task<object> View(Ride r) => await _views.Ride(r, "passenger");

        [HttpPost("quote")]
        public async Task<IActionResult> Quote(QuoteInput body) => Ok(await _rides.CreateQuote(UserId, body));

        [HttpPost]
        public async Task<IActionResult> RequestRide(RideRequestInput body) =>
            StatusCode(201, await View(await _rides.RequestRide(UserId, body, Request.Headers["Idempotency-Key"].ToString())));

        [HttpGet("active")]
        public async Task<IActionResult> Active() => Ok(await _rides.ActiveOfPassenger(UserId) is { } r ? await View(r) : null);

        [HttpGet("history")]
        public async Task<IActionResult> History()
        {
            var list = new List<object>();
            foreach (var r in await _rides.PassengerHistory(UserId)) list.Add(await View(r));
            return Ok(list);
        }

        [HttpGet("nearby")]
        public async Task<IActionResult> Nearby([FromQuery] double lat, [FromQuery] double lng, [FromQuery] string? category) =>
            Ok(await _rides.Nearby(lat, lng, string.IsNullOrEmpty(category) ? null : category));

        [HttpGet("{id}")]
        public async Task<IActionResult> Get(string id) => Ok(await View(await _rides.ForPassenger(UserId, Id(id))));

        [HttpPost("{id}/cancel")]
        public async Task<IActionResult> Cancel(string id, ReasonBody body) => Ok(await View(await _rides.PassengerCancel(UserId, Id(id), (body.Reason ?? "").Trim())));

        [HttpPost("{id}/rate")]
        public async Task<IActionResult> Rate(string id, RateBody body) => Ok(await View(await _rides.PassengerRates(UserId, Id(id), body.Stars, body.Feedback)));

        [HttpPost("{id}/complaint")]
        public async Task<IActionResult> Complaint(string id, ComplaintBody body) => StatusCode(201, await _rides.Complaint(UserId, Id(id), body.Category, body.Message));

        // offers mode
        [HttpGet("{id}/bids")]
        public async Task<IActionResult> Bids(string id) => Ok(await _dispatch.ListBids(_sp, UserId, Id(id)));

        [HttpPost("{id}/bids/{bidId}/accept")]
        public async Task<IActionResult> AcceptBid(string id, string bidId) =>
            Ok(await View(await _dispatch.AcceptBid(_sp, UserId, Id(id), Guid.TryParse(bidId, out var b) ? b : throw ApiException.NotFound("Offer not found"))));

        [HttpPost("{id}/bids/{bidId}/decline")]
        public async Task<IActionResult> DeclineBid(string id, string bidId)
        {
            await _dispatch.DeclineBid(_sp, UserId, Id(id), Guid.TryParse(bidId, out var b) ? b : throw ApiException.NotFound("Offer not found"));
            return NoContent();
        }

        [HttpPatch("{id}/offer")]
        public async Task<IActionResult> ChangeOffer(string id, AmountBody body) => Ok(await View(await _dispatch.ChangeOffer(_sp, UserId, Id(id), body.Amount)));
    }

    public record OnlineBody(bool Online, LatLng? Location);
    public record LocationBody(double Lat, double Lng, double? Heading, double? Accuracy);
    public record PinBody(string Pin);

    /// <summary>Driver side: online status, GPS, offers and requests, the trip lifecycle, earnings.</summary>
    [Route("m/api/driver")]
    [Authorize]
    public class MobileDriverController : MobileControllerBase
    {
        private readonly AppDbContext _db;
        private readonly RideService _rides;
        private readonly RideDispatch _dispatch;
        private readonly RideViews _views;
        private readonly DriverLocationService _locations;
        private readonly RideAudit _audit;
        private readonly IServiceProvider _sp;

        public MobileDriverController(AppDbContext db, RideService rides, RideDispatch dispatch, RideViews views, DriverLocationService locations, RideAudit audit, IServiceProvider sp)
        {
            _db = db;
            _rides = rides;
            _dispatch = dispatch;
            _views = views;
            _locations = locations;
            _audit = audit;
            _sp = sp;
        }

        private static Guid Id(string id) => Guid.TryParse(id, out var g) ? g : throw ApiException.NotFound("Trip not found");

        /// <summary>The signed-in account's driver profile; driver actions need driver mode.</summary>
        private async Task<DriverProfile> Driver(bool approved = true)
        {
            if (Mode != "driver") throw ApiException.Forbidden("Switch to driver mode first");
            var d = await _db.DriverProfiles.FirstOrDefaultAsync(x => x.UserId == UserId) ?? throw new ApiException(403, "not_driver", "This account is not registered as a driver yet");
            if (approved && d.VerificationStatus != "approved") throw new ApiException(403, "not_verified", "Your documents are still being checked");
            return d;
        }

        private async Task<object> View(Ride r) => await _views.Ride(r, "driver");

        [HttpPost("online")]
        public async Task<IActionResult> Online(OnlineBody b)
        {
            var d = await Driver(approved: b.Online);
            if (b.Online)
            {
                var status = await _db.Users.IgnoreQueryFilters().Where(u => u.UserId == UserId).Select(u => u.Status).FirstAsync();
                if (!AppAuthService.IsActiveStatus(status)) throw ApiException.Forbidden("This account is blocked");
                if (await _db.Rides.AnyAsync(r => r.PassengerId == UserId && (r.Status == "searching" || r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress")))
                    throw ApiException.Conflict("ride_in_progress", "Finish your own ride before going online");
                if (b.Location != null)
                {
                    d.Lat = b.Location.Lat;
                    d.Lng = b.Location.Lng;
                    d.LastLocationAt = DateTime.UtcNow;
                }
                else if (d.LastLocationAt == null || (DateTime.UtcNow - d.LastLocationAt.Value).TotalSeconds > 60)
                    throw new ApiException(400, "no_location", "Turn on location to go online");
                d.IsOnline = true;
            }
            else
            {
                if (d.IsBusy || await _rides.ActiveOfDriver(d.Id) != null) throw ApiException.Conflict("on_trip", "Finish the current trip first");
                d.IsOnline = false;
            }
            await _db.SaveChangesAsync();
            await _audit.Write(UserId, b.Online ? "driver.online" : "driver.offline", "DriverProfile", d.Id.ToString());
            return Ok(new { online = d.IsOnline });
        }

        /// <summary>REST fallback for GPS (normally the hub's DriverLocation).</summary>
        [HttpPost("location")]
        public async Task<IActionResult> Location(LocationBody b)
        {
            await Driver(approved: false);
            await _locations.Report(UserId, b.Lat, b.Lng, b.Heading ?? 0, b.Accuracy);
            return NoContent();
        }

        [HttpPost("offers/{id}/accept")]
        public async Task<IActionResult> AcceptOffer(string id)
        {
            var d = await Driver();
            return Ok(await View(await _dispatch.AcceptOffer(_sp, d.Id, Id(id))));
        }

        [HttpPost("offers/{id}/decline")]
        public async Task<IActionResult> DeclineOffer(string id)
        {
            var d = await Driver();
            await _dispatch.DeclineOffer(_sp, d.Id, Id(id));
            return NoContent();
        }

        [HttpGet("requests")]
        public async Task<IActionResult> Requests()
        {
            var d = await Driver();
            return Ok(await _dispatch.OpenRequestsForDriver(_sp, d.Id));
        }

        [HttpPost("requests/{id}/bid")]
        public async Task<IActionResult> Bid(string id, AmountBody b)
        {
            var d = await Driver();
            return StatusCode(201, await _dispatch.PlaceBid(_sp, d.Id, Id(id), b.Amount));
        }

        [HttpPost("requests/{id}/dismiss")]
        public async Task<IActionResult> Dismiss(string id)
        {
            var d = await Driver();
            await _dispatch.DismissRequest(_sp, d.Id, Id(id));
            return NoContent();
        }

        [HttpGet("trips/active")]
        public async Task<IActionResult> ActiveTrip()
        {
            var d = await Driver(approved: false);
            return Ok(await _rides.ActiveOfDriver(d.Id) is { } r ? await View(r) : null);
        }

        [HttpGet("trips/{id}")]
        public async Task<IActionResult> Trip(string id)
        {
            var d = await Driver(approved: false);
            return Ok(await View(await _rides.ForDriver(d.Id, Id(id))));
        }

        [HttpPost("trips/{id}/arrived")]
        public async Task<IActionResult> Arrived(string id)
        {
            var d = await Driver();
            return Ok(await View(await _rides.Arrived(d.Id, Id(id))));
        }

        [HttpPost("trips/{id}/start")]
        public async Task<IActionResult> Start(string id, PinBody b)
        {
            var d = await Driver();
            return Ok(await View(await _rides.StartTrip(d.Id, Id(id), b.Pin)));
        }

        [HttpPost("trips/{id}/complete")]
        public async Task<IActionResult> Complete(string id)
        {
            var d = await Driver();
            // the view carries fareFinal and fareBasis
            return Ok(await View(await _rides.CompleteTrip(d.Id, UserId, Id(id))));
        }

        [HttpPost("trips/{id}/cash-collected")]
        public async Task<IActionResult> CashCollected(string id)
        {
            var d = await Driver(approved: false);
            await _rides.CashCollected(d.Id, UserId, Id(id));
            return NoContent();
        }

        [HttpPost("trips/{id}/cancel")]
        public async Task<IActionResult> Cancel(string id, ReasonBody b)
        {
            var d = await Driver();
            await _rides.DriverCancel(d.Id, UserId, Id(id), (b.Reason ?? "").Trim());
            return NoContent();
        }

        [HttpPost("trips/{id}/rate-passenger")]
        public async Task<IActionResult> RatePassenger(string id, RateBody b)
        {
            var d = await Driver(approved: false);
            await _rides.DriverRates(d.Id, UserId, Id(id), b.Stars);
            return NoContent();
        }

        [HttpGet("earnings")]
        public async Task<IActionResult> Earnings()
        {
            var d = await Driver(approved: false);
            return Ok(await _rides.DriverEarnings(d.Id));
        }
    }

    /// <summary>Ride payments for the passenger. The app never marks a payment paid.</summary>
    [Route("m/api/payments")]
    [Authorize]
    public class MobilePaymentsController : MobileControllerBase
    {
        private readonly PaymentService _payments;

        public MobilePaymentsController(PaymentService payments)
        {
            _payments = payments;
        }

        private static Guid Id(string id) => Guid.TryParse(id, out var g) ? g : throw ApiException.NotFound("Payment not found");

        [HttpGet("{id}")]
        public async Task<IActionResult> Get(string id) => Ok(PaymentService.View(await _payments.Own(UserId, Id(id))));

        [HttpPost("{id}/checkout")]
        public async Task<IActionResult> Checkout(string id) => Ok(await _payments.StartCheckout(UserId, Id(id)));

        [HttpPost("{id}/pay-cash")]
        public async Task<IActionResult> PayCash(string id) => Ok(PaymentService.View(await _payments.SwitchToCash(UserId, Id(id))));
    }
}
