import type { RoadmapNode, RoadmapEdge, LayoutDirection } from "./types";
import { NODE_DIMENSIONS } from "./types";

export type Point = { x: number; y: number };

const GAP_MAIN = 90; // spacing along the flow axis (between ranks)
const GAP_CROSS = 36; // spacing across the flow axis (within a rank)

/**
 * Layered auto-layout over the combined DAG of parent→child and prerequisite
 * edges. Rank = longest path from a root, which keeps prerequisites strictly
 * to the left/above their dependents. Pure: returns a position per node id.
 * Callers must not move nodes marked `locked` (see §8) — filter before writing.
 */
export function computeLayout(
  nodes: RoadmapNode[],
  edges: RoadmapEdge[],
  direction: LayoutDirection = "LR",
): Map<string, Point> {
  const ids = nodes.map((n) => n.id);
  const idSet = new Set(ids);

  // Build DAG: parent→child + prerequisite/next edges define flow direction.
  const adj = new Map<string, Set<string>>();
  const indeg = new Map<string, number>(ids.map((id) => [id, 0]));
  const addEdge = (a: string, b: string) => {
    if (!idSet.has(a) || !idSet.has(b) || a === b) return;
    let set = adj.get(a);
    if (!set) adj.set(a, (set = new Set()));
    if (!set.has(b)) {
      set.add(b);
      indeg.set(b, (indeg.get(b) ?? 0) + 1);
    }
  };
  for (const n of nodes) if (n.parent_node_id) addEdge(n.parent_node_id, n.id);
  for (const e of edges) {
    if (e.type === "prerequisite" || e.type === "next") addEdge(e.source_node_id, e.target_node_id);
  }

  // Longest-path ranking via Kahn; cyclic remainder gets rank 0.
  const rank = new Map<string, number>(ids.map((id) => [id, 0]));
  const localIndeg = new Map(indeg);
  const queue = ids.filter((id) => (localIndeg.get(id) ?? 0) === 0);
  const seen = new Set<string>();
  while (queue.length) {
    const u = queue.shift()!;
    if (seen.has(u)) continue;
    seen.add(u);
    const ru = rank.get(u) ?? 0;
    for (const v of adj.get(u) ?? []) {
      rank.set(v, Math.max(rank.get(v) ?? 0, ru + 1));
      localIndeg.set(v, (localIndeg.get(v) ?? 1) - 1);
      if ((localIndeg.get(v) ?? 0) === 0) queue.push(v);
    }
  }

  // Group by rank, order within rank by parent to reduce crossings.
  const byRank = new Map<number, RoadmapNode[]>();
  for (const n of nodes) {
    const r = rank.get(n.id) ?? 0;
    const arr = byRank.get(r);
    if (arr) arr.push(n);
    else byRank.set(r, [n]);
  }

  const { width, height } = NODE_DIMENSIONS.standard;
  const positions = new Map<string, Point>();
  const ranks = [...byRank.keys()].sort((a, b) => a - b);

  if (direction === "radial") {
    const maxRank = Math.max(1, ranks[ranks.length - 1] ?? 1);
    for (const r of ranks) {
      const group = byRank.get(r)!;
      const radius = r * (Math.max(width, height) + GAP_MAIN * 1.6);
      group.forEach((n, i) => {
        if (r === 0) {
          positions.set(n.id, { x: 0, y: 0 });
          return;
        }
        const angle = (2 * Math.PI * i) / group.length + (r / maxRank) * 0.6;
        positions.set(n.id, {
          x: Math.round(Math.cos(angle) * radius),
          y: Math.round(Math.sin(angle) * radius),
        });
      });
    }
    return positions;
  }

  const horizontal = direction === "LR";
  for (const r of ranks) {
    const group = byRank
      .get(r)!
      .slice()
      .sort((a, b) => (a.parent_node_id ?? "").localeCompare(b.parent_node_id ?? ""));
    group.forEach((n, i) => {
      if (horizontal) {
        positions.set(n.id, {
          x: r * (width + GAP_MAIN * 1.6),
          y: i * (height + GAP_CROSS),
        });
      } else {
        positions.set(n.id, {
          x: i * (width + GAP_CROSS),
          y: r * (height + GAP_MAIN),
        });
      }
    });
  }
  return positions;
}
