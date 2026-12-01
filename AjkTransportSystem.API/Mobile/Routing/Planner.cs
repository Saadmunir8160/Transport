namespace AjkTransportSystem.API.Mobile.Routing
{
    public record RouteLeg(string From, string To, string Road, string Terrain, double Km, double Minutes, string Source);

    public record ViaPlace(string Id, LocalizedName Name);

    public record LocalizedName(string En, string Ur);

    /// <summary>The route the apps draw and fares are priced from (same JSON shape as before).</summary>
    public record RoutePlan(
        string Optimize,
        double DistanceKm,
        int DurationMin,
        double HillShare,
        bool Approximate,
        List<ViaPlace> Via,
        List<string> Roads,
        List<RouteLeg> Legs,
        List<LatLng> Path);

    public static class Planner
    {
        private const string Start = "@start";
        private const string End = "@end";

        private static Edge AccessEdge(LatLng from, LatLng to, string toId)
        {
            var c = RoadGraph.EstimateEdge(from, to, "city");
            return new Edge(toId, "access", "Local road", "city", c.Km, c.Minutes, "access");
        }

        private static RoutePlan ToPlan(RoadGraph graph, DijkstraResult r, string optimize, Func<string, LatLng> pointOf)
        {
            var legs = r.Edges.Select((e, i) => new RouteLeg(r.Nodes[i], e.To, e.Road, e.Terrain, Geo.RoundTo(e.Km, 2), Geo.RoundTo(e.Minutes, 1), e.Source)).ToList();
            var distanceKm = r.Edges.Sum(e => e.Km);
            var durationMin = r.Edges.Sum(e => e.Minutes);
            var hillKm = r.Edges.Where(e => e.Terrain is "hill" or "mountain").Sum(e => e.Km);
            var roads = new List<string>();
            foreach (var e in r.Edges)
                if (e.Source != "access" && (roads.Count == 0 || roads[^1] != e.Road)) roads.Add(e.Road);

            return new RoutePlan(
                optimize,
                Geo.RoundTo(distanceKm, 1),
                Math.Max(1, (int)Math.Round(durationMin, MidpointRounding.AwayFromZero)),
                distanceKm > 0 ? Geo.RoundTo(hillKm / distanceKm, 2) : 0,
                r.Edges.Any(e => e.Source == "estimated"),
                r.Nodes.Where(graph.Nodes.ContainsKey).Select(id => new ViaPlace(id, new LocalizedName(graph.Nodes[id].NameEn, graph.Nodes[id].NameUr))).ToList(),
                roads,
                legs,
                r.Nodes.Select(pointOf).ToList());
        }

        /// <summary>Shortest route between two places of the network.</summary>
        public static RoutePlan? BetweenPlaces(RoadGraph graph, string fromId, string toId, string optimize = "time")
        {
            var r = Dijkstra.Run(graph, fromId, toId, Dijkstra.WeightFor(optimize));
            return r == null ? null : ToPlan(graph, r, optimize, id => new LatLng(graph.Nodes[id].Lat, graph.Nodes[id].Lng));
        }

        /// <summary>
        /// Route between two GPS points (pickup → drop-off, or a driver → the pickup).
        /// Temporary start/end nodes are linked by straight "access" edges to the
        /// nearest places (only those at most <paramref name="snapSlackKm"/> further
        /// than the nearest, so a point by a river isn't linked across it); Dijkstra
        /// picks the best entry and exit. The base graph is never modified.
        /// </summary>
        public static RoutePlan? PlanRoute(RoadGraph graph, LatLng pickup, LatLng dropoff, string optimize = "time", int snapK = 3, double snapSlackKm = 1, double directKm = 2.5)
        {
            var extra = new Dictionary<string, List<Edge>> { [Start] = new(), [End] = new() };
            void Add(string from, Edge e)
            {
                if (!extra.TryGetValue(from, out var l)) extra[from] = l = new List<Edge>();
                l.Add(e);
            }

            List<PlaceNode> Near(LatLng p)
            {
                var list = graph.NearestNodes(p, snapK);
                var best = list.Count > 0 ? list[0].Km : 0;
                return list.Where(n => n.Km <= best + snapSlackKm).Select(n => n.Node).ToList();
            }

            var startNodes = Near(pickup);
            var endNodes = Near(dropoff);
            if (startNodes.Count == 0 || endNodes.Count == 0) return null;

            foreach (var n in startNodes) Add(Start, AccessEdge(pickup, new LatLng(n.Lat, n.Lng), n.Id));
            foreach (var n in endNodes) Add(n.Id, AccessEdge(new LatLng(n.Lat, n.Lng), dropoff, End));
            if (Geo.HaversineKm(pickup, dropoff) < directKm && startNodes[0].Id == endNodes[0].Id)
                Add(Start, AccessEdge(pickup, dropoff, End));

            var r = Dijkstra.Run(new OverlayGraph(graph, extra), Start, End, Dijkstra.WeightFor(optimize));
            if (r == null) return null;
            return ToPlan(graph, r, optimize, id => id == Start ? pickup : id == End ? dropoff : new LatLng(graph.Nodes[id].Lat, graph.Nodes[id].Lng));
        }
    }
}
