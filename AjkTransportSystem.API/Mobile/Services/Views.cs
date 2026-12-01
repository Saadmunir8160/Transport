using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Mobile.Routing;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Services
{
    public record UserRating(double? Avg, int Count);

    /// <summary>
    /// What each side may see of a ride. The passenger sees the PIN (they read it
    /// to the driver); the driver never receives it. Phone numbers only while the
    /// ride is active. The comment is in this view, which is only built for the
    /// passenger, the assigned driver or an admin.
    /// </summary>
    public class RideViews
    {
        private readonly AppDbContext _db;

        public RideViews(AppDbContext db)
        {
            _db = db;
        }

        public async Task<UserRating> RatingOf(int userId)
        {
            var q = _db.RideReviews.Where(r => r.ToUserId == userId);
            var count = await q.CountAsync();
            return new UserRating(count == 0 ? null : Math.Round(await q.AverageAsync(r => (double)r.Stars), 2), count);
        }

        public async Task<Dictionary<int, UserRating>> RatingsOf(IEnumerable<int> userIds)
        {
            var ids = userIds.Distinct().ToList();
            var rows = await _db.RideReviews.Where(r => ids.Contains(r.ToUserId))
                .GroupBy(r => r.ToUserId).Select(g => new { g.Key, Avg = g.Average(r => (double)r.Stars), Count = g.Count() }).ToListAsync();
            return ids.ToDictionary(id => id, id => rows.FirstOrDefault(r => r.Key == id) is { } r ? new UserRating(Math.Round(r.Avg, 2), r.Count) : new UserRating(null, 0));
        }

        public static object Vehicle(DriverProfile d) => new { category = d.VehicleCategory, make = d.VehicleMake, colour = d.VehicleColour, plate = d.VehiclePlate, year = d.VehicleYear };

        public static object Stop(string label, double lat, double lng) => new { label, lat, lng };

        public async Task<object> Ride(Ride t, string viewer)
        {
            var active = t.Status is "accepted" or "arrived" or "in_progress";
            var driver = t.DriverProfileId is int did ? await _db.DriverProfiles.AsNoTracking().FirstOrDefaultAsync(d => d.Id == did) : null;
            var driverUser = driver == null ? null : await _db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => u.UserId == driver.UserId).Select(u => new { u.Name, u.Phone }).FirstOrDefaultAsync();
            var passenger = await _db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => u.UserId == t.PassengerId).Select(u => new { u.Name, u.Phone }).FirstOrDefaultAsync();
            var payment = t.Status == "completed" ? await _db.RidePayments.AsNoTracking().FirstOrDefaultAsync(p => p.RideId == t.Id) : null;
            var driverRating = driver == null ? null : await RatingOf(driver.UserId);
            var passengerRating = viewer != "passenger" ? await RatingOf(t.PassengerId) : null;

            return new
            {
                id = t.Id.ToString(),
                status = t.Status,
                category = t.Category,
                pickup = Stop(t.PickupLabel, t.PickupLat, t.PickupLng),
                dropoff = Stop(t.DropoffLabel, t.DropoffLat, t.DropoffLng),
                route = Json.Read<RoutePlan>(t.RouteJson),
                fareEstimate = Json.Read<FareBreakdown>(t.FareEstimateJson),
                fareFinal = t.FareFinal,
                fareBasis = t.FareBasis,
                bookingMode = t.BookingMode,
                offeredFare = t.OfferedFare,
                offerRange = t.BookingMode == "offers" && viewer == "passenger" ? new { min = t.OfferMin, max = t.OfferMax } : null,
                agreedFare = t.AgreedFare,
                fareLockedAt = Json.Ms(t.FareLockedAt),
                comment = t.Comment,
                paymentMethod = t.PaymentMethod,
                payment = payment == null ? null : PaymentService.View(payment),
                measuredKm = t.Status == "completed" ? Math.Round(t.MeasuredKm, 1) : (double?)null,
                pin = viewer == "passenger" && active ? t.Pin : null,
                driver = driver == null || driverUser == null ? null : new
                {
                    id = driver.Id.ToString(),
                    name = driverUser.Name ?? "",
                    phone = active && viewer != "driver" ? driverUser.Phone : null,
                    rating = driverRating?.Avg,
                    completedTrips = driver.CompletedTrips,
                    vehicle = Vehicle(driver),
                    position = driver.Lat is double la && driver.Lng is double lo
                        ? new { lat = la, lng = lo, heading = driver.Heading, at = Json.Ms(driver.LastLocationAt) }
                        : null,
                },
                passenger = viewer == "passenger" || passenger == null ? null : new { name = passenger.Name ?? "", phone = active ? passenger.Phone : null, rating = passengerRating?.Avg },
                cancelledBy = t.CancelledBy,
                cancelReason = t.CancelReason,
                passengerRating = t.PassengerRating,
                passengerFeedback = viewer != "driver" ? t.PassengerFeedback : null,
                createdAt = Json.Ms(t.CreatedAt),
                acceptedAt = Json.Ms(t.AcceptedAt),
                completedAt = Json.Ms(t.CompletedAt),
            };
        }

        /// <summary>What a notified driver sees of an offers-mode request (no phone numbers).</summary>
        public async Task<object> Request(Ride t, double? approachKm, int? approachMin, object? myBid = null, int? countersLeft = null)
        {
            var passenger = await _db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => u.UserId == t.PassengerId).Select(u => u.Name).FirstOrDefaultAsync();
            var rating = await RatingOf(t.PassengerId);
            var route = Json.Read<RoutePlan>(t.RouteJson);
            var fare = Json.Read<FareBreakdown>(t.FareEstimateJson);
            return new
            {
                tripId = t.Id.ToString(),
                bookingMode = "offers",
                category = t.Category,
                pickup = Stop(t.PickupLabel, t.PickupLat, t.PickupLng),
                dropoff = Stop(t.DropoffLabel, t.DropoffLat, t.DropoffLng),
                route = new { distanceKm = route.DistanceKm, durationMin = route.DurationMin, path = route.Path },
                approach = approachKm == null ? null : new { distanceKm = approachKm, durationMin = approachMin },
                offeredFare = t.OfferedFare,
                recommended = t.FareEstimateTotal,
                counter = new { min = t.OfferedFare, max = t.CounterMax },
                comment = t.Comment,
                paymentMethod = t.PaymentMethod,
                passenger = new { name = passenger ?? "", rating = rating.Avg },
                roundEndsAt = Json.Ms(t.RoundEndsAt),
                isDemo = fare.IsDemo,
                myBid,
                countersLeft,
            };
        }

        /// <summary>What the passenger sees of a driver's offer.</summary>
        public async Task<object> Bid(RideBid b)
        {
            var d = await _db.DriverProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.Id == b.DriverProfileId);
            var name = d == null ? "" : await _db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => u.UserId == d.UserId).Select(u => u.Name).FirstOrDefaultAsync() ?? "";
            var rating = d == null ? new UserRating(null, 0) : await RatingOf(d.UserId);
            return new
            {
                id = b.Id.ToString(),
                tripId = b.RideId.ToString(),
                amount = b.Amount,
                kind = b.Kind,
                status = b.Status,
                etaMin = b.EtaMin,
                approachKm = b.ApproachKm,
                expiresAt = Json.Ms(b.ExpiresAt),
                driver = new
                {
                    id = b.DriverProfileId.ToString(),
                    name,
                    rating = rating.Avg,
                    completedTrips = d?.CompletedTrips ?? 0,
                    vehicle = d == null ? null : new { category = d.VehicleCategory, make = d.VehicleMake, colour = d.VehicleColour, plate = d.VehiclePlate },
                },
            };
        }
    }
}
