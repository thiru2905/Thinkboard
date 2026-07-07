import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Network,
  ListTree,
  Table2,
  Plus,
  Sparkles,
  ScanSearch,
  LayoutGrid,
  RefreshCw,
  Download,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import type { NodeStatus, RoadmapView, LayoutDirection } from "@/lib/roadmap/types";
import { NODE_STATUSES, STATUS_META } from "@/lib/roadmap/types";
import { rollupChildrenProgress } from "@/lib/roadmap/progress";
import { exportRoadmap, type RoadmapExportFormat } from "@/lib/roadmap/export";
import { useRoadmapData } from "./useRoadmapData";
import { GraphView } from "./GraphView";
import { OutlineView } from "./OutlineView";
import { TableView } from "./TableView";
import { NodeInspector } from "./NodeInspector";
import { GenerateDialog, ExplainDialog, GapDialog } from "./RoadmapAiDialogs";
import { expandNode, explainNode, gapAnalysis, generateRoadmap } from "@/lib/roadmap/ai";
import type { ExplainOutput, GapOutput } from "@/lib/roadmap/ai-schema";
import { registerCopilotDoc, type CopilotDocApi } from "@/lib/copilot-bridge";

export function RoadmapDocument({
  documentId,
  workspaceId,
  name,
}: {
  documentId: string;
  workspaceId: string;
  name: string;
}) {
  const rm = useRoadmapData({ documentId, workspaceId });
  const [view, setView] = useState<RoadmapView>("graph");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<NodeStatus | "all">("all");
  const [showGenerate, setShowGenerate] = useState(false);
  const [explain, setExplain] = useState<{ title: string; result: ExplainOutput } | null>(null);
  const [gap, setGap] = useState<GapOutput | null>(null);
  const [layoutMenu, setLayoutMenu] = useState(false);
  const [exportMenu, setExportMenu] = useState(false);

  const progressById = useMemo(() => {
    const rolled = rollupChildrenProgress(rm.nodes);
    const map = new Map<string, number>();
    for (const n of rm.nodes) map.set(n.id, rolled.get(n.id) ?? n.progress_percent);
    return map;
  }, [rm.nodes]);

  const selectedNode = rm.nodes.find((n) => n.id === selectedId) ?? null;

  // Let the Copilot chat generate & apply a roadmap for this document.
  const rmRef = useRef(rm);
  rmRef.current = rm;
  const nameRef = useRef(name);
  nameRef.current = name;
  useEffect(() => {
    const api: CopilotDocApi = {
      kind: "roadmap",
      summarize: () => {
        const r = rmRef.current;
        if (r.nodes.length === 0) return `The roadmap "${nameRef.current}" is currently empty.`;
        const lines = r.nodes
          .slice(0, 60)
          .map((n) => `- ${n.title} (${n.type}, ${n.status ?? "todo"})`);
        return `Roadmap "${nameRef.current}" has ${r.nodes.length} nodes:\n${lines.join("\n")}`;
      },
      apply: async (action) => {
        if (action.target !== "roadmap") throw new Error("That change doesn't apply to a roadmap.");
        const plan = await generateRoadmap({
          data: {
            goal: action.goal,
            level: "intermediate",
            hoursPerWeek: 5,
            workspaceId,
            documentId,
          },
        });
        await rmRef.current.applyPlan.mutateAsync(plan);
        return `Generated a roadmap for "${action.goal}".`;
      },
    };
    return registerCopilotDoc(api);
  }, [workspaceId, documentId]);

  const expandMut = useMutation({
    mutationFn: (vars: {
      nodeId: string;
      title: string;
      summary: string | null;
      depth: "quick" | "standard" | "deep";
    }) =>
      expandNode({
        data: {
          nodeTitle: vars.title,
          nodeSummary: vars.summary,
          depth: vars.depth,
          workspaceId,
          documentId,
        },
      }),
    onSuccess: (out, vars) =>
      rm.applyChildren.mutate({ parentId: vars.nodeId, children: out.children }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Expand failed"),
  });

  const explainMut = useMutation({
    mutationFn: (vars: { title: string; summary: string | null }) =>
      explainNode({
        data: { nodeTitle: vars.title, nodeSummary: vars.summary, workspaceId, documentId },
      }),
    onSuccess: (out, vars) => setExplain({ title: vars.title, result: out }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Explain failed"),
  });

  const gapMut = useMutation({
    mutationFn: () => {
      const byId = new Map(rm.nodes.map((n) => [n.id, n]));
      const prereqOf = new Map<string, string[]>();
      for (const e of rm.edges) {
        if (e.type !== "prerequisite") continue;
        const arr = prereqOf.get(e.target_node_id) ?? [];
        arr.push(byId.get(e.source_node_id)?.title ?? "");
        prereqOf.set(e.target_node_id, arr);
      }
      return gapAnalysis({
        data: {
          workspaceId,
          documentId,
          nodes: rm.nodes.map((n) => ({
            title: n.title,
            type: n.type,
            summary: n.summary,
            prerequisites: prereqOf.get(n.id) ?? [],
          })),
        },
      });
    },
    onSuccess: (out) => setGap(out),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gap analysis failed"),
  });

  if (rm.isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-[var(--text-tertiary)]">
        Loading roadmap…
      </div>
    );
  }
  if (rm.error) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-destructive">
        Couldn't load this roadmap.
      </div>
    );
  }

  const empty = rm.nodes.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
        <div className="flex items-center gap-0.5 rounded-lg border border-border p-0.5">
          {(
            [
              ["graph", "Graph", Network],
              ["outline", "Outline", ListTree],
              ["table", "Table", Table2],
            ] as const
          ).map(([v, label, Icon]) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                view === v
                  ? "bg-primary-soft text-primary"
                  : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search…"
          className="h-7 w-40 rounded-md border border-input bg-surface px-2.5 text-[12px] outline-none focus:border-ring"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as NodeStatus | "all")}
          className="h-7 rounded-md border border-input bg-surface px-2 text-[12px]"
        >
          <option value="all">All statuses</option>
          {NODE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_META[s].label}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => rm.createNode.mutate({ title: "New node", type: "topic" })}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium hover:bg-[var(--surface-hover)]"
          >
            <Plus className="h-3.5 w-3.5" /> Node
          </button>

          {/* Layout menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setLayoutMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium hover:bg-[var(--surface-hover)]"
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Layout{" "}
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
            {layoutMenu && (
              <div
                className="absolute right-0 top-full z-30 mt-1 w-44 rounded-lg border border-border bg-popover p-1 shadow-lg"
                onMouseLeave={() => setLayoutMenu(false)}
              >
                {(
                  [
                    ["LR", "Left → right"],
                    ["TB", "Top → bottom"],
                    ["radial", "Mind map / radial"],
                  ] as [LayoutDirection, string][]
                ).map(([dir, label]) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => {
                      rm.autoLayout(dir);
                      setLayoutMenu(false);
                    }}
                    className="block w-full rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    rm.recalcProgress.mutate();
                    setLayoutMenu(false);
                  }}
                  className="flex w-full items-center gap-1.5 rounded border-t border-border px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Recalc progress
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => gapMut.mutate()}
            disabled={empty || gapMut.isPending}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium hover:bg-[var(--surface-hover)] disabled:opacity-50"
          >
            <ScanSearch className="h-3.5 w-3.5" /> Gaps
          </button>

          {/* Export */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium hover:bg-[var(--surface-hover)]"
            >
              <Download className="h-3.5 w-3.5" /> Export
            </button>
            {exportMenu && (
              <div
                className="absolute right-0 top-full z-30 mt-1 w-40 rounded-lg border border-border bg-popover p-1 shadow-lg"
                onMouseLeave={() => setExportMenu(false)}
              >
                {(
                  [
                    ["markdown", "Markdown outline"],
                    ["csv", "CSV"],
                    ["json", "JSON"],
                  ] as [RoadmapExportFormat, string][]
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      exportRoadmap(fmt, { nodes: rm.nodes, edges: rm.edges, name });
                      setExportMenu(false);
                    }}
                    className="block w-full rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowGenerate(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-[12px] font-medium text-primary-foreground hover:bg-primary-hover"
          >
            <Sparkles className="h-3.5 w-3.5" /> Generate
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 flex-1">
          {empty ? (
            <EmptyState
              onGenerate={() => setShowGenerate(true)}
              onAdd={() => rm.createNode.mutate({ title: "New node", type: "topic" })}
            />
          ) : view === "graph" ? (
            <GraphView
              nodes={rm.nodes}
              edges={rm.edges}
              selectedId={selectedId}
              progressById={progressById}
              onSelect={setSelectedId}
              onMoveNodes={(u) => rm.persistPositions(u)}
              onConnect={(source, target) =>
                rm.createEdge.mutate({ source, target, type: "prerequisite" })
              }
            />
          ) : view === "outline" ? (
            <OutlineView
              nodes={rm.nodes}
              selectedId={selectedId}
              search={search}
              statusFilter={statusFilter}
              progressById={progressById}
              onSelect={setSelectedId}
              onUpdate={(id, patch) => rm.updateNode.mutate({ id, patch })}
              onAddChild={(parentId) =>
                rm.createNode.mutate({ title: "New node", type: "topic", parent_node_id: parentId })
              }
              onDelete={(id) => rm.deleteNode.mutate({ id })}
            />
          ) : (
            <TableView
              nodes={rm.nodes}
              search={search}
              statusFilter={statusFilter}
              progressById={progressById}
              onSelect={setSelectedId}
              onUpdate={(id, patch) => rm.updateNode.mutate({ id, patch })}
              onBulkStatus={(ids, status) => rm.bulkUpdate.mutate({ ids, patch: { status } })}
              onDelete={(id) => rm.deleteNode.mutate({ id })}
            />
          )}
        </div>

        {selectedNode && (
          <NodeInspector
            node={selectedNode}
            onClose={() => setSelectedId(null)}
            onUpdate={(patch) => rm.updateNode.mutate({ id: selectedNode.id, patch })}
            onDelete={() => {
              rm.deleteNode.mutate({ id: selectedNode.id });
              setSelectedId(null);
            }}
            onExpand={(depth) =>
              expandMut.mutate({
                nodeId: selectedNode.id,
                title: selectedNode.title,
                summary: selectedNode.summary,
                depth,
              })
            }
            onExplain={() =>
              explainMut.mutate({ title: selectedNode.title, summary: selectedNode.summary })
            }
            expandPending={expandMut.isPending || rm.applyChildren.isPending}
            explainPending={explainMut.isPending}
          />
        )}
      </div>

      {showGenerate && (
        <GenerateDialog
          workspaceId={workspaceId}
          documentId={documentId}
          onClose={() => setShowGenerate(false)}
          applying={rm.applyPlan.isPending}
          onApply={(plan) =>
            rm.applyPlan.mutate(plan, {
              onSuccess: () => setShowGenerate(false),
            })
          }
        />
      )}
      {explain && (
        <ExplainDialog
          title={explain.title}
          result={explain.result}
          onClose={() => setExplain(null)}
        />
      )}
      {gap && <GapDialog result={gap} onClose={() => setGap(null)} />}
    </div>
  );
}

function EmptyState({ onGenerate, onAdd }: { onGenerate: () => void; onAdd: () => void }) {
  return (
    <div className="flex h-full items-center justify-center bg-[var(--surface-subtle)] px-6">
      <div className="max-w-md rounded-xl border border-border bg-surface p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Network className="h-5 w-5" />
        </div>
        <h2 className="text-lg font-semibold">Start your roadmap</h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Generate a structured, dependency-aware roadmap with AI, or add nodes yourself and connect
          them.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={onGenerate}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
          >
            <Sparkles className="h-4 w-4" /> Generate with AI
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-[var(--surface-hover)]"
          >
            <Plus className="h-4 w-4" /> Add node
          </button>
        </div>
      </div>
    </div>
  );
}
