import { describe, it, expect } from "vitest";
import type { RoadmapNode, RoadmapEdge, NodeStatus, EdgeType } from "./types";
import {
  effectiveProgress,
  rollupChildrenProgress,
  detectCycles,
  wouldCreateCycle,
  topoOrder,
  clampPercent,
} from "./progress";

function node(id: string, over: Partial<RoadmapNode> = {}): RoadmapNode {
  return {
    id,
    document_id: "doc",
    workspace_id: "ws",
    parent_node_id: null,
    canvas_element_id: null,
    type: "topic",
    title: id,
    summary: null,
    body: {},
    status: "not_started" as NodeStatus,
    progress_percent: 0,
    difficulty: null,
    effort_value: null,
    effort_unit: null,
    priority: null,
    owner_id: null,
    start_at: null,
    due_at: null,
    position_x: 0,
    position_y: 0,
    width: 240,
    height: 96,
    collapsed: false,
    locked: false,
    style: {},
    ai_metadata: {},
    created_by: "u",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...over,
  };
}

function edge(source: string, target: string, type: EdgeType = "prerequisite"): RoadmapEdge {
  return {
    id: `${source}-${target}-${type}`,
    document_id: "doc",
    workspace_id: "ws",
    source_node_id: source,
    target_node_id: target,
    type,
    label: null,
    created_at: "2026-01-01T00:00:00Z",
  };
}

describe("clampPercent", () => {
  it("clamps and rounds", () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(150)).toBe(100);
    expect(clampPercent(33.6)).toBe(34);
    expect(clampPercent(NaN)).toBe(0);
  });
});

describe("effectiveProgress", () => {
  it("treats complete as 100 regardless of stored percent", () => {
    expect(effectiveProgress({ status: "complete", progress_percent: 0 })).toBe(100);
  });
  it("uses stored percent for in_progress", () => {
    expect(effectiveProgress({ status: "in_progress", progress_percent: 40 })).toBe(40);
  });
  it("floors not_started at its stored value", () => {
    expect(effectiveProgress({ status: "not_started", progress_percent: 0 })).toBe(0);
  });
});

describe("rollupChildrenProgress", () => {
  it("averages direct children and rolls up bottom-up", () => {
    const nodes = [
      node("root"),
      node("a", { parent_node_id: "root", status: "complete" }),
      node("b", { parent_node_id: "root", status: "in_progress", progress_percent: 50 }),
    ];
    const rolled = rollupChildrenProgress(nodes);
    // (100 + 50) / 2 = 75
    expect(rolled.get("root")).toBe(75);
  });

  it("excludes skipped children from the average", () => {
    const nodes = [
      node("root"),
      node("a", { parent_node_id: "root", status: "complete" }),
      node("b", { parent_node_id: "root", status: "skipped" }),
    ];
    expect(rollupChildrenProgress(nodes).get("root")).toBe(100);
  });

  it("rolls a grandparent up through the whole subtree", () => {
    const nodes = [
      node("gp"),
      node("p", { parent_node_id: "gp" }),
      node("c1", { parent_node_id: "p", status: "complete" }),
      node("c2", { parent_node_id: "p", status: "not_started" }),
    ];
    const rolled = rollupChildrenProgress(nodes);
    expect(rolled.get("p")).toBe(50);
    expect(rolled.get("gp")).toBe(50);
  });

  it("leaves leaf nodes out of the result", () => {
    const nodes = [node("solo", { progress_percent: 30, status: "in_progress" })];
    expect(rollupChildrenProgress(nodes).has("solo")).toBe(false);
  });
});

describe("detectCycles", () => {
  it("finds a direct cycle", () => {
    const edges = [edge("a", "b"), edge("b", "a")];
    expect(detectCycles(edges).sort()).toEqual(["a", "b"]);
  });
  it("returns nothing for a DAG", () => {
    const edges = [edge("a", "b"), edge("b", "c")];
    expect(detectCycles(edges)).toEqual([]);
  });
  it("ignores edges of other types", () => {
    const edges = [edge("a", "b", "related"), edge("b", "a", "related")];
    expect(detectCycles(edges)).toEqual([]);
  });
});

describe("wouldCreateCycle", () => {
  it("blocks a self-edge", () => {
    expect(wouldCreateCycle([], "a", "a")).toBe(true);
  });
  it("blocks an edge that closes a loop", () => {
    const edges = [edge("a", "b"), edge("b", "c")];
    // adding c -> a would create a -> b -> c -> a
    expect(wouldCreateCycle(edges, "c", "a")).toBe(true);
  });
  it("allows an edge that keeps the graph acyclic", () => {
    const edges = [edge("a", "b")];
    expect(wouldCreateCycle(edges, "a", "c")).toBe(false);
  });
});

describe("topoOrder", () => {
  it("orders prerequisites before dependents", () => {
    const ids = ["c", "b", "a"];
    const edges = [edge("a", "b"), edge("b", "c")];
    expect(topoOrder(ids, edges)).toEqual(["a", "b", "c"]);
  });
  it("keeps all nodes even with a cycle", () => {
    const ids = ["a", "b"];
    const edges = [edge("a", "b"), edge("b", "a")];
    expect(topoOrder(ids, edges).sort()).toEqual(["a", "b"]);
  });
});
