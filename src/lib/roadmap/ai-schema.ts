import { z } from "zod";

/**
 * Shared (client + server) schemas + validation for AI roadmap output.
 * Every AI response is schema-validated before it can be previewed or applied
 * (spec §6). Anything that fails validation is rejected with a clear error.
 */

export const MAX_GENERATED_NODES = 80;
export const PROMPT_VERSION = "roadmap-v1";

const genNodeType = z.enum(["topic", "skill", "task", "milestone", "checkpoint"]);
const difficulty = z.enum(["beginner", "intermediate", "advanced"]);

export const generatedNodeSchema = z.object({
  temporaryId: z.string().min(1).max(64),
  title: z.string().min(1).max(200),
  type: genNodeType.default("topic"),
  summary: z.string().max(1000).default(""),
  difficulty: difficulty.nullish(),
  estimatedHours: z.number().min(0).max(10000).nullish(),
  prerequisiteTemporaryIds: z.array(z.string().min(1)).max(50).default([]),
  completionCriteria: z.array(z.string().max(500)).max(20).default([]),
  resourceSearchQueries: z.array(z.string().max(200)).max(20).default([]),
});
export type GeneratedNode = z.infer<typeof generatedNodeSchema>;

export const generatedPhaseSchema = z.object({
  title: z.string().min(1).max(200),
  summary: z.string().max(1000).default(""),
  nodes: z.array(generatedNodeSchema).max(MAX_GENERATED_NODES),
});

export const generatedPlanSchema = z.object({
  title: z.string().min(1).max(200),
  summary: z.string().max(2000).default(""),
  assumptions: z.array(z.string().max(500)).max(20).default([]),
  phases: z.array(generatedPhaseSchema).min(1).max(20),
});
export type GeneratedPlan = z.infer<typeof generatedPlanSchema>;

export const expandOutputSchema = z.object({
  children: z.array(generatedNodeSchema).min(1).max(30),
});
export type ExpandOutput = z.infer<typeof expandOutputSchema>;

export const explainOutputSchema = z.object({
  explanation: z.string(),
  whyItMatters: z.string().default(""),
  prerequisites: z.array(z.string()).default([]),
  examples: z.array(z.string()).default([]),
  commonMistakes: z.array(z.string()).default([]),
  completionCheck: z.string().default(""),
});
export type ExplainOutput = z.infer<typeof explainOutputSchema>;

export const gapOutputSchema = z.object({
  summary: z.string().default(""),
  missingPrerequisites: z.array(z.string()).default([]),
  duplicateTopics: z.array(z.string()).default([]),
  circularDependencies: z.array(z.string()).default([]),
  overlyBroadNodes: z.array(z.string()).default([]),
  unbalancedPhases: z.array(z.string()).default([]),
  unrealisticEstimates: z.array(z.string()).default([]),
});
export type GapOutput = z.infer<typeof gapOutputSchema>;

/** Detect a cycle in a stringId->deps graph (used for temporary-id prereqs). */
function hasCycle(edges: Map<string, string[]>): boolean {
  const WHITE = 0,
    GRAY = 1,
    BLACK = 2;
  const color = new Map<string, number>();
  const nodes = new Set<string>();
  for (const [k, vs] of edges) {
    nodes.add(k);
    for (const v of vs) nodes.add(v);
  }
  const dfs = (u: string): boolean => {
    color.set(u, GRAY);
    for (const v of edges.get(u) ?? []) {
      const c = color.get(v) ?? WHITE;
      if (c === GRAY) return true;
      if (c === WHITE && dfs(v)) return true;
    }
    color.set(u, BLACK);
    return false;
  };
  for (const n of nodes) if ((color.get(n) ?? WHITE) === WHITE && dfs(n)) return true;
  return false;
}

export type ValidatedPlan = {
  plan: GeneratedPlan;
  totalNodes: number;
};

/**
 * Post-parse semantic validation of a generated plan:
 * - enforces the max-node cap,
 * - drops prerequisite refs that don't resolve to a temporaryId in the plan,
 * - rejects the whole plan if prerequisites form a circular chain.
 */
export function validateGeneratedPlan(plan: GeneratedPlan): ValidatedPlan {
  const allNodes = plan.phases.flatMap((p) => p.nodes);
  if (allNodes.length === 0) throw new Error("The generated roadmap contained no nodes.");
  if (allNodes.length > MAX_GENERATED_NODES) {
    throw new Error(
      `The generated roadmap is too large (${allNodes.length} nodes, max ${MAX_GENERATED_NODES}).`,
    );
  }

  const ids = new Set(allNodes.map((n) => n.temporaryId));
  const graph = new Map<string, string[]>();
  for (const n of allNodes) {
    // node depends on its prerequisites; keep only resolvable refs
    n.prerequisiteTemporaryIds = n.prerequisiteTemporaryIds.filter(
      (r) => ids.has(r) && r !== n.temporaryId,
    );
    graph.set(n.temporaryId, n.prerequisiteTemporaryIds);
  }
  if (hasCycle(graph)) {
    throw new Error("The generated roadmap has circular prerequisites and was rejected.");
  }

  return { plan, totalNodes: allNodes.length };
}
