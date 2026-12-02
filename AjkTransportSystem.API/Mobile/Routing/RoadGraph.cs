namespace AjkTransportSystem.API.Mobile.Routing
{
    public record PlaceNode(string Id, string NameEn, string NameUr, string District, double Lat, double Lng, string Kind);

    public record RoadSegment(string Id, string From, string To, string Road, string Terrain, double? DistanceKm = null, double? AvgSpeedKmh = null, bool OneWay = false, string Status = "open");

    /// <summary>A directed edge in the adjacency list. Two-way roads become two edges.</summary>
    public record Edge(string To, string SegmentId, string Road, string Terrain, double Km, double Minutes, string Source);

    /// <summary>What Dijkstra needs from a graph; lets the planner add temporary nodes.</summary>
    public interface IGraphView
    {
        bool HasNode(string id);
        IReadOnlyList<Edge> Neighbors(string id);
    }

    public class GraphValidationException : Exception
    {
        public GraphValidationException(string message) : base(message) { }
    }

    /// <summary>
    /// The road network as an adjacency list (sparse: a town links to 2-4 others,
    /// so O(V + E) memory instead of an O(V²) matrix). Built and validated in
    /// O(V + E); closed roads stay in Segments but get no edges.
    /// </summary>
    public class RoadGraph : IGraphView
    {
        /// <summary>Winding factor (road vs straight line) and average speed per terrain.</summary>
        public static readonly IReadOnlyDictionary<string, (double Winding, double SpeedKmh)> Terrain = new Dictionary<string, (double, double)>
        {
            ["city"] = (1.25, 22),
            ["plain"] = (1.2, 50),
            ["hill"] = (1.45, 34),
            ["mountain"] = (1.7, 26),
        };

        public IReadOnlyDictionary<string, PlaceNode> Nodes { get; }
        public IReadOnlyList<RoadSegment> Segments { get; }
        private readonly Dictionary<string, List<Edge>> _adjacency;
        public int EdgeCount { get; }
        public int NodeCount => Nodes.Count;

        private RoadGraph(Dictionary<string, PlaceNode> nodes, List<RoadSegment> segments, Dictionary<string, List<Edge>> adjacency)
        {
            Nodes = nodes;
            Segments = segments;
            _adjacency = adjacency;
            EdgeCount = adjacency.Values.Sum(l => l.Count);
        }

        public static (double Km, double Minutes, string Source) EstimateEdge(LatLng from, LatLng to, string terrain, double? measuredKm = null, double? speedKmh = null)
        {
            if (!Terrain.TryGetValue(terrain, out var t)) throw new GraphValidationException($"Unknown terrain \"{terrain}\"");
            var km = measuredKm ?? Geo.HaversineKm(from, to) * t.Winding;
            var speed = speedKmh ?? t.SpeedKmh;
            return (km, km / speed * 60, measuredKm == null ? "estimated" : "measured");
        }

        public static RoadGraph Build(IEnumerable<PlaceNode> places, IEnumerable<RoadSegment> segments)
        {
            var nodes = new Dictionary<string, PlaceNode>();
            foreach (var p in places)
            {
                if (nodes.ContainsKey(p.Id)) throw new GraphValidationException($"Duplicate place id \"{p.Id}\"");
                if (Math.Abs(p.Lat) > 90 || Math.Abs(p.Lng) > 180) throw new GraphValidationException($"Place \"{p.Id}\" has invalid coordinates");
                nodes[p.Id] = p;
            }

            var adjacency = nodes.Keys.ToDictionary(id => id, _ => new List<Edge>());
            var seen = new HashSet<string>();
            var list = segments.ToList();
            foreach (var s in list)
            {
                if (!nodes.TryGetValue(s.From, out var a) || !nodes.TryGetValue(s.To, out var b))
                    throw new GraphValidationException($"Segment \"{s.Id}\" references an unknown place");
                if (s.From == s.To) throw new GraphValidationException($"Segment \"{s.Id}\" is a loop");
                if (!seen.Add(s.Id)) throw new GraphValidationException($"Duplicate segment id \"{s.Id}\"");
                // Dijkstra is only correct for non-negative weights, so bad data is refused here
                if (s.DistanceKm is double d && !(d >= 0)) throw new GraphValidationException($"Segment \"{s.Id}\" has a negative or invalid length");
                if (s.AvgSpeedKmh is double v && !(v > 0)) throw new GraphValidationException($"Segment \"{s.Id}\" must have a positive speed");
                if (s.Status == "closed") continue;

                var cost = EstimateEdge(new LatLng(a.Lat, a.Lng), new LatLng(b.Lat, b.Lng), s.Terrain, s.DistanceKm, s.AvgSpeedKmh);
                adjacency[s.From].Add(new Edge(s.To, s.Id, s.Road, s.Terrain, cost.Km, cost.Minutes, cost.Source));
                if (!s.OneWay) adjacency[s.To].Add(new Edge(s.From, s.Id, s.Road, s.Terrain, cost.Km, cost.Minutes, cost.Source));
            }
            return new RoadGraph(nodes, list, adjacency);
        }

        public bool HasNode(string id) => _adjacency.ContainsKey(id);

        public IReadOnlyList<Edge> Neighbors(string id) => _adjacency.TryGetValue(id, out var l) ? l : Array.Empty<Edge>();

        /// <summary>k nearest places by straight-line distance (O(V) scan).</summary>
        public List<(PlaceNode Node, double Km)> NearestNodes(LatLng point, int k) =>
            Nodes.Values.Select(n => (n, Geo.HaversineKm(point.Lat, point.Lng, n.Lat, n.Lng)))
                .OrderBy(x => x.Item2).Take(k).ToList();
    }

    /// <summary>Base graph plus extra edges (pickup/drop-off links) without copying or changing the base.</summary>
    public class OverlayGraph : IGraphView
    {
        private readonly IGraphView _base;
        private readonly Dictionary<string, List<Edge>> _extra;

        public OverlayGraph(IGraphView baseGraph, Dictionary<string, List<Edge>> extra)
        {
            _base = baseGraph;
            _extra = extra;
        }

        public bool HasNode(string id) => _base.HasNode(id) || _extra.ContainsKey(id);

        public IReadOnlyList<Edge> Neighbors(string id)
        {
            var own = _base.HasNode(id) ? _base.Neighbors(id) : Array.Empty<Edge>();
            return _extra.TryGetValue(id, out var more) ? own.Concat(more).ToList() : own;
        }
    }
}
