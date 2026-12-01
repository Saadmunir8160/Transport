using System.Collections.Concurrent;
using System.Security.Claims;
using AjkTransportSystem.API.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Services
{
    /// <summary>
    /// Real-time channel of the Android app (/m/hubs/rides). Only signed-in
    /// users connect (JWT in access_token). Each connection joins its own
    /// groups: "u:{userId}", "d:{driverProfileId}" when the account has a driver
    /// profile, and "admins" for admin roles. Event names are the same as the
    /// app always used (ride:update, ride:request, trip:location, ...).
    /// </summary>
    [Authorize]
    public class RideHub : Hub
    {
        private readonly AppDbContext _db;
        private readonly DriverLocationService _locations;

        public RideHub(AppDbContext db, DriverLocationService locations)
        {
            _db = db;
            _locations = locations;
        }

        private int? CurrentUserId => int.TryParse(Context.User?.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

        public override async Task OnConnectedAsync()
        {
            var userId = CurrentUserId;
            if (userId == null)
            {
                Context.Abort();
                return;
            }
            await Groups.AddToGroupAsync(Context.ConnectionId, RideRealtime.UserGroup(userId.Value));
            var driverId = await _db.DriverProfiles.Where(d => d.UserId == userId).Select(d => (int?)d.Id).FirstOrDefaultAsync();
            if (driverId != null) await Groups.AddToGroupAsync(Context.ConnectionId, RideRealtime.DriverGroup(driverId.Value));
            var role = Context.User?.FindFirstValue(ClaimTypes.Role);
            if (role is "SuperAdmin" or "Admin") await Groups.AddToGroupAsync(Context.ConnectionId, RideRealtime.AdminGroup);
            await base.OnConnectedAsync();
        }

        /// <summary>The driver's GPS (the app sends it every few seconds while online).</summary>
        public async Task<object> DriverLocation(double lat, double lng, double? heading, double? accuracy)
        {
            var userId = CurrentUserId ?? throw new HubException("unauthorized");
            await _locations.Report(userId, lat, lng, heading ?? 0, accuracy);
            return new { ok = true };
        }
    }

    /// <summary>Sends events to users, drivers and admins from anywhere in the API.</summary>
    public class RideRealtime
    {
        private readonly IHubContext<RideHub> _hub;

        public RideRealtime(IHubContext<RideHub> hub)
        {
            _hub = hub;
        }

        public const string AdminGroup = "admins";
        public static string UserGroup(int userId) => $"u:{userId}";
        public static string DriverGroup(int driverProfileId) => $"d:{driverProfileId}";

        public Task ToUser(int userId, string evt, object payload) => _hub.Clients.Group(UserGroup(userId)).SendAsync(evt, payload);
        public Task ToDriver(int driverProfileId, string evt, object payload) => _hub.Clients.Group(DriverGroup(driverProfileId)).SendAsync(evt, payload);
        public Task ToAdmins(string evt, object payload) => _hub.Clients.Group(AdminGroup).SendAsync(evt, payload);
    }

    /// <summary>
    /// Stores driver GPS (at most every 2 s per driver), measures the trip
    /// distance with the GPS rules, and forwards the position to the passenger
    /// of the driver's active ride only.
    /// </summary>
    public class DriverLocationService
    {
        private readonly IServiceScopeFactory _scopes;
        private readonly RideRealtime _rt;
        private readonly ConcurrentDictionary<int, DateTime> _lastStored = new();

        public DriverLocationService(IServiceScopeFactory scopes, RideRealtime rt)
        {
            _scopes = scopes;
            _rt = rt;
        }

        public async Task<bool> Report(int userId, double lat, double lng, double heading, double? accuracy)
        {
            if (lat is < -90 or > 90 || lng is < -180 or > 180) throw new ApiException(400, "invalid_location", "Invalid location");
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var driver = await db.DriverProfiles.FirstOrDefaultAsync(d => d.UserId == userId);
            if (driver == null) throw ApiException.Forbidden("This account is not a driver");

            var now = DateTime.UtcNow;
            if (_lastStored.TryGetValue(driver.Id, out var last) && (now - last).TotalSeconds < 2) return false;
            _lastStored[driver.Id] = now;

            driver.Lat = lat;
            driver.Lng = lng;
            driver.Heading = Math.Clamp(heading, 0, 360);
            driver.LastLocationAt = now;

            var ride = await db.Rides.Where(r => r.DriverProfileId == driver.Id && (r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress"))
                .OrderByDescending(r => r.CreatedAt).FirstOrDefaultAsync();
            if (ride != null && ride.Status == "in_progress")
            {
                var prev = ride.LastTrackLat is double pl && ride.LastTrackLng is double pg ? new LatLng(pl, pg) : null;
                var delta = GpsRules.TrackDelta(prev, ride.LastTrackAt, new LatLng(lat, lng), now, accuracy);
                if (delta.Accept)
                {
                    ride.MeasuredKm += delta.Km;
                    ride.LastTrackLat = lat;
                    ride.LastTrackLng = lng;
                    ride.LastTrackAt = now;
                }
            }
            await db.SaveChangesAsync();

            if (ride != null)
                await _rt.ToUser(ride.PassengerId, "trip:location", new { tripId = ride.Id.ToString(), lat, lng, heading = driver.Heading, at = Json.Ms(now) });
            await _rt.ToAdmins("admin:driverLocation", new { id = driver.Id.ToString(), lat, lng, heading = driver.Heading, at = Json.Ms(now) });
            return true;
        }
    }
}
