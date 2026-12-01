using System.Security.Claims;
using AjkTransportSystem.API.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Services
{
    /// <summary>
    /// Live bus tracking. Only signed-in users can connect (the JWT comes in the
    /// access_token query, see Program.cs), and only the driver assigned to a
    /// trip can broadcast its position or stop alerts.
    /// </summary>
    [Authorize]
    public class LiveTrackingHub : Hub
    {
        private readonly AppDbContext _context;

        public LiveTrackingHub(AppDbContext context)
        {
            _context = context;
        }

        public async Task JoinTripGroup(string tripId)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, $"trip_{tripId}");
        }

        public async Task LeaveTripGroup(string tripId)
        {
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"trip_{tripId}");
        }

        public async Task SendLocationUpdate(string tripId, double lat, double lng, double speed, string currentStop)
        {
            if (!await IsAssignedDriver(tripId)) throw new HubException("Only the trip's driver can send its location.");

            await Clients.Group($"trip_{tripId}").SendAsync("ReceiveLocationUpdate", new
            {
                TripId = tripId,
                Latitude = lat,
                Longitude = lng,
                Speed = speed,
                CurrentStop = currentStop,
                Timestamp = DateTime.UtcNow
            });
        }

        public async Task SendStopReachedAlert(string tripId, string stopName, string etaNext)
        {
            if (!await IsAssignedDriver(tripId)) throw new HubException("Only the trip's driver can send stop alerts.");

            await Clients.Group($"trip_{tripId}").SendAsync("ReceiveStopAlert", new
            {
                TripId = tripId,
                StopName = stopName,
                EtaNext = etaNext,
                Timestamp = DateTime.UtcNow
            });
        }

        private async Task<bool> IsAssignedDriver(string tripId)
        {
            if (!int.TryParse(tripId, out var id)) return false;
            if (!int.TryParse(Context.User?.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return false;
            return await _context.Trips.IgnoreQueryFilters().AnyAsync(t => t.TripId == id && t.DriverId == userId);
        }
    }
}
