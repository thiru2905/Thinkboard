import type { RoadmapNode, RoadmapEdge, NodeStatus, EdgeType } from "./types";

/**
 * Pure roadmap logic — progress roll-up and dependency-cycle detection.
 * Kept side-effect free and dependency-free so it can be unit-tested in isolation
 * (see progress.test.ts) and reused on both client and server.
 */

/** A node's contribution to a parent's progress, honoring terminal statuses. */
export function effectiveProgress(node: Pick<RoadmapNode, "status" | "progress_percent">): number {
  if (node.status === "complete") return 100;
  if (node.status === "not_started") return Math.max(0, node.progress_percent ?? 0);
  return clampPercent(node.progress_percent ?? 0);
}

export function clampPercent(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function childrenByParent(nodes: RoadmapNode[]): Map<string | null, RoadmapNode[]> {
  const map = new Map<string | null, RoadmapNode[]>();
  for (const n of nodes) {
    const key = n.parent_node_id ?? null;
    const arr = map.get(key);
    if (arr) arr.push(n);
    else map.set(key, [n]);
  }
  return map;
}

/**
 * children-derived progress for every node that has children, computed bottom-up
 * so a parent reflects the whole subtree. Nodes without children are omitted
 * (their own progress_percent stands). "skipped" children are excluded from the
 * average entirely.
 */
export function rollupChildrenProgress(nodes: RoadmapNode[]): Map<string, number> {
  const byParent = childrenByParent(nodes);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const result = new Map<string, number>();
  const visiting = new Set<string>();

  const resolve = (id: string): number => {
    const node = byId.get(id);
    if (!node) return 0;
    const kids = (byParent.get(id) ?? []).filter((k) => k.status !== "skipped");
    if (kids.length === 0) return effectiveProgress(node);
    // Guard against a malformed parent cycle (shouldn't happen for a tree).
    if (visiting.has(id)) return effectiveProgress(node);
    visiting.add(id);
    let sum = 0;
    for (const k of kids) sum += resolve(k.id);
    visiting.delete(id);
    const avg = clampPercent(sum / kids.length);
    result.set(id, avg);
    return avg;
  };

  for (const n of nodes) {
    const kids = byParent.get(n.id);
    if (kids && kids.length > 0) resolve(n.id);
  }
  return result;
}

/** Derive a status from a computed percent for children-mode parents. */
export function statusFromPercent(percent: number, hasBlockedChild: boolean): NodeStatus {
  if (hasBlockedChild) return "blocked";
  if (percent >= 100) return "complete";
  if (percent > 0) return "in_progress";
  return "not_started";
}

/**
 * Detects directed cycles across edges of a given type (default: prerequisite).
 * Returns the node ids that participate in at least one cycle.
 */
export function detectCycles(
  edges: Pick<RoadmapEdge, "source_node_id" | "target_node_id" | "type">[],
  type: EdgeType = "prerequisite",
): string[] {
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (e.type !== type) continue;
    const arr = adj.get(e.source_node_id);
    if (arr) arr.push(e.target_node_id);
    else adj.set(e.source_node_id, [e.target_node_id]);
  }

  const WHITE = 0,
    GRAY = 1,
    BLACK = 2;
  const color = new Map<string, number>();
  const inCycle = new Set<string>();
  const stack: string[] = [];

  const dfs = (u: string) => {
    color.set(u, GRAY);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      const c = color.get(v) ?? WHITE;
      if (c === WHITE) dfs(v);
      else if (c === GRAY) {
        // back-edge -> everything from v to top of stack is in a cycle
        const idx = stack.lastIndexOf(v);
        if (idx >= 0) for (let i = idx; i < stack.length; i++) inCycle.add(stack[i]);
      }
    }
    stack.pop();
    color.set(u, BLACK);
  };

  for (const u of adj.keys()) if ((color.get(u) ?? WHITE) === WHITE) dfs(u);
  return [...inCycle];
}

/** True if adding source -> target (of `type`) would introduce a cycle. */
export function wouldCreateCycle(
  edges: Pick<RoadmapEdge, "source_node_id" | "target_node_id" | "type">[],
  source: string,
  target: string,
  type: EdgeType = "prerequisite",
): boolean {
  if (source === target) return true;
  // A cycle appears iff target can already reach source following `type` edges.
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (e.type !== type) continue;
    const arr = adj.get(e.source_node_id);
    if (arr) arr.push(e.target_node_id);
    else adj.set(e.source_node_id, [e.target_node_id]);
  }
  const seen = new Set<string>();
  const queue = [target];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === source) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const next of adj.get(cur) ?? []) queue.push(next);
  }
  return false;
}

/**
 * Kahn topological order over prerequisite edges. Returns node ids in dependency
 * order; nodes involved in cycles are appended at the end (stable, not dropped).
 */
export function topoOrder(
  nodeIds: string[],
  edges: Pick<RoadmapEdge, "source_node_id" | "target_node_id" | "type">[],
  type: EdgeType = "prerequisite",
): string[] {
  const indeg = new Map<string, number>(nodeIds.map((id) => [id, 0]));
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (e.type !== type) continue;
    if (!indeg.has(e.source_node_id) || !indeg.has(e.target_node_id)) continue;
    indeg.set(e.target_node_id, (indeg.get(e.target_node_id) ?? 0) + 1);
    const arr = adj.get(e.source_node_id);
    if (arr) arr.push(e.target_node_id);
    else adj.set(e.source_node_id, [e.target_node_id]);
  }
  const queue = nodeIds.filter((id) => (indeg.get(id) ?? 0) === 0);
  const order: string[] = [];
  const seen = new Set<string>();
  while (queue.length) {
    const u = queue.shift()!;
    if (seen.has(u)) continue;
    seen.add(u);
    order.push(u);
    for (const v of adj.get(u) ?? []) {
      indeg.set(v, (indeg.get(v) ?? 1) - 1);
      if ((indeg.get(v) ?? 0) === 0) queue.push(v);
    }
  }
  for (const id of nodeIds) if (!seen.has(id)) order.push(id);
  return order;
}
