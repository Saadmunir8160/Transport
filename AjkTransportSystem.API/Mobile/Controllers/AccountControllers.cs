using System.Text.RegularExpressions;
using AjkTransportSystem.API.Data;
using AjkTransportSystem.API.Mobile.Routing;
using AjkTransportSystem.API.Mobile.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AjkTransportSystem.API.Mobile.Controllers
{
    public record LoginBody(string? Phone, string? Email, string? Identifier, string Password, string? Mode);
    public record RefreshBody(string RefreshToken);
    public record ModeBody(string RefreshToken, string Mode);
    public record SignUpBody(string Name, string Email, string Phone, string Password, string? Language);
    public record CodeBody(string VerificationId, string Code);
    public record ResetStartBody(string? Phone, string? Email, string? Identifier);
    public record ResetCompleteBody(string ResetToken, string Password);

    /// <summary>Sign-in, sign-up (email code) and sessions for the Android app.</summary>
    [Route("m/api/auth")]
    public class MobileAuthController : MobileControllerBase
    {
        private readonly AppAuthService _auth;

        public MobileAuthController(AppAuthService auth)
        {
            _auth = auth;
        }

        private string? Ip => HttpContext.Connection.RemoteIpAddress?.ToString();
        private string? Device => Request.Headers.UserAgent.ToString();

        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginBody b) =>
            Ok(await _auth.Login(b.Identifier ?? b.Email ?? b.Phone ?? "", b.Password, b.Mode ?? "passenger", Ip, Device));

        [HttpPost("refresh")]
        public async Task<IActionResult> Refresh(RefreshBody b)
        {
            var t = await _auth.Refresh(b.RefreshToken);
            return Ok(new { accessToken = t.AccessToken, refreshToken = t.RefreshToken });
        }

        [HttpPost("logout")]
        public async Task<IActionResult> Logout(RefreshBody b)
        {
            await _auth.Logout(b.RefreshToken);
            return NoContent();
        }

        [HttpPost("mode")]
        public async Task<IActionResult> SwitchMode(ModeBody b) => Ok(await _auth.SwitchMode(b.RefreshToken, b.Mode));

        [HttpPost("register/start")]
        public async Task<IActionResult> RegisterStart(SignUpBody b) => StatusCode(202, await _auth.StartSignUp(b.Name, b.Email, b.Phone, b.Password, b.Language));

        [HttpPost("register/complete")]
        public async Task<IActionResult> RegisterComplete(CodeBody b) => StatusCode(201, await _auth.CompleteSignUp(b.VerificationId, b.Code, Ip, Device));

        [HttpPost("password/start")]
        public async Task<IActionResult> ResetStart(ResetStartBody b) => StatusCode(202, await _auth.StartReset(b.Identifier ?? b.Email ?? b.Phone ?? ""));

        [HttpPost("password/verify")]
        public async Task<IActionResult> ResetVerify(CodeBody b) => Ok(await _auth.VerifyReset(b.VerificationId, b.Code));

        [HttpPost("password/complete")]
        public async Task<IActionResult> ResetComplete(ResetCompleteBody b)
        {
            await _auth.CompleteReset(b.ResetToken, b.Password);
            return NoContent();
        }
    }

    public record ProfilePatch(string? Name, string? Language);
    public record CityBody(string CityId);
    public record VehicleBody(string Category, string Make, string Colour, string Plate, int? Year);

    /// <summary>The signed-in account: profile, city, notifications, becoming a driver.</summary>
    [Route("m/api/me")]
    [Authorize]
    public class MobileMeController : MobileControllerBase
    {
        public static readonly string[] RequiredDocs = { "cnicFront", "cnicBack", "licence", "vehicleReg", "photo" };
        private const long MaxDocBytes = 6 * 1024 * 1024;

        private readonly AppDbContext _db;
        private readonly AppAuthService _auth;
        private readonly RideAudit _audit;
        private readonly IConfiguration _config;
        private readonly IWebHostEnvironment _env;

        public MobileMeController(AppDbContext db, AppAuthService auth, RideAudit audit, IConfiguration config, IWebHostEnvironment env)
        {
            _db = db;
            _auth = auth;
            _audit = audit;
            _config = config;
            _env = env;
        }

        private async Task<Models.User> Me() =>
            await _db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.UserId == UserId) ?? throw new ApiException(401, "unauthorized", "Please sign in again");

        [HttpGet]
        public async Task<IActionResult> Get() => Ok(await _auth.UserView(await Me()));

        [HttpPatch]
        public async Task<IActionResult> Patch(ProfilePatch b)
        {
            var u = await Me();
            if (b.Name != null)
            {
                var name = b.Name.Trim();
                if (name.Length is < 2 or > 80) throw Invalid("name", "Enter your name");
                u.Name = name;
            }
            if (b.Language != null)
            {
                if (b.Language is not ("en" or "ur")) throw Invalid("language", "en or ur");
                var pref = await _db.AppUserPreferences.FindAsync(u.UserId);
                if (pref == null) _db.AppUserPreferences.Add(new AppUserPreference { UserId = u.UserId, Language = b.Language });
                else pref.Language = b.Language;
            }
            await _db.SaveChangesAsync();
            return Ok(await _auth.UserView(u));
        }

        [HttpPatch("city")]
        public async Task<IActionResult> SetCity(CityBody b)
        {
            if (!await _db.RideCities.AnyAsync(c => c.Id == b.CityId && c.Visible)) throw ApiException.NotFound("City not found");
            var pref = await _db.AppUserPreferences.FindAsync(UserId);
            if (pref == null) _db.AppUserPreferences.Add(new AppUserPreference { UserId = UserId, CityId = b.CityId });
            else pref.CityId = b.CityId;
            await _db.SaveChangesAsync();
            return Ok(new { cityId = b.CityId });
        }

        [HttpGet("notifications")]
        public async Task<IActionResult> Notifications()
        {
            var items = await _db.AppNotifications.AsNoTracking().Where(n => n.UserId == UserId).OrderByDescending(n => n.CreatedAt).Take(50).ToListAsync();
            var unread = await _db.AppNotifications.CountAsync(n => n.UserId == UserId && !n.IsRead);
            return Ok(new { unread, items = items.Select(RideNotifier.View) });
        }

        [HttpPost("notifications/read")]
        public async Task<IActionResult> MarkRead()
        {
            await _db.AppNotifications.Where(n => n.UserId == UserId && !n.IsRead).ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true));
            return NoContent();
        }

        /// <summary>
        /// Adds a driver profile to the signed-in account: CNIC, vehicle and 5 document
        /// photos (checked by file signature, kept in private storage). Approval by an admin.
        /// </summary>
        [HttpPost("driver")]
        [RequestSizeLimit(40 * 1024 * 1024)]
        public async Task<IActionResult> BecomeDriver([FromForm] string cnic, [FromForm] string vehicle)
        {
            var u = await Me();
            if (await _db.DriverProfiles.AnyAsync(d => d.UserId == u.UserId)) throw ApiException.Conflict("already_driver", "This account already has a driver profile");
            if (await _db.Rides.AnyAsync(r => r.PassengerId == u.UserId && (r.Status == "searching" || r.Status == "accepted" || r.Status == "arrived" || r.Status == "in_progress")))
                throw ApiException.Conflict("ride_in_progress", "Finish your current ride first");

            var cnicDigits = Regex.Replace(cnic ?? "", @"\D", "");
            if (cnicDigits.Length != 13) throw Invalid("cnic", "CNIC must have 13 digits");
            var formattedCnic = $"{cnicDigits[..5]}-{cnicDigits[5..12]}-{cnicDigits[12]}";
            VehicleBody v;
            try
            {
                v = Json.Read<VehicleBody>(vehicle ?? "");
            }
            catch
            {
                throw Invalid("vehicle", "Vehicle details are missing");
            }
            if (!RideService.Categories.Contains(v.Category)) throw Invalid("vehicle.category", "Choose a vehicle type");
            var plate = Regex.Replace((v.Plate ?? "").Trim().ToUpperInvariant(), @"\s+", " ");
            if (plate.Length is < 3 or > 15) throw Invalid("vehicle.plate", "Enter the registration plate");
            if (string.IsNullOrWhiteSpace(v.Make)) throw Invalid("vehicle.make", "Enter the make and model");
            if (await _db.DriverProfiles.AnyAsync(d => d.VehiclePlate == plate)) throw ApiException.Conflict("plate_taken", "This vehicle is already registered");

            var files = new List<(string Kind, IFormFile File, string Mime)>();
            foreach (var kind in RequiredDocs)
            {
                var f = Request.Form.Files.GetFile(kind);
                if (f == null || f.Length == 0) throw Invalid(kind, "Add this photo");
                if (f.Length > MaxDocBytes) throw Invalid(kind, "Photo is too large (max 6 MB)");
                var mime = await Sniff(f) ?? throw Invalid(kind, "Use a JPG, PNG or WEBP photo");
                files.Add((kind, f, mime));
            }

            var driver = new DriverProfile
            {
                UserId = u.UserId,
                Cnic = formattedCnic,
                VehicleCategory = v.Category,
                VehicleMake = v.Make.Trim(),
                VehicleColour = (v.Colour ?? "").Trim(),
                VehiclePlate = plate,
                VehicleYear = v.Year,
            };
            _db.DriverProfiles.Add(driver);
            await _db.SaveChangesAsync();

            var dir = DocumentDir(_config, _env);
            Directory.CreateDirectory(dir);
            foreach (var (kind, f, mime) in files)
            {
                var key = $"{driver.Id}-{kind}-{Guid.NewGuid():N}{(mime == "image/png" ? ".png" : mime == "image/webp" ? ".webp" : ".jpg")}";
                await using (var s = System.IO.File.Create(Path.Combine(dir, key))) await f.CopyToAsync(s);
                _db.DriverDocuments.Add(new DriverDocument { DriverProfileId = driver.Id, Kind = kind, StorageKey = key, MimeType = mime, Size = f.Length });
            }
            await _db.SaveChangesAsync();
            await _audit.Write(u.UserId, "driver.registered", "DriverProfile", driver.Id.ToString(), new { driver.VehicleCategory, driver.VehiclePlate });

            // continue in driver mode with a fresh session (it waits on the approval screen)
            return StatusCode(201, await _auth.NewSession(u, "driver", HttpContext.Connection.RemoteIpAddress?.ToString(), Request.Headers.UserAgent.ToString()));
        }

        /// <summary>Private folder for driver documents (never served statically).</summary>
        public static string DocumentDir(IConfiguration config, IWebHostEnvironment env) =>
            config["Mobile:DocumentDir"] is { Length: > 0 } d ? d : Path.Combine(env.ContentRootPath, "App_Data", "driver-documents");

        /// <summary>JPEG / PNG / WEBP by their first bytes, not by the name the phone sent.</summary>
        private static async Task<string?> Sniff(IFormFile f)
        {
            var head = new byte[12];
            await using var s = f.OpenReadStream();
            var n = await s.ReadAsync(head);
            if (n >= 3 && head[0] == 0xFF && head[1] == 0xD8 && head[2] == 0xFF) return "image/jpeg";
            if (n >= 8 && head[0] == 0x89 && head[1] == 0x50 && head[2] == 0x4E && head[3] == 0x47) return "image/png";
            if (n >= 12 && head[0] == 'R' && head[1] == 'I' && head[2] == 'F' && head[3] == 'F' && head[8] == 'W' && head[9] == 'E' && head[10] == 'B' && head[11] == 'P') return "image/webp";
            return null;
        }
    }

    public record PlanBody(LatLng Pickup, LatLng Dropoff, string? Optimize);

    /// <summary>Public reads the app needs before and while booking: cities, the road network, routing, map lookups.</summary>
    [Route("m/api")]
    public class MobilePublicController : MobileControllerBase
    {
        private readonly AppDbContext _db;
        private readonly RoadNetwork _network;
        private readonly CityService _cities;

        public MobilePublicController(AppDbContext db, RoadNetwork network, CityService cities)
        {
            _db = db;
            _network = network;
            _cities = cities;
        }

        private static readonly DateTime Started = DateTime.UtcNow;

        /// <summary>Health and feature flags for the app (intercity stays off until the bus booking is wired to the app).</summary>
        [HttpGet("health")]
        public async Task<IActionResult> Health()
        {
            var dbOk = await _db.Database.CanConnectAsync();
            return Ok(new
            {
                status = dbOk ? "ok" : "degraded",
                version = "1.0.0",
                uptimeSec = (int)(DateTime.UtcNow - Started).TotalSeconds,
                database = dbOk ? "connected" : "disconnected",
                features = new
                {
                    intercity = false,
                    // road-shaped route lines from Google (GoogleMaps__ServerKey set on the server)
                    roadRoutes = HttpContext.RequestServices.GetService<Services.GoogleRoutes>()?.Configured ?? false,
                },
            });
        }

        [HttpGet("cities")]
        public async Task<IActionResult> Cities()
        {
            var list = await _db.RideCities.AsNoTracking().Where(c => c.Visible).OrderBy(c => c.SortOrder).ToListAsync();
            return Ok(list.Select(CityService.PublicView));
        }

        private object? NearestPlace(double lat, double lng, string lang)
        {
            var nearest = _network.Graph.NearestNodes(new LatLng(lat, lng), 1).FirstOrDefault();
            if (nearest.Node == null || nearest.Km > 3) return null;
            var name = lang == "ur" ? nearest.Node.NameUr : nearest.Node.NameEn;
            return new { title = lang == "ur" ? $"{name} کے قریب" : $"Near {name}", subtitle = nearest.Node.District, area = nearest.Node.District, source = "azadmove" };
        }

        [HttpGet("cities/resolve")]
        [Authorize]
        public async Task<IActionResult> Resolve([FromQuery] double lat, [FromQuery] double lng, [FromQuery] string lang = "en")
        {
            var city = await _cities.CityAt(new LatLng(lat, lng));
            var near = _network.Graph.NearestNodes(new LatLng(lat, lng), 1).FirstOrDefault();
            var address = NearestPlace(lat, lng, lang);
            return Ok(new { city = city == null ? null : CityService.PublicView(city), area = near.Node != null && near.Km <= 3 ? near.Node.District : null, address });
        }

        [HttpGet("maps/reverse")]
        [Authorize]
        public IActionResult Reverse([FromQuery] double lat, [FromQuery] double lng, [FromQuery] string lang = "en") => Ok(NearestPlace(lat, lng, lang));

        /// <summary>
        /// Address search beyond the AJK places: no search provider is configured, so the
        /// app shows its own place list only (it already has them from /routing/network).
        /// </summary>
        [HttpGet("maps/search")]
        [Authorize]
        public IActionResult Search() => Ok(Array.Empty<object>());

        [HttpGet("maps/place/{id}")]
        [Authorize]
        public IActionResult Place(string id) => throw ApiException.NotFound("Place not found");

        [HttpGet("routing/network")]
        public IActionResult Network()
        {
            var g = _network.Graph;
            return Ok(new
            {
                places = g.Nodes.Values.Select(p => new { id = p.Id, name = new { en = p.NameEn, ur = p.NameUr }, district = p.District, lat = p.Lat, lng = p.Lng, kind = p.Kind }),
                segments = g.Segments.Select(s => new { id = s.Id, from = s.From, to = s.To, road = s.Road, terrain = s.Terrain, status = s.Status }),
            });
        }

        /// <summary>Dijkstra route between two points (live ETA in the app).</summary>
        [HttpPost("routing/plan")]
        public IActionResult Plan(PlanBody b)
        {
            var plan = Planner.PlanRoute(_network.Graph, b.Pickup, b.Dropoff, b.Optimize == "distance" ? "distance" : "time")
                ?? throw new ApiException(422, "no_route", "No route found between these points");
            return Ok(plan);
        }
    }
}
