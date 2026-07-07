import type { Tables, Enums } from "@/integrations/supabase/types";

export type RoadmapNode = Tables<"roadmap_nodes">;
export type RoadmapEdge = Tables<"roadmap_edges">;

export type NodeType = Enums<"roadmap_node_type">;
export type NodeStatus = Enums<"roadmap_node_status">;
export type EdgeType = Enums<"roadmap_edge_type">;

export type RoadmapView = "graph" | "outline" | "table";

export type Difficulty = "beginner" | "intermediate" | "advanced";
export type Priority = "low" | "medium" | "high" | "urgent";

/**
 * `difficulty`/`priority` are stored as small integers in the DB (nullable).
 * These maps keep a single source of truth for the numeric <-> label mapping.
 */
export const DIFFICULTY_TO_NUM: Record<Difficulty, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
};
export const NUM_TO_DIFFICULTY: Record<number, Difficulty> = {
  1: "beginner",
  2: "intermediate",
  3: "advanced",
};
export const PRIORITY_TO_NUM: Record<Priority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 4,
};
export const NUM_TO_PRIORITY: Record<number, Priority> = {
  1: "low",
  2: "medium",
  3: "high",
  4: "urgent",
};

export function difficultyLabel(n: number | null): Difficulty | null {
  return n == null ? null : (NUM_TO_DIFFICULTY[n] ?? null);
}
export function priorityLabel(n: number | null): Priority | null {
  return n == null ? null : (NUM_TO_PRIORITY[n] ?? null);
}

export const NODE_TYPES: NodeType[] = [
  "topic",
  "skill",
  "task",
  "milestone",
  "phase",
  "checkpoint",
  "resource",
  "group",
];

export const NODE_STATUSES: NodeStatus[] = [
  "not_started",
  "in_progress",
  "blocked",
  "complete",
  "skipped",
];

export const EDGE_TYPES: EdgeType[] = [
  "prerequisite",
  "next",
  "parent_child",
  "related",
  "optional",
  "alternative",
  "blocks",
  "supports",
];

/** Presentation metadata per status. Never color-only — each pairs with a label. */
export const STATUS_META: Record<NodeStatus, { label: string; token: string; dotToken: string }> = {
  not_started: {
    label: "Not started",
    token: "var(--text-tertiary)",
    dotToken: "var(--border-strong)",
  },
  in_progress: {
    label: "In progress",
    token: "var(--primary)",
    dotToken: "var(--primary)",
  },
  blocked: {
    label: "Blocked",
    token: "var(--warning)",
    dotToken: "var(--warning)",
  },
  complete: {
    label: "Complete",
    token: "var(--success)",
    dotToken: "var(--success)",
  },
  skipped: {
    label: "Skipped",
    token: "var(--text-tertiary)",
    dotToken: "var(--text-tertiary)",
  },
};

/** Safe accessor — tolerates null/unknown status values from stale data. */
export function statusMeta(status: NodeStatus | string | null | undefined) {
  return (status && STATUS_META[status as NodeStatus]) || STATUS_META.not_started;
}

export const NODE_TYPE_LABEL: Record<NodeType, string> = {
  topic: "Topic",
  skill: "Skill",
  task: "Task",
  milestone: "Milestone",
  phase: "Phase",
  checkpoint: "Checkpoint",
  resource: "Resource",
  group: "Group",
};

/**
 * Edge presentation. Accessibility rule (§5): never rely on color alone —
 * pair every edge with a distinct line style, and labels where useful.
 */
export const EDGE_META: Record<
  EdgeType,
  { label: string; dash: string; token: string; arrow: boolean }
> = {
  prerequisite: { label: "Prerequisite", dash: "0", token: "var(--text-secondary)", arrow: true },
  next: { label: "Next", dash: "0", token: "var(--primary)", arrow: true },
  parent_child: { label: "Parent", dash: "0", token: "var(--border-strong)", arrow: false },
  related: { label: "Related", dash: "6 5", token: "var(--text-tertiary)", arrow: false },
  optional: { label: "Optional", dash: "2 4", token: "var(--text-tertiary)", arrow: true },
  alternative: { label: "Alternative", dash: "2 4", token: "var(--info)", arrow: true },
  blocks: { label: "Blocks", dash: "0", token: "var(--warning)", arrow: true },
  supports: { label: "Supports", dash: "6 5", token: "var(--success)", arrow: true },
};

export type NodeSize = "compact" | "standard" | "detailed";
export const NODE_DIMENSIONS: Record<NodeSize, { width: number; height: number }> = {
  compact: { width: 180, height: 56 },
  standard: { width: 240, height: 96 },
  detailed: { width: 300, height: 140 },
};
export const DEFAULT_NODE_SIZE: NodeSize = "standard";

export type LayoutDirection = "LR" | "TB" | "radial";
