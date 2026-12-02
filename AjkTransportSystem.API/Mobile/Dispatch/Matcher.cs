using AjkTransportSystem.API.Mobile.Routing;

namespace AjkTransportSystem.API.Mobile.Dispatch
{
    /// <summary>Tunable parameters of nearest-driver matching.</summary>
    public record DispatchConfig
    {
        /// <summary>Search rings in km: widen only when the smaller ring is empty.</summary>
        public double[] RingsKm { get; init; } = { 3, 8, 20 };
        /// <summary>A driver whose last GPS fix is older than this is not considered.</summary>
        public int FreshGpsSec { get; init; } = 60;
        /// <summary>How many of the closest drivers (by air) get a real road ETA from Dijkstra.</summary>
        public int RoadEtaTopN { get; init; } = 5;
        public int MaxCandidates { get; init; } = 25;
        /// <summary>"Virtual minutes" added per rating star below 5.</summary>
        public double RatingPenaltyPerStar { get; init; } = 4;
        public double IdleBonusPerMin { get; init; } = 0.1;
        public double IdleBonusCapMin { get; init; } = 30;

        public static readonly DispatchConfig Default = new();
    }

    /// <summary>What the matcher knows about a driver at the moment of a request.</summary>
    public record DriverSnapshot(
        int Id,
        string Name,
        string Category,
        string VerificationStatus,
        bool IsActive,
        bool IsOnline,
        bool IsBusy,
        LatLng Location,
        DateTime LastLocationAt,
        double Rating,
        DateTime? LastTripEndedAt);

    public record ScoreParts(double Eta, double RatingPenalty, double IdleBonus);

    public record ScoredDriver(int DriverId, string Name, double AirKm, double RoadKm, int RoadEtaMin, double Rating, double IdleMin, ScoreParts Parts, double Score);

    public record Exclusion(int DriverId, string Reason);

    public record MatchResult(double? RingKm, List<ScoredDriver> Ranked, List<(int DriverId, double AirKm)> Reserve, List<Exclusion> Excluded);

    public static class Matcher
    {
        /// <summary>
        /// Step 1: null when the driver may receive the request, otherwise the first
        /// rule they fail (account problems first, then availability).
        /// </summary>
        public static string? CheckEligibility(DriverSnapshot d, string category, DateTime now, int freshGpsSec, IReadOnlySet<int> declined)
        {
            if (!d.IsActive) return "inactive";
            if (d.VerificationStatus != "approved") return "not_verified";
            if (!d.IsOnline) return "offline";
            if (d.IsBusy) return "busy";
            if (d.Category != category) return "wrong_category";
            if (declined.Contains(d.Id)) return "declined";
            // never treat an old GPS position as the driver's live position
            if ((now - d.LastLocationAt).TotalSeconds > freshGpsSec) return "stale_gps";
            return null;
        }

        /// <summary>
        /// score = roadEtaMin + ratingPenaltyPerStar × (5 − rating) − min(idleMin, cap) × idleBonusPerMin.
        /// The pickup ETA dominates; a 4.0★ driver counts as 4 minutes further away
        /// than a 5.0★ one; drivers who waited longest get up to 3 minutes' advantage.
        /// </summary>
        public static (double Score, ScoreParts Parts) ScoreDriver(double roadEtaMin, double rating, double idleMin, DispatchConfig cfg)
        {
            var ratingPenalty = cfg.RatingPenaltyPerStar * (5 - Math.Min(5, Math.Max(1, rating)));
            var idleBonus = Math.Min(idleMin, cfg.IdleBonusCapMin) * cfg.IdleBonusPerMin;
            return (roadEtaMin + ratingPenalty - idleBonus, new ScoreParts(roadEtaMin, ratingPenalty, idleBonus));
        }

        /// <summary>
        /// Nearest Driver Matching:
        ///  1. eligibility filter (verified, active, online, free, right vehicle, not declined, GPS &lt; 60 s old);
        ///  2. straight-line (Haversine) distance; use the 3 km ring, widen to 8 and 20 km only if empty;
        ///  3. for the closest N by air, the real road ETA from Dijkstra (in the mountains a
        ///     driver 2 km away across a river can be 15 km away by road);
        ///  4. score and rank; ties broken by air distance.
        /// </summary>
        public static MatchResult Match(LatLng pickup, string category, IEnumerable<DriverSnapshot> drivers, RoadGraph graph, DateTime? now = null, IReadOnlySet<int>? declined = null, DispatchConfig? config = null)
        {
            var cfg = config ?? DispatchConfig.Default;
            var at = now ?? DateTime.UtcNow;
            var declinedSet = declined ?? new HashSet<int>();
            var excluded = new List<Exclusion>();
            var eligible = new List<(DriverSnapshot D, double AirKm)>();

            foreach (var d in drivers)
            {
                var reason = CheckEligibility(d, category, at, cfg.FreshGpsSec, declinedSet);
                if (reason != null) excluded.Add(new Exclusion(d.Id, reason));
                else eligible.Add((d, Geo.HaversineKm(d.Location, pickup)));
            }

            double? ringKm = null;
            var inRing = new List<(DriverSnapshot D, double AirKm)>();
            foreach (var r in cfg.RingsKm)
            {
                inRing = eligible.Where(c => c.AirKm <= r).ToList();
                if (inRing.Count > 0)
                {
                    ringKm = r;
                    break;
                }
            }
            var inRingIds = inRing.Select(c => c.D.Id).ToHashSet();
            foreach (var c in eligible)
                if (!inRingIds.Contains(c.D.Id)) excluded.Add(new Exclusion(c.D.Id, "out_of_range"));

            var byAir = inRing.OrderBy(c => c.AirKm).Take(cfg.MaxCandidates).ToList();
            var top = byAir.Take(cfg.RoadEtaTopN).ToList();
            var reserve = byAir.Skip(cfg.RoadEtaTopN).Select(c => (c.D.Id, Geo.RoundTo(c.AirKm, 2))).ToList();

            var ranked = new List<ScoredDriver>();
            foreach (var (d, airKm) in top)
            {
                var road = Planner.PlanRoute(graph, d.Location, pickup, "time");
                if (road == null)
                {
                    excluded.Add(new Exclusion(d.Id, "no_road"));
                    continue;
                }
                var idleMin = d.LastTripEndedAt == null ? cfg.IdleBonusCapMin : Math.Max(0, (at - d.LastTripEndedAt.Value).TotalMinutes);
                var (score, parts) = ScoreDriver(road.DurationMin, d.Rating, idleMin, cfg);
                ranked.Add(new ScoredDriver(d.Id, d.Name, Geo.RoundTo(airKm, 2), road.DistanceKm, road.DurationMin, d.Rating, Geo.RoundTo(idleMin, 1),
                    new ScoreParts(parts.Eta, Geo.RoundTo(parts.RatingPenalty, 2), Geo.RoundTo(parts.IdleBonus, 2)), Geo.RoundTo(score, 2)));
            }

            ranked = ranked.OrderBy(r => r.Score).ThenBy(r => r.AirKm).ToList();
            return new MatchResult(ringKm, ranked, reserve, excluded);
        }
    }
}
