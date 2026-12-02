namespace AjkTransportSystem.API.Mobile
{
    /// <summary>A point on the map (WGS84 degrees).</summary>
    public record LatLng(double Lat, double Lng);

    /// <summary>A pickup or drop-off: a point with the name the passenger chose.</summary>
    public record Stop(string Label, double Lat, double Lng);

    public static class Geo
    {
        public const double EarthRadiusKm = 6371;

        private static double Rad(double deg) => deg * Math.PI / 180;

        /// <summary>Great-circle (Haversine) distance in km.</summary>
        public static double HaversineKm(double lat1, double lng1, double lat2, double lng2)
        {
            var dLat = Rad(lat2 - lat1);
            var dLng = Rad(lng2 - lng1);
            var h = Math.Pow(Math.Sin(dLat / 2), 2) + Math.Cos(Rad(lat1)) * Math.Cos(Rad(lat2)) * Math.Pow(Math.Sin(dLng / 2), 2);
            return 2 * EarthRadiusKm * Math.Asin(Math.Min(1, Math.Sqrt(h)));
        }

        public static double HaversineKm(LatLng a, LatLng b) => HaversineKm(a.Lat, a.Lng, b.Lat, b.Lng);

        public static double RoundTo(double n, int digits = 1)
        {
            var f = Math.Pow(10, digits);
            return Math.Round(n * f, MidpointRounding.AwayFromZero) / f;
        }

        /// <summary>Rs, rounded to 10 like every fare.</summary>
        public static int Round10(double n) => (int)(Math.Round(n / 10, MidpointRounding.AwayFromZero) * 10);

        /// <summary>Point in a closed [lng, lat] ring (ray casting).</summary>
        public static bool InPolygon(LatLng p, IReadOnlyList<double[]> ring)
        {
            var inside = false;
            for (int i = 0, j = ring.Count - 1; i < ring.Count; j = i++)
            {
                double xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
                if ((yi > p.Lat) != (yj > p.Lat) && p.Lng < (xj - xi) * (p.Lat - yi) / (yj - yi) + xi) inside = !inside;
            }
            return inside;
        }
    }
}
