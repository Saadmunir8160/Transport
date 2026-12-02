using System.Collections.Concurrent;
using System.Net.Http.Json;
using System.Text.Json;

namespace AjkTransportSystem.API.Mobile.Services
{
    /// <summary>
    /// Road-shaped route lines from Google's Routes API, so the app can draw the
    /// route along the real road. Only the line comes from Google: distance,
    /// time and fares still come from our own road network (Dijkstra).
    ///
    /// Needs <c>GoogleMaps:ServerKey</c> (env <c>GoogleMaps__ServerKey</c>), a key with
    /// the Routes API enabled. Without it, or when Google fails, it returns null and the
    /// app draws the road-network path as before. Results are cached for 6 hours
    /// (per ~100 m of start and end) to keep requests, and cost, down.
    /// </summary>
    public class GoogleRoutes
    {
        private const string Endpoint = "https://routes.googleapis.com/directions/v2:computeRoutes";
        private static readonly TimeSpan CacheFor = TimeSpan.FromHours(6);
        private const int MaxCached = 2000;

        private readonly HttpClient _http;
        private readonly string? _key;
        private readonly ILogger<GoogleRoutes> _log;
        private readonly ConcurrentDictionary<string, (DateTime At, List<LatLng> Shape)> _cache = new();

        public GoogleRoutes(IConfiguration config, ILogger<GoogleRoutes> log)
        {
            _key = config["GoogleMaps:ServerKey"];
            _log = log;
            _http = new HttpClient { Timeout = TimeSpan.FromSeconds(5) };
        }

        public bool Configured => !string.IsNullOrWhiteSpace(_key);

        public async Task<List<LatLng>?> RoadShape(LatLng from, LatLng to)
        {
            if (!Configured) return null;

            var cacheKey = $"{from.Lat:F3},{from.Lng:F3}>{to.Lat:F3},{to.Lng:F3}";
            if (_cache.TryGetValue(cacheKey, out var hit) && DateTime.UtcNow - hit.At < CacheFor)
                return hit.Shape;

            try
            {
                using var req = new HttpRequestMessage(HttpMethod.Post, Endpoint)
                {
                    Content = JsonContent.Create(new
                    {
                        origin = new { location = new { latLng = new { latitude = from.Lat, longitude = from.Lng } } },
                        destination = new { location = new { latLng = new { latitude = to.Lat, longitude = to.Lng } } },
                        travelMode = "DRIVE",
                        routingPreference = "TRAFFIC_UNAWARE",
                        regionCode = "PK",
                    }),
                };
                req.Headers.Add("X-Goog-Api-Key", _key);
                req.Headers.Add("X-Goog-FieldMask", "routes.polyline.encodedPolyline");

                using var res = await _http.SendAsync(req);
                if (!res.IsSuccessStatusCode)
                {
                    _log.LogWarning("Google Routes answered {Status}; drawing the road-network path instead", (int)res.StatusCode);
                    return null;
                }
                using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
                if (!doc.RootElement.TryGetProperty("routes", out var routes) || routes.GetArrayLength() == 0) return null;
                var encoded = routes[0].GetProperty("polyline").GetProperty("encodedPolyline").GetString();
                if (string.IsNullOrEmpty(encoded)) return null;

                var shape = Decode(encoded);
                if (_cache.Count >= MaxCached) _cache.Clear();
                _cache[cacheKey] = (DateTime.UtcNow, shape);
                return shape;
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException or InvalidOperationException)
            {
                _log.LogWarning(ex, "Google Routes failed; drawing the road-network path instead");
                return null;
            }
        }

        /// <summary>Google's encoded polyline format (precision 5).</summary>
        public static List<LatLng> Decode(string encoded)
        {
            var points = new List<LatLng>();
            int index = 0, lat = 0, lng = 0;
            while (index < encoded.Length)
            {
                lat += Next(encoded, ref index);
                lng += Next(encoded, ref index);
                points.Add(new LatLng(lat / 1e5, lng / 1e5));
            }
            return points;
        }

        private static int Next(string s, ref int index)
        {
            int result = 0, shift = 0, b;
            do
            {
                b = s[index++] - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20 && index < s.Length);
            return (result & 1) != 0 ? ~(result >> 1) : result >> 1;
        }
    }
}
