namespace AjkTransportSystem.API.Mobile
{
    /// <summary>An admin's rates for one vehicle type.</summary>
    public record FareRate(double Base, double PerKm, double PerMin, double MinimumFare);

    /// <summary>The price shown before booking (same JSON shape the app reads).</summary>
    public record FareBreakdown(double Base, double PerKm, double PerMin, int DistancePart, int TimePart, double MinimumFare, bool MinimumApplied, int Total, bool Preview, bool IsDemo, int Version);

    public record FareLimits(int MinimumFare, int? MaximumFare);

    public record OfferRange(int Min, int Max);

    /// <summary>Fare rules (pure functions, unit-tested). No rates are built in: an admin enters them.</summary>
    public static class Fares
    {
        public static FareBreakdown Estimate(FareRate rate, double km, double minutes, bool isDemo, int version)
        {
            var distancePart = rate.PerKm * km;
            var timePart = rate.PerMin * minutes;
            var raw = rate.Base + distancePart + timePart;
            var minimumApplied = raw < rate.MinimumFare;
            return new FareBreakdown(rate.Base, rate.PerKm, rate.PerMin, (int)Math.Round(distancePart), (int)Math.Round(timePart), rate.MinimumFare, minimumApplied,
                Geo.Round10(minimumApplied ? rate.MinimumFare : raw), isDemo, isDemo, version);
        }

        /// <summary>
        /// Offers mode: what a passenger may offer, from the recommended fare and the
        /// admin's bidding limits, never below the minimum or above the maximum fare.
        /// </summary>
        public static OfferRange OfferRangeFor(int recommended, FareLimits limits, int minOfferPct, int maxOfferPct)
        {
            var max = Math.Max(limits.MinimumFare, Geo.Round10(recommended * maxOfferPct / 100.0));
            var cappedMax = limits.MaximumFare is int m ? Math.Min(max, m) : max;
            var min = Math.Min(cappedMax, Math.Max(limits.MinimumFare, Geo.Round10(recommended * minOfferPct / 100.0)));
            return new OfferRange(min, cappedMax);
        }

        /// <summary>The highest counter-offer a driver may make on a request.</summary>
        public static int CounterCeiling(int recommended, FareLimits limits, int maxCounterPct)
        {
            var ceiling = Math.Max(limits.MinimumFare, Geo.Round10(recommended * maxCounterPct / 100.0));
            return limits.MaximumFare is int m ? Math.Min(ceiling, m) : ceiling;
        }

        /// <summary>
        /// Final fare (fixed mode). Not enough GPS (measured &lt; 50 % of the plan):
        /// the estimate. Otherwise recomputed from measured km and real minutes,
        /// never above estimate + 15 % and never below the minimum fare.
        /// </summary>
        public static (int Total, string Basis) FinalFare(int estimateTotal, FareRate rate, double plannedKm, double measuredKm, double minutes)
        {
            if (plannedKm > 0 && measuredKm < plannedKm * 0.5) return (estimateTotal, "estimate");
            var recomputed = Estimate(rate, measuredKm, minutes, false, 0).Total;
            var cap = Geo.Round10(estimateTotal * 1.15);
            return ((int)Math.Max(rate.MinimumFare, Math.Min(recomputed, cap)), "measured");
        }
    }

    /// <summary>GPS rules for trips (pure functions, unit-tested).</summary>
    public static class GpsRules
    {
        /// <summary>The driver must be this close to the pickup to mark "arrived".</summary>
        public const double ArrivalRadiusKm = 0.15;
        public const int ArrivalFreshSec = 60;
        /// <summary>Faster than this between two fixes is a GPS jump, not driving.</summary>
        public const double MaxPlausibleKmh = 140;
        public const double MaxAccuracyM = 100;

        public static (bool Ok, string? Reason, double? Km) IsAtPickup(LatLng? driver, DateTime? at, LatLng pickup, DateTime now)
        {
            if (driver == null || at == null) return (false, "no_location", null);
            if ((now - at.Value).TotalSeconds > ArrivalFreshSec) return (false, "stale_location", null);
            var km = Geo.HaversineKm(driver, pickup);
            return km <= ArrivalRadiusKm ? (true, null, km) : (false, "too_far", km);
        }

        /// <summary>
        /// How many km a new fix adds to the measured distance. Inaccurate,
        /// out-of-order or impossibly fast fixes are rejected, so one bad reading
        /// in the mountains can't inflate a fare.
        /// </summary>
        public static (double Km, bool Accept) TrackDelta(LatLng? prev, DateTime? prevAt, LatLng next, DateTime nextAt, double? accuracyM)
        {
            if (accuracyM is double acc && acc > MaxAccuracyM) return (0, false);
            if (prev == null || prevAt == null) return (0, true);
            var dtH = (nextAt - prevAt.Value).TotalHours;
            if (dtH <= 0) return (0, false);
            var km = Geo.HaversineKm(prev, next);
            if (km / dtH > MaxPlausibleKmh) return (0, false);
            return (km, true);
        }
    }
}
