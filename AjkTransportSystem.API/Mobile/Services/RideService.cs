using System.Security.Cryptography;
using System.Text.RegularExpressions;
using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Mobile.Routing;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Services
{
    public record QuoteOption(string Category, int Seats, FareBreakdown Fare, FareLimits Limits);

    public record QuoteInput(Stop Pickup, Stop Dropoff, string Optimize);

    public record RideRequestInput(string QuoteId, string Category, string? Comment, string? PaymentMethod, int? OfferedFare);

    /// <summary>Quotes, ride requests and the trip lifecycle for passengers and drivers.</summary>
    public class RideService
    {
        public static readonly string[] Categories = { "bike", "rickshaw", "car", "car_ac" };
        public const int CommentMax = 300;
        private const int QuoteMinutes = 5;
        private static readonly string[] Active = { "searching", "accepted", "arrived", "in_progress" };

        private readonly AppDbContext _db;
        private readonly IServiceProvider _sp;
        private readonly RoadNetwork _network;
        private readonly CityService _cities;
        private readonly SettingsService _settings;
        private readonly PaymentService _payments;
        private readonly RideDispatch _dispatch;
        private readonly RideNotifier _notify;
        private readonly RideAudit _audit;

        public RideService(AppDbContext db, IServiceProvider sp, RoadNetwork network, CityService cities, SettingsService settings, PaymentService payments,
            RideDispatch dispatch, RideNotifier notify, RideAudit audit)
        {
            _db = db;
            _sp = sp;
            _network = network;
            _cities = cities;
            _settings = settings;
            _payments = payments;
            _dispatch = dispatch;
            _notify = notify;
            _audit = audit;
        }

        // ------------------------------------------------------------------ quotes

        public async Task<object> CreateQuote(int passengerId, QuoteInput input)
        {
            // only inside enabled service areas (checked here, whatever the app shows)
            var city = await _cities.AssertInService(new LatLng(input.Pickup.Lat, input.Pickup.Lng), "pickup");
            await _cities.AssertInService(new LatLng(input.Dropoff.Lat, input.Dropoff.Lng), "dropoff");
            var optimize = input.Optimize == "distance" ? "distance" : "time";
            var plan = Planner.PlanRoute(_network.Graph, new LatLng(input.Pickup.Lat, input.Pickup.Lng), new LatLng(input.Dropoff.Lat, input.Dropoff.Lng), optimize)
                ?? throw new ApiException(422, "no_route", "No route found between these points");

            var allowed = CityService.Categories(city);
            var bidding = await _settings.Bidding();
            var fares = await _db.RideFares.AsNoTracking().Where(f => f.Active).ToListAsync();
            var bookable = new List<QuoteOption>();
            var options = new List<object>();
            foreach (var category in Categories)
            {
                var f = fares.FirstOrDefault(x => x.Category == category);
                if (f == null)
                {
                    // no admin-set fare: never priced with invented numbers
                    options.Add(new { category, seats = 0, available = false, reason = "no_fare" });
                    continue;
                }
                if (!allowed.Contains(category))
                {
                    options.Add(new { category, seats = f.Seats, available = false, reason = "not_in_city" });
                    continue;
                }
                var fare = Fares.Estimate(new FareRate(f.BaseFare, f.PerKm, f.PerMin, f.MinimumFare), plan.DistanceKm, plan.DurationMin, f.IsDemo, f.Version);
                var limits = new FareLimits(f.MinimumFare, f.MaximumFare);
                bookable.Add(new QuoteOption(category, f.Seats, fare, limits));
                if (city.BookingMode == "offers")
                    options.Add(new { category, seats = f.Seats, available = true, fare, recommended = fare.Total, offer = Fares.OfferRangeFor(fare.Total, limits, bidding.MinOfferPct, bidding.MaxOfferPct) });
                else
                    options.Add(new { category, seats = f.Seats, available = true, fare });
            }

            var quote = new RideQuote
            {
                PassengerId = passengerId,
                PickupJson = Json.Write(input.Pickup),
                DropoffJson = Json.Write(input.Dropoff),
                RouteJson = Json.Write(plan),
                OptionsJson = Json.Write(bookable),
                CityId = city.Id,
                ExpiresAt = DateTime.UtcNow.AddMinutes(QuoteMinutes),
            };
            _db.RideQuotes.Add(quote);
            await _db.SaveChangesAsync();

            // road-shaped line from Google when configured; otherwise the app draws the Dijkstra path
            var roads = _sp.GetService<GoogleRoutes>();
            var shape = roads == null ? null
                : await roads.RoadShape(new LatLng(input.Pickup.Lat, input.Pickup.Lng), new LatLng(input.Dropoff.Lat, input.Dropoff.Lng));
            return new
            {
                id = quote.Id.ToString(),
                pickup = input.Pickup,
                dropoff = input.Dropoff,
                route = plan,
                shape,
                options,
                bookingMode = city.BookingMode,
                paymentMethods = await _payments.Available(city),
                expiresAt = Json.Ms(quote.ExpiresAt),
            };
        }

        // ------------------------------------------------------------------ request

        /// <summary>"Comments & wishes": plain text, no control characters, at most 300 characters.</summary>
        public static string CleanComment(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return "";
            var text = Regex.Replace(raw, @"[\u0000-\u0009\u000B-\u001F\u007F]", "");
            text = Regex.Replace(text, @"\n{3,}", "\n\n").Trim();
            if (text.Length > CommentMax)
                throw new ApiException(400, "comment_too_long", $"Comments can be up to {CommentMax} characters", new() { ["comment"] = "too long" });
            return text;
        }

        private static string Pin() => RandomNumberGenerator.GetInt32(0, 10000).ToString("D4");

        public async Task<Ride> RequestRide(int passengerId, RideRequestInput input, string idempotencyKey)
        {
            if (string.IsNullOrWhiteSpace(idempotencyKey) || !Regex.IsMatch(idempotencyKey, "^[A-Za-z0-9_-]{8,80}$"))
                throw new ApiException(400, "validation_failed", "Missing or invalid Idempotency-Key header");
            // the same key again (double tap, retry after a timeout) returns the same ride
            var existing = await _db.Rides.AsNoTracking().FirstOrDefaultAsync(r => r.PassengerId == passengerId && r.IdempotencyKey == idempotencyKey);
            if (existing != null) return existing;

            if (await _db.Rides.AnyAsync(r => r.PassengerId == passengerId && Active.Contains(r.Status)))
                throw ApiException.Conflict("active_ride_exists", "You already have a ride in progress");
            if (await _db.DriverProfiles.AnyAsync(d => d.UserId == passengerId && d.IsOnline))
                throw ApiException.Conflict("driver_online", "Go offline in driver mode before booking a ride");

            if (!Guid.TryParse(input.QuoteId, out var quoteId)) throw new ApiException(410, "quote_expired", "This price has expired. Please check again.");
            var quote = await _db.RideQuotes.AsNoTracking().FirstOrDefaultAsync(q => q.Id == quoteId && q.PassengerId == passengerId);
            if (quote == null || quote.ExpiresAt < DateTime.UtcNow) throw new ApiException(410, "quote_expired", "This price has expired. Please check again.");
            var option = Json.Read<List<QuoteOption>>(quote.OptionsJson).FirstOrDefault(o => o.Category == input.Category)
                ?? throw ApiException.BadRequest("category_unavailable", "This ride type is not available");
            var pickup = Json.Read<Stop>(quote.PickupJson);
            var dropoff = Json.Read<Stop>(quote.DropoffJson);
            // an admin may have switched the area off while the price was still valid
            var city = await _cities.AssertInService(new LatLng(pickup.Lat, pickup.Lng), "pickup");
            await _cities.AssertInService(new LatLng(dropoff.Lat, dropoff.Lng), "dropoff");
            var comment = CleanComment(input.Comment);

            var method = string.IsNullOrEmpty(input.PaymentMethod) ? "cash" : input.PaymentMethod;
            if (!(await _payments.Available(city)).Contains(method))
                throw new ApiException(422, "payment_method_unavailable", "This payment method is not available here. Please choose another.", new() { ["paymentMethod"] = method });

            var route = Json.Read<RoutePlan>(quote.RouteJson);
            var ride = new Ride
            {
                PassengerId = passengerId,
                Category = input.Category,
                CityId = city.Id,
                PickupLabel = pickup.Label,
                PickupLat = pickup.Lat,
                PickupLng = pickup.Lng,
                DropoffLabel = dropoff.Label,
                DropoffLat = dropoff.Lat,
                DropoffLng = dropoff.Lng,
                RouteJson = quote.RouteJson,
                RouteKm = route.DistanceKm,
                RouteMin = route.DurationMin,
                FareEstimateJson = Json.Write(option.Fare),
                FareEstimateTotal = option.Fare.Total,
                Pin = Pin(),
                IdempotencyKey = idempotencyKey,
                BookingMode = city.BookingMode,
                Comment = comment,
                PaymentMethod = method,
            };

            // offers mode (the city's current setting): the passenger's fare must be inside the admin's limits
            if (city.BookingMode == "offers")
            {
                var cfg = await _settings.Bidding();
                var range = Fares.OfferRangeFor(option.Fare.Total, option.Limits, cfg.MinOfferPct, cfg.MaxOfferPct);
                var offered = input.OfferedFare ?? option.Fare.Total;
                if (offered < range.Min || offered > range.Max)
                    throw new ApiException(422, "offer_out_of_range", $"Offer between Rs {range.Min} and Rs {range.Max}", new() { ["min"] = range.Min.ToString(), ["max"] = range.Max.ToString() });
                ride.OfferedFare = offered;
                ride.OfferMin = range.Min;
                ride.OfferMax = range.Max;
                ride.CounterMax = Math.Max(offered, Fares.CounterCeiling(option.Fare.Total, option.Limits, cfg.MaxCounterPct));
            }

            _db.Rides.Add(ride);
            try
            {
                await _db.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                // two identical requests raced past the first check: return the winner
                _db.Entry(ride).State = EntityState.Detached;
                return await _db.Rides.AsNoTracking().FirstAsync(r => r.PassengerId == passengerId && r.IdempotencyKey == idempotencyKey);
            }
            await _audit.Write(passengerId, ride.BookingMode == "offers" ? "trip.fare_offered" : "trip.requested", "Ride", ride.Id.ToString(),
                new { ride.OfferedFare, recommended = option.Fare.Total, ride.PaymentMethod });
            await _dispatch.Start(ride.Id);
            return ride;
        }

        // ------------------------------------------------------------------ ownership

        /// <summary>A ride is only visible to its passenger and its driver; anyone else gets 404.</summary>
        public async Task<Ride> ForPassenger(int passengerId, Guid rideId) =>
            await _db.Rides.AsNoTracking().FirstOrDefaultAsync(r => r.Id == rideId && r.PassengerId == passengerId) ?? throw ApiException.NotFound("Ride not found");

        public async Task<Ride> ForDriver(int driverId, Guid rideId) =>
            await _db.Rides.AsNoTracking().FirstOrDefaultAsync(r => r.Id == rideId && r.DriverProfileId == driverId) ?? throw ApiException.NotFound("Trip not found");

        public Task<Ride?> ActiveOfPassenger(int passengerId) =>
            _db.Rides.AsNoTracking().Where(r => r.PassengerId == passengerId && Active.Contains(r.Status)).OrderByDescending(r => r.CreatedAt).FirstOrDefaultAsync();

        public Task<Ride?> ActiveOfDriver(int driverId) =>
            _db.Rides.AsNoTracking().Where(r => r.DriverProfileId == driverId && (r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress")).OrderByDescending(r => r.CreatedAt).FirstOrDefaultAsync();

        private async Task<Ride> Reload(Guid rideId) => await _db.Rides.AsNoTracking().FirstAsync(r => r.Id == rideId);

        // ------------------------------------------------------------------ state changes

        public async Task<Ride> PassengerCancel(int passengerId, Guid rideId, string reason)
        {
            var ride = await ForPassenger(passengerId, rideId);
            if (ride.Status is not ("searching" or "accepted" or "arrived")) throw ApiException.Conflict("cannot_cancel", "The trip has already started");
            var offeredTo = ride.OfferedToDriverId;
            var n = await _db.Rides.Where(r => r.Id == rideId && (r.Status == "searching" || r.Status == "accepted" || r.Status == "arrived"))
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "cancelled").SetProperty(r => r.CancelledBy, "passenger").SetProperty(r => r.CancelReason, reason)
                    .SetProperty(r => r.OfferedToDriverId, (int?)null).SetProperty(r => r.OfferExpiresAt, (DateTime?)null).SetProperty(r => r.RoundEndsAt, (DateTime?)null));
            if (n == 0) throw ApiException.Conflict("bad_state", "This ride has already moved on");
            var t = await Reload(rideId);
            await _dispatch.CancelDispatch(rideId, offeredTo);
            // offers mode: close the open offers and tell every driver who was asked
            if (t.BookingMode == "offers") await _dispatch.CloseRequest(_sp, t, "cancelled", t.DriverProfileId);
            if (t.DriverProfileId is int d)
            {
                await _db.DriverProfiles.Where(x => x.Id == d).ExecuteUpdateAsync(s => s.SetProperty(x => x.IsBusy, false));
                var driverUser = await _db.DriverProfiles.Where(x => x.Id == d).Select(x => x.UserId).FirstAsync();
                await _notify.Notify(driverUser, "trip.cancelled", new("Ride cancelled", "سفر منسوخ"), new("The passenger cancelled this ride.", "مسافر نے یہ سفر منسوخ کر دیا۔"), new { tripId = rideId.ToString() });
            }
            await _dispatch.PushRideUpdate(_sp, t);
            await _audit.Write(passengerId, "trip.cancelled", "Ride", rideId.ToString(), new { reason });
            return t;
        }

        /// <summary>A driver who drops a ride frees it for the next driver instead of ending it.</summary>
        public async Task<Ride> DriverCancel(int driverId, int driverUserId, Guid rideId, string reason)
        {
            var ride = await ForDriver(driverId, rideId);
            if (ride.Status is not ("accepted" or "arrived")) throw ApiException.Conflict("cannot_cancel", "The trip has already started");
            var offers = ride.BookingMode == "offers";
            var q = _db.Rides.Where(r => r.Id == rideId && r.DriverProfileId == driverId && (r.Status == "accepted" || r.Status == "arrived"));
            var n = offers
                // offers mode: the agreed fare belonged to this driver; the request opens again at the passenger's offer
                ? await q.ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "searching").SetProperty(r => r.DriverProfileId, (int?)null).SetProperty(r => r.AcceptedAt, (DateTime?)null)
                    .SetProperty(r => r.ArrivedAt, (DateTime?)null).SetProperty(r => r.Round, 0).SetProperty(r => r.AgreedFare, (int?)null).SetProperty(r => r.FareLockedAt, (DateTime?)null))
                : await q.ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "searching").SetProperty(r => r.DriverProfileId, (int?)null).SetProperty(r => r.AcceptedAt, (DateTime?)null)
                    .SetProperty(r => r.ArrivedAt, (DateTime?)null));
            if (n == 0) throw ApiException.Conflict("bad_state", "This ride has already moved on");
            var mark = await _db.RideDriverMarks.FirstOrDefaultAsync(m => m.RideId == rideId && m.DriverProfileId == driverId);
            if (mark == null) _db.RideDriverMarks.Add(new RideDriverMark { RideId = rideId, DriverProfileId = driverId, Declined = true });
            else mark.Declined = true;
            await _db.SaveChangesAsync();
            if (offers) await _audit.Write(driverUserId, "trip.fare_unlocked", "Ride", rideId.ToString(), new { ride.AgreedFare, reason = "driver cancelled" });
            await _db.DriverProfiles.Where(x => x.Id == driverId).ExecuteUpdateAsync(s => s.SetProperty(x => x.IsBusy, false));
            await _audit.Write(driverUserId, "trip.driver_cancelled", "Ride", rideId.ToString(), new { reason });
            var t = await Reload(rideId);
            await _dispatch.PushRideUpdate(_sp, t);
            await _notify.Notify(t.PassengerId, "ride.reassigning", new("Finding another driver", "دوسرا ڈرائیور تلاش کیا جا رہا ہے"),
                new("Your driver had to cancel. We are finding you another one.", "آپ کے ڈرائیور کو منسوخ کرنا پڑا۔ ہم دوسرا ڈرائیور تلاش کر رہے ہیں۔"), new { tripId = rideId.ToString() });
            await _dispatch.Start(rideId);
            return t;
        }

        private async Task<Ride> Move(Guid rideId, int driverId, string from, Func<Ride, Task<int>> update)
        {
            var ride = await ForDriver(driverId, rideId);
            if (ride.Status != from) throw ApiException.Conflict("bad_state", "This ride has already moved on");
            var n = await update(ride);
            if (n == 0) throw ApiException.Conflict("bad_state", "This ride has already moved on");
            var t = await Reload(rideId);
            await _dispatch.PushRideUpdate(_sp, t);
            return t;
        }

        public async Task<Ride> Arrived(int driverId, Guid rideId)
        {
            var ride = await ForDriver(driverId, rideId);
            if (ride.Status != "accepted") throw ApiException.Conflict("bad_state", "This ride has already moved on");
            // geofence: the driver's last fresh GPS fix must be within 150 m of the pickup
            var d = await _db.DriverProfiles.AsNoTracking().FirstAsync(x => x.Id == driverId);
            var check = GpsRules.IsAtPickup(d.Lat is double la && d.Lng is double lo ? new LatLng(la, lo) : null, d.LastLocationAt, ride.Pickup, DateTime.UtcNow);
            if (!check.Ok)
                throw check.Reason == "too_far"
                    ? new ApiException(409, "not_at_pickup", "You are not at the pickup point yet")
                    : new ApiException(409, "location_unavailable", "Your location is not up to date. Check GPS and try again.");
            var now = DateTime.UtcNow;
            var t = await Move(rideId, driverId, "accepted", _ => _db.Rides.Where(r => r.Id == rideId && r.Status == "accepted")
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "arrived").SetProperty(r => r.ArrivedAt, now)));
            await _notify.Notify(t.PassengerId, "ride.arrived", new("Your driver has arrived", "آپ کا ڈرائیور پہنچ گیا ہے"), new("Tell the driver your trip PIN.", "ڈرائیور کو اپنا سفر کا پن بتائیں۔"), new { tripId = rideId.ToString() });
            return t;
        }

        public async Task<Ride> StartTrip(int driverId, Guid rideId, string pin)
        {
            var ride = await ForDriver(driverId, rideId);
            if (ride.Status != "arrived") throw ApiException.Conflict("bad_state", "Mark yourself as arrived first");
            if ((pin ?? "").Trim() != ride.Pin) throw new ApiException(400, "wrong_pin", "PIN does not match");
            var now = DateTime.UtcNow;
            // distance measurement starts from the pickup
            return await Move(rideId, driverId, "arrived", r => _db.Rides.Where(x => x.Id == rideId && x.Status == "arrived")
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.Status, "in_progress").SetProperty(x => x.StartedAt, now).SetProperty(x => x.MeasuredKm, 0)
                    .SetProperty(x => x.LastTrackLat, r.PickupLat).SetProperty(x => x.LastTrackLng, r.PickupLng).SetProperty(x => x.LastTrackAt, now)));
        }

        /// <summary>
        /// Completes the trip and opens its payment. Offers mode: the fare agreed with the
        /// driver (locked at acceptance). Fixed mode: the estimate, or the GPS-measured
        /// fare capped at estimate + 15 %.
        /// </summary>
        public async Task<Ride> CompleteTrip(int driverId, int driverUserId, Guid rideId)
        {
            var ride = await ForDriver(driverId, rideId);
            if (ride.Status != "in_progress") throw ApiException.Conflict("bad_state", "The trip has not started");
            var est = Json.Read<FareBreakdown>(ride.FareEstimateJson);
            var minutes = Math.Max(1, Math.Round((DateTime.UtcNow - (ride.StartedAt ?? DateTime.UtcNow)).TotalMinutes));
            var (total, basis) = ride.BookingMode == "offers" && ride.AgreedFare is int agreed
                ? (agreed, "agreed")
                : Fares.FinalFare(est.Total, new FareRate(est.Base, est.PerKm, est.PerMin, est.MinimumFare), ride.RouteKm, ride.MeasuredKm, minutes);

            var strategy = _db.Database.CreateExecutionStrategy();
            await strategy.ExecuteAsync(async () =>
            {
                await using var tx = await _db.Database.BeginTransactionAsync();
                var now = DateTime.UtcNow;
                var n = await _db.Rides.Where(r => r.Id == rideId && r.Status == "in_progress")
                    .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "completed").SetProperty(r => r.CompletedAt, now).SetProperty(r => r.FareFinal, total).SetProperty(r => r.FareBasis, basis));
                if (n == 0) throw ApiException.Conflict("bad_state", "This ride has already moved on");
                await _db.DriverProfiles.Where(d => d.Id == driverId)
                    .ExecuteUpdateAsync(s => s.SetProperty(d => d.IsBusy, false).SetProperty(d => d.LastTripEndedAt, now).SetProperty(d => d.CompletedTrips, d => d.CompletedTrips + 1));
                _db.RidePayments.Add(new RidePayment
                {
                    RideId = rideId,
                    PassengerId = ride.PassengerId,
                    DriverProfileId = driverId,
                    Amount = total,
                    Method = ride.PaymentMethod,
                    EventsJson = PaymentService.FirstEvent("pending", "system", "ride completed"),
                });
                await _db.SaveChangesAsync();
                await tx.CommitAsync();
            });

            var t = await Reload(rideId);
            await _dispatch.PushRideUpdate(_sp, t);
            var pay = t.PaymentMethod == "cash"
                ? new Bilingual($"Please pay Rs {t.FareFinal} in cash.", $"براہِ کرم {t.FareFinal} روپے نقد ادا کریں۔")
                : new Bilingual($"Please pay Rs {t.FareFinal} in the app.", $"براہِ کرم {t.FareFinal} روپے ایپ میں ادا کریں۔");
            await _notify.Notify(t.PassengerId, "ride.completed", new("You have arrived", "آپ منزل پر پہنچ گئے"), pay, new { tripId = rideId.ToString() });
            await _audit.Write(driverUserId, "trip.completed", "Ride", rideId.ToString(), new { fare = t.FareFinal, basis, method = t.PaymentMethod });
            return t;
        }

        public async Task CashCollected(int driverId, int driverUserId, Guid rideId)
        {
            await ForDriver(driverId, rideId);
            await _payments.MarkCashPaid(driverId, driverUserId, rideId);
        }

        // ------------------------------------------------------------------ ratings & complaints

        public async Task<Ride> PassengerRates(int passengerId, Guid rideId, int stars, string? feedback)
        {
            if (stars is < 1 or > 5) throw ApiException.BadRequest("validation_failed", "Stars must be 1-5", new() { ["stars"] = "1-5" });
            var ride = await ForPassenger(passengerId, rideId);
            if (ride.Status != "completed" || ride.DriverProfileId == null) throw ApiException.Conflict("bad_state", "Only completed rides can be rated");
            var driverUser = await _db.DriverProfiles.Where(d => d.Id == ride.DriverProfileId).Select(d => d.UserId).FirstAsync();
            var text = string.IsNullOrWhiteSpace(feedback) ? null : feedback.Trim()[..Math.Min(500, feedback.Trim().Length)];
            _db.RideReviews.Add(new RideReview { RideId = rideId, FromUserId = passengerId, ToUserId = driverUser, Direction = "passenger_to_driver", Stars = stars, Comment = text });
            try
            {
                await _db.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                throw ApiException.Conflict("already_rated", "You have already rated this ride");
            }
            await _db.Rides.Where(r => r.Id == rideId).ExecuteUpdateAsync(s => s.SetProperty(r => r.PassengerRating, stars).SetProperty(r => r.PassengerFeedback, text));
            return await Reload(rideId);
        }

        public async Task DriverRates(int driverId, int driverUserId, Guid rideId, int stars)
        {
            if (stars is < 1 or > 5) throw ApiException.BadRequest("validation_failed", "Stars must be 1-5", new() { ["stars"] = "1-5" });
            var ride = await ForDriver(driverId, rideId);
            if (ride.Status != "completed") throw ApiException.Conflict("bad_state", "Only completed trips can be rated");
            _db.RideReviews.Add(new RideReview { RideId = rideId, FromUserId = driverUserId, ToUserId = ride.PassengerId, Direction = "driver_to_passenger", Stars = stars });
            try
            {
                await _db.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                throw ApiException.Conflict("already_rated", "You have already rated this passenger");
            }
            await _db.Rides.Where(r => r.Id == rideId).ExecuteUpdateAsync(s => s.SetProperty(r => r.DriverRatingOfPassenger, stars));
        }

        public static readonly string[] ComplaintCategories = { "driver_behaviour", "safety", "fare", "route", "vehicle", "lost_item", "other" };

        public async Task<object> Complaint(int passengerId, Guid rideId, string category, string message)
        {
            await ForPassenger(passengerId, rideId);
            if (!ComplaintCategories.Contains(category)) throw ApiException.BadRequest("validation_failed", "Choose a category", new() { ["category"] = "invalid" });
            var text = (message ?? "").Trim();
            if (text.Length is < 5 or > 1000) throw ApiException.BadRequest("validation_failed", "Describe the problem (5-1000 characters)", new() { ["message"] = "5-1000" });
            // a second report joins the open case
            var open = await _db.RideComplaints.FirstOrDefaultAsync(c => c.RideId == rideId && c.PassengerId == passengerId && c.Status != "resolved");
            if (open != null)
            {
                open.Message = (open.Message + "\n---\n" + text)[..Math.Min(1000, open.Message.Length + 5 + text.Length)];
            }
            else
            {
                open = new RideComplaint { RideId = rideId, PassengerId = passengerId, Category = category, Message = text };
                _db.RideComplaints.Add(open);
            }
            await _db.SaveChangesAsync();
            await _audit.Write(passengerId, "complaint.created", "Ride", rideId.ToString(), new { category });
            return new { id = open.Id.ToString(), status = open.Status };
        }

        // ------------------------------------------------------------------ history & earnings

        public Task<List<Ride>> PassengerHistory(int passengerId, int limit = 50) =>
            _db.Rides.AsNoTracking().Where(r => r.PassengerId == passengerId && (r.Status == "completed" || r.Status == "cancelled" || r.Status == "no_driver"))
                .OrderByDescending(r => r.CreatedAt).Take(limit).ToListAsync();

        /// <summary>Today and this week in Pakistan time (UTC+5), from real payment records.</summary>
        public async Task<object> DriverEarnings(int driverId)
        {
            var pk = TimeSpan.FromHours(5);
            var nowPk = DateTime.UtcNow + pk;
            var dayStart = nowPk.Date - pk;
            var weekStart = nowPk.Date.AddDays(-(((int)nowPk.DayOfWeek + 6) % 7)) - pk; // Monday
            var payments = await _db.RidePayments.AsNoTracking().Where(p => p.DriverProfileId == driverId).OrderByDescending(p => p.CreatedAt).Take(200).ToListAsync();
            var rideIds = payments.Select(p => p.RideId).ToList();
            var rides = await _db.Rides.AsNoTracking().Where(r => rideIds.Contains(r.Id)).Select(r => new { r.Id, r.PickupLabel, r.DropoffLabel, r.RouteKm }).ToListAsync();
            object Sum(DateTime from)
            {
                var list = payments.Where(p => p.CreatedAt >= from).ToList();
                return new { total = list.Sum(p => p.Amount), trips = list.Count };
            }
            return new
            {
                today = Sum(dayStart),
                week = Sum(weekStart),
                cashCollected = payments.Where(p => p.Method == "cash" && p.Status == "paid").Sum(p => p.Amount),
                commission = (int?)null, // not configured
                entries = payments.Select(p =>
                {
                    var r = rides.FirstOrDefault(x => x.Id == p.RideId);
                    return new { id = p.RideId.ToString(), at = Json.Ms(p.CreatedAt), fare = p.Amount, status = p.Status, method = p.Method, distanceKm = r?.RouteKm ?? 0, from = r?.PickupLabel ?? "", to = r?.DropoffLabel ?? "" };
                }),
            };
        }

        /// <summary>
        /// Free, online drivers near a point for the passenger's map: positions rounded to
        /// ~100 m and no identity, only fresh GPS (&lt; 2 min).
        /// </summary>
        public async Task<object> Nearby(double lat, double lng, string? category)
        {
            var fresh = DateTime.UtcNow.AddMinutes(-2);
            var list = await _db.DriverProfiles.AsNoTracking()
                .Where(d => d.VerificationStatus == "approved" && d.IsOnline && !d.IsBusy && d.LastLocationAt >= fresh && d.Lat != null && (category == null || d.VehicleCategory == category))
                .Select(d => new { d.Lat, d.Lng, d.Heading, d.VehicleCategory }).ToListAsync();
            return list.Where(d => Geo.HaversineKm(lat, lng, d.Lat!.Value, d.Lng!.Value) <= 5).Take(30)
                .Select(d => new { lat = Math.Round(d.Lat!.Value, 3), lng = Math.Round(d.Lng!.Value, 3), heading = Math.Round(d.Heading / 15) * 15, category = d.VehicleCategory })
                .ToList();
        }
    }
}
