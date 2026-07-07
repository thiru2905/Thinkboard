import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/tanstack-react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type {
  RoadmapNode,
  RoadmapEdge,
  NodeType,
  EdgeType,
  LayoutDirection,
} from "@/lib/roadmap/types";
import { DIFFICULTY_TO_NUM, NODE_DIMENSIONS } from "@/lib/roadmap/types";
import { wouldCreateCycle, rollupChildrenProgress, clampPercent } from "@/lib/roadmap/progress";
import { computeLayout } from "@/lib/roadmap/layout";
import type { GeneratedPlan, GeneratedNode } from "@/lib/roadmap/ai-schema";

type RoadmapData = { nodes: RoadmapNode[]; edges: RoadmapEdge[] };

const NODE_COLS =
  "id, document_id, workspace_id, parent_node_id, canvas_element_id, type, title, summary, body, status, progress_percent, difficulty, effort_value, effort_unit, priority, owner_id, start_at, due_at, position_x, position_y, width, height, collapsed, locked, style, ai_metadata, created_by, created_at, updated_at";

export function useRoadmapData({
  documentId,
  workspaceId,
}: {
  documentId: string;
  workspaceId: string;
}) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const key = useMemo(() => ["roadmap", documentId] as const, [documentId]);

  const query = useQuery({
    queryKey: key,
    queryFn: async (): Promise<RoadmapData> => {
      const [nodesRes, edgesRes] = await Promise.all([
        supabase.from("roadmap_nodes").select(NODE_COLS).eq("document_id", documentId),
        supabase
          .from("roadmap_edges")
          .select(
            "id, document_id, workspace_id, source_node_id, target_node_id, type, label, created_at",
          )
          .eq("document_id", documentId),
      ]);
      if (nodesRes.error) throw nodesRes.error;
      if (edgesRes.error) throw edgesRes.error;
      return {
        nodes: (nodesRes.data ?? []) as RoadmapNode[],
        edges: (edgesRes.data ?? []) as RoadmapEdge[],
      };
    },
  });

  const nodes = query.data?.nodes ?? [];
  const edges = query.data?.edges ?? [];

  const invalidate = useCallback(() => qc.invalidateQueries({ queryKey: key }), [qc, key]);

  /* ------------------------------ Node writes ----------------------------- */

  const createNode = useMutation({
    mutationFn: async (input: {
      title: string;
      type?: NodeType;
      parent_node_id?: string | null;
      position_x?: number;
      position_y?: number;
      summary?: string | null;
    }) => {
      if (!userId) throw new Error("Not signed in.");
      const { data, error } = await supabase
        .from("roadmap_nodes")
        .insert({
          document_id: documentId,
          workspace_id: workspaceId,
          created_by: userId,
          title: input.title,
          type: input.type ?? "topic",
          parent_node_id: input.parent_node_id ?? null,
          summary: input.summary ?? null,
          position_x: input.position_x ?? 40,
          position_y: input.position_y ?? 40,
          width: NODE_DIMENSIONS.standard.width,
          height: NODE_DIMENSIONS.standard.height,
        })
        .select(NODE_COLS)
        .single();
      if (error) throw error;
      return data as RoadmapNode;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't create node"),
  });

  /** The single node-update path used by every view (§3). */
  const updateNode = useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<
        Pick<
          RoadmapNode,
          | "title"
          | "summary"
          | "type"
          | "status"
          | "progress_percent"
          | "difficulty"
          | "priority"
          | "effort_value"
          | "effort_unit"
          | "owner_id"
          | "start_at"
          | "due_at"
          | "parent_node_id"
          | "collapsed"
          | "locked"
          | "position_x"
          | "position_y"
          | "width"
          | "height"
        >
      >;
    }) => {
      const { error } = await supabase.from("roadmap_nodes").update(patch).eq("id", id);
      if (error) throw error;
    },
    // Optimistic — every view updates immediately, then reconciles.
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<RoadmapData>(key);
      qc.setQueryData<RoadmapData>(key, (d) =>
        d ? { ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) } : d,
      );
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error(e instanceof Error ? e.message : "Update failed");
    },
    onSettled: invalidate,
  });

  const deleteNode = useMutation({
    mutationFn: async ({ id }: { id: string; scope?: "everywhere" | "view" }) => {
      const node = nodes.find((n) => n.id === id);
      // Remove connected edges first (avoids orphaned edges, §8).
      await supabase
        .from("roadmap_edges")
        .delete()
        .or(`source_node_id.eq.${id},target_node_id.eq.${id}`);
      // Promote children to the deleted node's parent rather than cascading.
      await supabase
        .from("roadmap_nodes")
        .update({ parent_node_id: node?.parent_node_id ?? null })
        .eq("parent_node_id", id);
      const { error } = await supabase.from("roadmap_nodes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Delete failed"),
  });

  const bulkUpdate = useMutation({
    mutationFn: async ({
      ids,
      patch,
    }: {
      ids: string[];
      patch: Partial<Pick<RoadmapNode, "status" | "priority" | "owner_id" | "type">>;
    }) => {
      if (ids.length === 0) return;
      const { error } = await supabase.from("roadmap_nodes").update(patch).in("id", ids);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Bulk update failed"),
  });

  /* ------------------------------ Edge writes ----------------------------- */

  const createEdge = useMutation({
    mutationFn: async (input: {
      source: string;
      target: string;
      type?: EdgeType;
      label?: string;
    }) => {
      const type = input.type ?? "prerequisite";
      if (input.source === input.target) throw new Error("An edge can't connect a node to itself.");
      if (
        type === "prerequisite" &&
        wouldCreateCycle(edges, input.source, input.target, "prerequisite")
      ) {
        throw new Error("That prerequisite would create a circular dependency.");
      }
      const exists = edges.some(
        (e) =>
          e.source_node_id === input.source && e.target_node_id === input.target && e.type === type,
      );
      if (exists) throw new Error("That connection already exists.");
      const { error } = await supabase.from("roadmap_edges").insert({
        document_id: documentId,
        workspace_id: workspaceId,
        source_node_id: input.source,
        target_node_id: input.target,
        type,
        label: input.label ?? null,
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't connect nodes"),
  });

  const deleteEdge = useMutation({
    mutationFn: async (edgeId: string) => {
      const { error } = await supabase.from("roadmap_edges").delete().eq("id", edgeId);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't remove connection"),
  });

  /* --------------------------- Positions / layout -------------------------- */

  /** Write positions directly (used by drag + auto-layout). Skips locked nodes. */
  const persistPositions = useCallback(
    async (updates: { id: string; x: number; y: number }[]) => {
      const locked = new Set(nodes.filter((n) => n.locked).map((n) => n.id));
      const writes = updates.filter((u) => !locked.has(u.id));
      qc.setQueryData<RoadmapData>(key, (d) =>
        d
          ? {
              ...d,
              nodes: d.nodes.map((n) => {
                const u = writes.find((w) => w.id === n.id);
                return u ? { ...n, position_x: u.x, position_y: u.y } : n;
              }),
            }
          : d,
      );
      await Promise.all(
        writes.map((u) =>
          supabase
            .from("roadmap_nodes")
            .update({ position_x: u.x, position_y: u.y })
            .eq("id", u.id),
        ),
      );
    },
    [nodes, qc, key],
  );

  const autoLayout = useCallback(
    async (direction: LayoutDirection) => {
      const positions = computeLayout(nodes, edges, direction);
      const updates: { id: string; x: number; y: number }[] = [];
      positions.forEach((p, id) => updates.push({ id, x: p.x, y: p.y }));
      await persistPositions(updates);
      toast.success(`Auto-layout applied (${direction}).`);
    },
    [nodes, edges, persistPositions],
  );

  /** children-derived progress recompute for all parent nodes (§2, unit-tested logic). */
  const recalcProgress = useMutation({
    mutationFn: async () => {
      const rolled = rollupChildrenProgress(nodes);
      const updates = [...rolled.entries()].filter(([id, pct]) => {
        const n = nodes.find((x) => x.id === id);
        return n && clampPercent(n.progress_percent) !== pct;
      });
      await Promise.all(
        updates.map(([id, pct]) =>
          supabase.from("roadmap_nodes").update({ progress_percent: pct }).eq("id", id),
        ),
      );
      return updates.length;
    },
    onSuccess: (n) => {
      invalidate();
      toast.success(
        n > 0 ? `Recalculated progress for ${n} parent node(s).` : "Progress already up to date.",
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Recalc failed"),
  });

  /* --------------------- AI plan apply (one undoable unit) ------------------ */

  const applyPlan = useMutation({
    mutationFn: async (plan: GeneratedPlan) => {
      if (!userId) throw new Error("Not signed in.");
      const nodeRows: Record<string, unknown>[] = [];
      const tempToId = new Map<string, string>();
      const childDeps: { childTemp: string; prereqTemps: string[] }[] = [];

      // All rows must share the same keys — PostgREST bulk insert requires a
      // uniform column set, and `body`/`ai_metadata` are NOT NULL.
      const aiMeta = { generatedBy: "deepseek", promptVersion: "roadmap-v1" } as unknown as Json;
      const makeRow = (fields: {
        id: string;
        title: string;
        summary: string | null;
        type: NodeType;
        parent_node_id: string | null;
        difficulty: number | null;
        effort_value: number | null;
        effort_unit: string | null;
        position_x: number;
        position_y: number;
        body: Json;
      }): Record<string, unknown> => ({
        id: fields.id,
        document_id: documentId,
        workspace_id: workspaceId,
        created_by: userId,
        title: fields.title,
        summary: fields.summary,
        type: fields.type,
        parent_node_id: fields.parent_node_id,
        difficulty: fields.difficulty,
        effort_value: fields.effort_value,
        effort_unit: fields.effort_unit,
        position_x: fields.position_x,
        position_y: fields.position_y,
        width: NODE_DIMENSIONS.standard.width,
        height: NODE_DIMENSIONS.standard.height,
        body: fields.body,
        ai_metadata: aiMeta,
      });

      let phaseIndex = 0;
      for (const phase of plan.phases) {
        const phaseId = crypto.randomUUID();
        nodeRows.push(
          makeRow({
            id: phaseId,
            title: phase.title,
            summary: phase.summary || null,
            type: "phase",
            parent_node_id: null,
            difficulty: null,
            effort_value: null,
            effort_unit: null,
            position_x: 40,
            position_y: 40 + phaseIndex * 160,
            body: {} as Json,
          }),
        );
        for (const n of phase.nodes) {
          const id = crypto.randomUUID();
          tempToId.set(n.temporaryId, id);
          childDeps.push({ childTemp: n.temporaryId, prereqTemps: n.prerequisiteTemporaryIds });
          nodeRows.push(
            makeRow({
              id,
              title: n.title,
              summary: n.summary || null,
              type: n.type as NodeType,
              parent_node_id: phaseId,
              difficulty: n.difficulty ? DIFFICULTY_TO_NUM[n.difficulty] : null,
              effort_value: n.estimatedHours ?? null,
              effort_unit: n.estimatedHours != null ? "hours" : null,
              position_x: 40,
              position_y: 40,
              body: {
                completionCriteria: n.completionCriteria,
                resourceQueries: n.resourceSearchQueries,
              } as unknown as Json,
            }),
          );
        }
        phaseIndex++;
      }

      const { data: inserted, error } = await supabase
        .from("roadmap_nodes")
        .insert(nodeRows as never)
        .select("id");
      if (error) throw error;
      const insertedNodeIds = (inserted ?? []).map((r) => (r as { id: string }).id);

      // Prerequisite edges between resolved temp ids.
      const edgeRows = childDeps.flatMap(({ childTemp, prereqTemps }) => {
        const target = tempToId.get(childTemp);
        return prereqTemps
          .map((p) => tempToId.get(p))
          .filter((src): src is string => !!src && !!target)
          .map((src) => ({
            document_id: documentId,
            workspace_id: workspaceId,
            source_node_id: src,
            target_node_id: target!,
            type: "prerequisite" as EdgeType,
          }));
      });
      let insertedEdgeIds: string[] = [];
      if (edgeRows.length > 0) {
        const { data: eIns, error: eErr } = await supabase
          .from("roadmap_edges")
          .insert(edgeRows as never)
          .select("id");
        if (eErr) throw eErr;
        insertedEdgeIds = (eIns ?? []).map((r) => (r as { id: string }).id);
      }

      // Lay the new graph out immediately.
      const fresh = await supabase
        .from("roadmap_nodes")
        .select(NODE_COLS)
        .eq("document_id", documentId);
      const freshEdges = await supabase
        .from("roadmap_edges")
        .select(
          "id, document_id, workspace_id, source_node_id, target_node_id, type, label, created_at",
        )
        .eq("document_id", documentId);
      if (fresh.data) {
        const positions = computeLayout(
          fresh.data as RoadmapNode[],
          (freshEdges.data ?? []) as RoadmapEdge[],
          "LR",
        );
        await Promise.all(
          [...positions.entries()].map(([id, p]) =>
            supabase
              .from("roadmap_nodes")
              .update({ position_x: p.x, position_y: p.y })
              .eq("id", id),
          ),
        );
      }

      return { insertedNodeIds, insertedEdgeIds };
    },
    onSuccess: ({ insertedNodeIds, insertedEdgeIds }) => {
      invalidate();
      toast.success(`Added ${insertedNodeIds.length} nodes.`, {
        action: {
          label: "Undo",
          onClick: async () => {
            if (insertedEdgeIds.length)
              await supabase.from("roadmap_edges").delete().in("id", insertedEdgeIds);
            if (insertedNodeIds.length)
              await supabase.from("roadmap_nodes").delete().in("id", insertedNodeIds);
            invalidate();
            toast.success("Reverted the generated roadmap.");
          },
        },
      });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't apply roadmap"),
  });

  /** AI "expand node": insert generated children under a parent as one undoable unit. */
  const applyChildren = useMutation({
    mutationFn: async ({ parentId, children }: { parentId: string; children: GeneratedNode[] }) => {
      if (!userId) throw new Error("Not signed in.");
      const parent = nodes.find((n) => n.id === parentId);
      const baseX =
        (parent?.position_x ?? 40) + (parent?.width ?? NODE_DIMENSIONS.standard.width) + 100;
      const baseY = parent?.position_y ?? 40;
      const rows = children.map((c, i) => ({
        document_id: documentId,
        workspace_id: workspaceId,
        created_by: userId,
        title: c.title,
        summary: c.summary || null,
        type: c.type as NodeType,
        parent_node_id: parentId,
        difficulty: c.difficulty ? DIFFICULTY_TO_NUM[c.difficulty] : null,
        effort_value: c.estimatedHours ?? null,
        effort_unit: c.estimatedHours != null ? "hours" : null,
        position_x: baseX,
        position_y: baseY + i * (NODE_DIMENSIONS.standard.height + 24),
        width: NODE_DIMENSIONS.standard.width,
        height: NODE_DIMENSIONS.standard.height,
        ai_metadata: { generatedBy: "deepseek", promptVersion: "roadmap-v1" } as unknown as Json,
      }));
      const { data, error } = await supabase
        .from("roadmap_nodes")
        .insert(rows as never)
        .select("id");
      if (error) throw error;
      return (data ?? []).map((r) => (r as { id: string }).id);
    },
    onSuccess: (ids) => {
      invalidate();
      toast.success(`Added ${ids.length} children.`, {
        action: {
          label: "Undo",
          onClick: async () => {
            await supabase.from("roadmap_nodes").delete().in("id", ids);
            invalidate();
          },
        },
      });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add children"),
  });

  return {
    nodes,
    edges,
    isLoading: query.isLoading,
    error: query.error as Error | null,
    createNode,
    updateNode,
    deleteNode,
    bulkUpdate,
    createEdge,
    deleteEdge,
    persistPositions,
    autoLayout,
    recalcProgress,
    applyPlan,
    applyChildren,
  };
}
