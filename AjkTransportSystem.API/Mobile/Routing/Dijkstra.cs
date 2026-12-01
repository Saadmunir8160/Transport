namespace AjkTransportSystem.API.Mobile.Routing
{
    public record DijkstraStats(int Visited, int Relaxed, int EdgesScanned, int HeapPushes);

    public record DijkstraResult(double Cost, List<string> Nodes, List<Edge> Edges, DijkstraStats Stats);

    public static class Dijkstra
    {
        public static Func<Edge, double> WeightFor(string optimize) =>
            optimize == "distance" ? e => e.Km : e => e.Minutes;

        /// <summary>
        /// Single-source shortest path, stopping early at <paramref name="target"/>.
        ///
        ///   dist[s] = 0, dist[v] = ∞; push (s, 0)
        ///   while heap not empty: (u, d) = pop min; skip if finalised (lazy deletion);
        ///     finalise u; stop at target;
        ///     for each edge u→v: if d + w &lt; dist[v]: dist[v] = d + w; prev[v] = u; push (v, dist[v])
        ///
        /// O((V + E) log V) time with a binary heap (.NET PriorityQueue). Negative
        /// weights would break the algorithm and are rejected.
        /// </summary>
        public static DijkstraResult? Run(IGraphView graph, string source, string target, Func<Edge, double> weight)
        {
            if (!graph.HasNode(source) || !graph.HasNode(target)) return null;
            int visited = 0, relaxed = 0, scanned = 0, pushes = 0;

            var dist = new Dictionary<string, double> { [source] = 0 };
            var prev = new Dictionary<string, (string From, Edge Edge)>();
            var done = new HashSet<string>();
            var heap = new PriorityQueue<string, double>();
            heap.Enqueue(source, 0);
            pushes++;

            while (heap.TryDequeue(out var u, out var d))
            {
                if (!done.Add(u)) continue;
                visited++;
                if (u == target) break;
                foreach (var edge in graph.Neighbors(u))
                {
                    scanned++;
                    if (done.Contains(edge.To)) continue;
                    var w = weight(edge);
                    if (!(w >= 0)) throw new ArgumentOutOfRangeException(nameof(weight), $"Edge {edge.SegmentId} has an invalid weight ({w})");
                    var candidate = d + w;
                    if (candidate < (dist.TryGetValue(edge.To, out var cur) ? cur : double.PositiveInfinity))
                    {
                        dist[edge.To] = candidate;
                        prev[edge.To] = (u, edge);
                        heap.Enqueue(edge.To, candidate);
                        relaxed++;
                        pushes++;
                    }
                }
            }

            if (!done.Contains(target)) return null;

            // walk prev[] back from the target to rebuild the path
            var nodes = new List<string> { target };
            var edges = new List<Edge>();
            for (var cur = target; cur != source;)
            {
                var step = prev[cur];
                edges.Insert(0, step.Edge);
                nodes.Insert(0, step.From);
                cur = step.From;
            }
            return new DijkstraResult(dist[target], nodes, edges, new DijkstraStats(visited, relaxed, scanned, pushes));
        }
    }
}
