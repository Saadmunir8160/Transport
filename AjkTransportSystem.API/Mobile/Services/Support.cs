using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Mobile.Routing;
using AjkTransportSystem.API.Models;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Services
{
    /// <summary>
    /// The AJK road graph, built once from RidePlaces / RideRoads and rebuilt when an
    /// admin edits a road. Seeds the starting network on an empty database.
    /// </summary>
    public class RoadNetwork
    {
        private readonly IServiceScopeFactory _scopes;
        private RoadGraph? _graph;
        private readonly SemaphoreSlim _lock = new(1, 1);

        public RoadNetwork(IServiceScopeFactory scopes)
        {
            _scopes = scopes;
        }

        public RoadGraph Graph => _graph ?? throw new InvalidOperationException("Road network not loaded");

        public async Task LoadAsync()
        {
            await _lock.WaitAsync();
            try
            {
                using var scope = _scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                if (!await db.RidePlaces.AnyAsync())
                {
                    db.RidePlaces.AddRange(AjkNetwork.Places.Select(p => new RidePlace { Id = p.Id, NameEn = p.NameEn, NameUr = p.NameUr, District = p.District, Lat = p.Lat, Lng = p.Lng, Kind = p.Kind }));
                    db.RideRoads.AddRange(AjkNetwork.Segments.Select(s => new RideRoad { Id = s.Id, FromId = s.From, ToId = s.To, Road = s.Road, Terrain = s.Terrain }));
                    await db.SaveChangesAsync();
                }
                var places = await db.RidePlaces.AsNoTracking().ToListAsync();
                var roads = await db.RideRoads.AsNoTracking().ToListAsync();
                _graph = RoadGraph.Build(
                    places.Select(p => new PlaceNode(p.Id, p.NameEn, p.NameUr, p.District, p.Lat, p.Lng, p.Kind)),
                    roads.Select(r => new RoadSegment(r.Id, r.FromId, r.ToId, r.Road, r.Terrain, r.DistanceKm, r.AvgSpeedKmh, r.OneWay, r.Status)));
            }
            finally
            {
                _lock.Release();
            }
        }
    }

    /// <summary>Offers-mode limits an admin can change (defaults are placeholders for the business to set).</summary>
    public record BiddingSettings
    {
        public int MinOfferPct { get; init; } = 70;
        public int MaxOfferPct { get; init; } = 250;
        public int MaxCounterPct { get; init; } = 200;
        public int CountersPerDriver { get; init; } = 2;
        public int RequestWindowSec { get; init; } = 90;
        public int BidValiditySec { get; init; } = 30;
        public int DriversPerRound { get; init; } = 8;
        public int Rounds { get; init; } = 3;

        public string? Validate()
        {
            if (MinOfferPct is < 10 or > 100) return "minOfferPct must be 10-100";
            if (MaxOfferPct < 100 || MaxOfferPct > 500) return "maxOfferPct must be 100-500";
            if (MaxCounterPct < 100 || MaxCounterPct > 500) return "maxCounterPct must be 100-500";
            if (CountersPerDriver is < 0 or > 5) return "countersPerDriver must be 0-5";
            if (RequestWindowSec is < 30 or > 600) return "requestWindowSec must be 30-600";
            if (BidValiditySec is < 10 or > 300) return "bidValiditySec must be 10-300";
            if (DriversPerRound is < 1 or > 30) return "driversPerRound must be 1-30";
            if (Rounds is < 1 or > 10) return "rounds must be 1-10";
            return null;
        }
    }

    /// <summary>Which payment methods are switched on (a method also needs a configured gateway).</summary>
    public record PaymentSettings
    {
        public Dictionary<string, bool> Enabled { get; init; } = new() { ["cash"] = true, ["jazzcash"] = false, ["easypaisa"] = false, ["card"] = false };
    }

    public class SettingsService
    {
        private readonly AppDbContext _db;

        public SettingsService(AppDbContext db)
        {
            _db = db;
        }

        private async Task<T> Get<T>(string key) where T : new()
        {
            var row = await _db.RideSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Key == key);
            return row == null ? new T() : Json.Read<T>(row.ValueJson);
        }

        private async Task Save<T>(string key, T value)
        {
            var row = await _db.RideSettings.FirstOrDefaultAsync(s => s.Key == key);
            if (row == null) _db.RideSettings.Add(new RideSetting { Key = key, ValueJson = Json.Write(value) });
            else
            {
                row.ValueJson = Json.Write(value);
                row.UpdatedAt = DateTime.UtcNow;
            }
            await _db.SaveChangesAsync();
        }

        public Task<BiddingSettings> Bidding() => Get<BiddingSettings>("bidding");
        public Task SaveBidding(BiddingSettings s) => Save("bidding", s);
        public Task<PaymentSettings> Payments() => Get<PaymentSettings>("payments");
        public Task SavePayments(PaymentSettings s) => Save("payments", s);
    }

    /// <summary>Writes to the API's existing audit log (AuditLogs table).</summary>
    public class RideAudit
    {
        private readonly IServiceScopeFactory _scopes;
        private readonly ILogger<RideAudit> _log;

        public RideAudit(IServiceScopeFactory scopes, ILogger<RideAudit> log)
        {
            _scopes = scopes;
            _log = log;
        }

        public async Task Write(int? userId, string action, string entity, string? entityId, object? details = null)
        {
            try
            {
                using var scope = _scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                db.AuditLogs.Add(new AuditLog
                {
                    UserId = userId,
                    Action = action,
                    EntityName = entity,
                    EntityId = entityId ?? "",
                    Description = details == null ? action : Json.Write(details),
                    Timestamp = DateTime.UtcNow,
                });
                await db.SaveChangesAsync();
            }
            catch (Exception e)
            {
                // the audit trail must never break a ride
                _log.LogWarning(e, "audit write failed for {Action}", action);
            }
        }
    }

    public record Bilingual(string En, string Ur);

    /// <summary>Stores a bilingual notification for the app inbox and pushes it live.</summary>
    public class RideNotifier
    {
        private readonly IServiceScopeFactory _scopes;
        private readonly RideRealtime _rt;

        public RideNotifier(IServiceScopeFactory scopes, RideRealtime rt)
        {
            _scopes = scopes;
            _rt = rt;
        }

        public async Task Notify(int userId, string kind, Bilingual title, Bilingual body, object? data = null)
        {
            using var scope = _scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var n = new AppNotification { UserId = userId, Kind = kind, TitleEn = title.En, TitleUr = title.Ur, BodyEn = body.En, BodyUr = body.Ur, DataJson = data == null ? null : Json.Write(data) };
            db.AppNotifications.Add(n);
            await db.SaveChangesAsync();
            await _rt.ToUser(userId, "notification", View(n));
        }

        public static object View(AppNotification n) => new
        {
            id = n.Id.ToString(),
            kind = n.Kind,
            title = new { en = n.TitleEn, ur = n.TitleUr },
            body = new { en = n.BodyEn, ur = n.BodyUr },
            data = n.DataJson == null ? null : Json.Read<Dictionary<string, object>>(n.DataJson),
            read = n.IsRead,
            createdAt = Json.Ms(n.CreatedAt),
        };
    }

    /// <summary>
    /// Service cities and their boundaries. The app never hard-codes this list. A
    /// point is "in service" when it lies inside an enabled city (circle or drawn
    /// polygon) that has the service and pickup/drop-off switched on.
    /// </summary>
    public class CityService
    {
        private readonly AppDbContext _db;

        public CityService(AppDbContext db)
        {
            _db = db;
        }

        private record Seed(string Id, string En, string Ur, string Region, double Lat, double Lng, double RadiusKm, string Artwork, bool Local, int Order);

        /// <summary>Starting cities (real centre coordinates); an admin edits them afterwards.</summary>
        private static readonly Seed[] Defaults =
        {
            new("muzaffarabad", "Muzaffarabad", "مظفرآباد", "Azad Kashmir", 34.37, 73.4711, 15, "river", true, 1),
            new("mirpur", "Mirpur", "میرپور", "Azad Kashmir", 33.1478, 73.7519, 12, "lake", true, 2),
            new("kotli", "Kotli", "کوٹلی", "Azad Kashmir", 33.518, 73.902, 10, "valley", true, 3),
            new("rawalakot", "Rawalakot", "راولاکوٹ", "Azad Kashmir", 33.8578, 73.7604, 10, "pines", true, 4),
            new("bagh", "Bagh", "باغ", "Azad Kashmir", 33.9811, 73.7761, 8, "valley", true, 5),
            new("bhimber", "Bhimber", "بھمبر", "Azad Kashmir", 32.9747, 74.079, 8, "plains", true, 6),
            new("sudhanoti", "Sudhanoti (Pallandri)", "سدھنوتی (پلندری)", "Azad Kashmir", 33.715, 73.687, 8, "pines", true, 7),
            new("neelum", "Neelum Valley (Athmuqam)", "وادی نیلم (اٹھمقام)", "Azad Kashmir", 34.582, 73.907, 15, "river", true, 8),
        };

        public async Task<int> SeedDefaults()
        {
            var existing = await _db.RideCities.Select(c => c.Id).ToListAsync();
            var added = 0;
            foreach (var c in Defaults.Where(d => !existing.Contains(d.Id)))
            {
                _db.RideCities.Add(new RideCity
                {
                    Id = c.Id, NameEn = c.En, NameUr = c.Ur, Region = c.Region, CenterLat = c.Lat, CenterLng = c.Lng,
                    RadiusKm = c.RadiusKm, Zoom = c.RadiusKm >= 20 ? 11 : 12, LocalService = c.Local, Artwork = c.Artwork, SortOrder = c.Order,
                });
                added++;
            }
            if (added > 0) await _db.SaveChangesAsync();
            return added;
        }

        public static bool Contains(RideCity c, LatLng p)
        {
            if (!string.IsNullOrEmpty(c.PolygonJson))
            {
                var ring = Json.Read<List<double[]>>(c.PolygonJson);
                if (ring.Count >= 4) return Geo.InPolygon(p, ring);
            }
            return Geo.HaversineKm(c.CenterLat, c.CenterLng, p.Lat, p.Lng) <= c.RadiusKm;
        }

        /// <summary>The visible city containing the point (enabled ones first), or null.</summary>
        public async Task<RideCity?> CityAt(LatLng p)
        {
            var cities = await _db.RideCities.AsNoTracking().Where(c => c.Visible).OrderByDescending(c => c.Enabled).ThenBy(c => c.SortOrder).ToListAsync();
            return cities.FirstOrDefault(c => Contains(c, p));
        }

        /// <summary>The enabled city serving this point for local rides, or 422 outside_service_area.</summary>
        public async Task<RideCity> AssertInService(LatLng p, string role)
        {
            var cities = await _db.RideCities.AsNoTracking()
                .Where(c => c.Enabled && c.LocalService && (role == "pickup" ? c.PickupEnabled : c.DropoffEnabled))
                .OrderBy(c => c.SortOrder).ToListAsync();
            return cities.FirstOrDefault(c => Contains(c, p))
                ?? throw new ApiException(422, "outside_service_area",
                    $"{(role == "pickup" ? "This pickup point" : "This destination")} is outside the areas AJK Transport serves right now.",
                    new Dictionary<string, string> { ["role"] = role });
        }

        public static List<string> Categories(RideCity c) => c.VehicleCategories.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();

        public static List<string> Methods(RideCity c) => c.PaymentMethods.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();

        /// <summary>The shape the app receives (same as before).</summary>
        public static object PublicView(RideCity c) => new
        {
            id = c.Id,
            name = new { en = c.NameEn, ur = c.NameUr },
            region = c.Region,
            center = new { lat = c.CenterLat, lng = c.CenterLng },
            zoom = c.Zoom,
            enabled = c.Enabled,
            services = new { local = c.LocalService, intercity = c.IntercityService },
            vehicleCategories = Categories(c),
            bookingMode = c.BookingMode,
            artwork = c.Artwork,
            radiusKm = c.RadiusKm,
            area = new { type = "Polygon", coordinates = new[] { string.IsNullOrEmpty(c.PolygonJson) ? CircleRing(c.CenterLat, c.CenterLng, c.RadiusKm) : Json.Read<List<double[]>>(c.PolygonJson) } },
        };

        /// <summary>A circle as a closed [lng, lat] ring of 48 points (accurate to metres at city size).</summary>
        public static List<double[]> CircleRing(double centerLat, double centerLng, double radiusKm, int steps = 48)
        {
            var lat = centerLat * Math.PI / 180;
            var lng = centerLng * Math.PI / 180;
            var d = radiusKm / Geo.EarthRadiusKm;
            var ring = new List<double[]>();
            for (var i = 0; i < steps; i++)
            {
                var brg = 2 * Math.PI * i / steps;
                var lat2 = Math.Asin(Math.Sin(lat) * Math.Cos(d) + Math.Cos(lat) * Math.Sin(d) * Math.Cos(brg));
                var lng2 = lng + Math.Atan2(Math.Sin(brg) * Math.Sin(d) * Math.Cos(lat), Math.Cos(d) - Math.Sin(lat) * Math.Sin(lat2));
                ring.Add(new[] { Math.Round(lng2 * 180 / Math.PI, 6), Math.Round(lat2 * 180 / Math.PI, 6) });
            }
            ring.Add(ring[0]);
            return ring;
        }
    }
}
