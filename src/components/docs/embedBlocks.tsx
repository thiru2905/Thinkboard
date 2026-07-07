import { createContext, useContext, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BlockNoteSchema, defaultBlockSpecs } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import { Boxes, Network, GitBranch, X, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { statusMeta } from "@/lib/roadmap/types";
import type { RoadmapNode } from "@/lib/roadmap/types";

/** Scope for embed pickers — provided by PageDocument. */
export const DocEmbedContext = createContext<{ projectId: string; workspaceId: string }>({
  projectId: "",
  workspaceId: "",
});

type CanvasElementLite = { id: string; type?: string; name?: string; frameId?: string | null };

/* ------------------------------ Embed pickers ----------------------------- */

function DocList({
  kinds,
  onPick,
}: {
  kinds: ("canvas" | "roadmap" | "hybrid")[];
  onPick: (doc: { id: string; name: string }) => void;
}) {
  const { projectId } = useContext(DocEmbedContext);
  const q = useQuery({
    queryKey: ["embed-docs", projectId, kinds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("id, name, type")
        .eq("project_id", projectId)
        .in("type", kinds)
        .eq("archived", false);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (q.isLoading) return <p className="p-3 text-[12px] text-[var(--text-tertiary)]">Loading…</p>;
  if (!q.data?.length)
    return (
      <p className="p-3 text-[12px] text-[var(--text-tertiary)]">
        No matching documents in this project.
      </p>
    );
  return (
    <div className="max-h-64 overflow-auto">
      {q.data.map((d) => (
        <button
          key={d.id}
          type="button"
          onClick={() => onPick({ id: d.id, name: d.name })}
          className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-[13px] hover:bg-[var(--surface-hover)]"
        >
          <span className="truncate">{d.name}</span>
          <ChevronRight className="ml-auto h-3.5 w-3.5 text-[var(--text-tertiary)]" />
        </button>
      ))}
    </div>
  );
}

function PickerShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-11 items-center gap-2 border-b border-border px-3">
          <span className="text-[13px] font-medium">{title}</span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-1.5">{children}</div>
      </div>
    </div>
  );
}

function CanvasFramePicker({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (v: { documentId: string; frameId: string; label: string }) => void;
}) {
  const [doc, setDoc] = useState<{ id: string; name: string } | null>(null);
  const framesQ = useQuery({
    queryKey: ["embed-frames", doc?.id],
    enabled: !!doc,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("canvas_scenes")
        .select("scene_json")
        .eq("document_id", doc!.id)
        .maybeSingle();
      if (error) throw error;
      const els = (data?.scene_json ?? []) as CanvasElementLite[];
      return els.filter((e) => e.type === "frame");
    },
  });
  return (
    <PickerShell title={doc ? `Frame in "${doc.name}"` : "Pick a canvas"} onClose={onClose}>
      {!doc ? (
        <DocList kinds={["canvas", "hybrid"]} onPick={setDoc} />
      ) : (
        <div className="max-h-64 overflow-auto">
          <button
            type="button"
            onClick={() => onPick({ documentId: doc.id, frameId: "", label: doc.name })}
            className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-[13px] hover:bg-[var(--surface-hover)]"
          >
            Entire canvas
          </button>
          {framesQ.data?.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() =>
                onPick({ documentId: doc.id, frameId: f.id, label: f.name || "Frame" })
              }
              className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-[13px] hover:bg-[var(--surface-hover)]"
            >
              {f.name || "Untitled frame"}
            </button>
          ))}
          {framesQ.data && framesQ.data.length === 0 && (
            <p className="px-2.5 py-2 text-[12px] text-[var(--text-tertiary)]">
              No frames — embed the entire canvas above.
            </p>
          )}
        </div>
      )}
    </PickerShell>
  );
}

function NodePicker({
  branch,
  onClose,
  onPick,
}: {
  branch: boolean;
  onClose: () => void;
  onPick: (v: { roadmapId: string; nodeId: string; label: string; depth: number }) => void;
}) {
  const [doc, setDoc] = useState<{ id: string; name: string } | null>(null);
  const [depth, setDepth] = useState(2);
  const nodesQ = useQuery({
    queryKey: ["embed-nodes", doc?.id],
    enabled: !!doc,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("roadmap_nodes")
        .select("id, title, type")
        .eq("document_id", doc!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  return (
    <PickerShell
      title={doc ? `${branch ? "Branch root" : "Node"} in "${doc.name}"` : "Pick a roadmap"}
      onClose={onClose}
    >
      {!doc ? (
        <DocList kinds={["roadmap", "hybrid"]} onPick={setDoc} />
      ) : (
        <div>
          {branch && (
            <label className="flex items-center gap-2 px-2.5 py-2 text-[12px] text-[var(--text-secondary)]">
              Depth
              <input
                type="number"
                min={1}
                max={5}
                value={depth}
                onChange={(e) => setDepth(Number(e.target.value))}
                className="w-16 rounded border border-input bg-surface px-2 py-1"
              />
            </label>
          )}
          <div className="max-h-56 overflow-auto">
            {nodesQ.data?.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onPick({ roadmapId: doc.id, nodeId: n.id, label: n.title, depth })}
                className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-[13px] hover:bg-[var(--surface-hover)]"
              >
                <span className="truncate">{n.title}</span>
                <span className="ml-auto text-[10px] uppercase text-[var(--text-tertiary)]">
                  {n.type}
                </span>
              </button>
            ))}
            {nodesQ.data && nodesQ.data.length === 0 && (
              <p className="px-2.5 py-2 text-[12px] text-[var(--text-tertiary)]">
                This roadmap has no nodes yet.
              </p>
            )}
          </div>
        </div>
      )}
    </PickerShell>
  );
}

/* -------------------------------- Renderers ------------------------------- */

function EmbedShell({
  icon,
  kicker,
  children,
}: {
  icon: React.ReactNode;
  kicker: string;
  children: React.ReactNode;
}) {
  return (
    <div className="my-1 rounded-lg border border-border bg-[var(--surface-subtle)] p-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
        {icon}
        {kicker}
      </div>
      {children}
    </div>
  );
}

function ChooseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-md border border-dashed border-border-strong px-3 py-2 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
    >
      {label}
    </button>
  );
}

function CanvasFrameRender({
  documentId,
  frameId,
  setProps,
}: {
  documentId: string;
  frameId: string;
  setProps: (p: Record<string, string>) => void;
}) {
  const [picking, setPicking] = useState(false);
  const q = useQuery({
    queryKey: ["embed-canvas-live", documentId, frameId],
    enabled: !!documentId,
    queryFn: async () => {
      const [scene, doc] = await Promise.all([
        supabase
          .from("canvas_scenes")
          .select("scene_json")
          .eq("document_id", documentId)
          .maybeSingle(),
        supabase.from("documents").select("name").eq("id", documentId).maybeSingle(),
      ]);
      const els = (scene.data?.scene_json ?? []) as CanvasElementLite[];
      const count = frameId ? els.filter((e) => e.frameId === frameId).length : els.length;
      const frame = frameId ? els.find((e) => e.id === frameId) : null;
      return { docName: doc.data?.name ?? "Canvas", frameName: frame?.name ?? null, count };
    },
  });
  return (
    <EmbedShell icon={<Boxes className="h-3 w-3" />} kicker="Canvas embed">
      {!documentId ? (
        <ChooseButton label="Choose a canvas frame…" onClick={() => setPicking(true)} />
      ) : (
        <div className="text-[13px]">
          <span className="font-medium">{q.data?.frameName ?? q.data?.docName ?? "Loading…"}</span>
          <span className="ml-2 text-[11px] text-[var(--text-tertiary)]">
            {q.data ? `${q.data.count} element${q.data.count === 1 ? "" : "s"} · live` : ""}
          </span>
        </div>
      )}
      {picking && (
        <CanvasFramePicker
          onClose={() => setPicking(false)}
          onPick={(v) => {
            setProps({ documentId: v.documentId, frameId: v.frameId, label: v.label });
            setPicking(false);
          }}
        />
      )}
    </EmbedShell>
  );
}

function RoadmapNodeRender({
  nodeId,
  setProps,
}: {
  roadmapId: string;
  nodeId: string;
  setProps: (p: Record<string, string>) => void;
}) {
  const [picking, setPicking] = useState(false);
  const q = useQuery({
    queryKey: ["embed-node-live", nodeId],
    enabled: !!nodeId,
    queryFn: async () => {
      const { data } = await supabase
        .from("roadmap_nodes")
        .select("title, status, progress_percent, summary")
        .eq("id", nodeId)
        .maybeSingle();
      return data;
    },
  });
  return (
    <EmbedShell icon={<Network className="h-3 w-3" />} kicker="Roadmap node">
      {!nodeId ? (
        <ChooseButton label="Choose a roadmap node…" onClick={() => setPicking(true)} />
      ) : q.data ? (
        <div className="text-[13px]">
          <div className="flex items-center gap-2">
            <span className="font-medium">{q.data.title}</span>
            <span className="text-[11px]" style={{ color: statusMeta(q.data.status).token }}>
              {statusMeta(q.data.status).label}
            </span>
            <span className="ml-auto text-[11px] tabular-nums text-[var(--text-tertiary)]">
              {q.data.progress_percent}%
            </span>
          </div>
          {q.data.summary && (
            <p className="mt-0.5 text-[12px] text-[var(--text-tertiary)]">{q.data.summary}</p>
          )}
        </div>
      ) : (
        <p className="text-[12px] text-[var(--text-tertiary)]">
          Node not found (it may have been deleted).
        </p>
      )}
      {picking && (
        <NodePicker
          branch={false}
          onClose={() => setPicking(false)}
          onPick={(v) => {
            setProps({ roadmapId: v.roadmapId, nodeId: v.nodeId, label: v.label });
            setPicking(false);
          }}
        />
      )}
    </EmbedShell>
  );
}

function buildSubtree(nodes: RoadmapNode[], rootId: string, depth: number) {
  const byParent = new Map<string | null, RoadmapNode[]>();
  for (const n of nodes) {
    const arr = byParent.get(n.parent_node_id) ?? [];
    arr.push(n);
    byParent.set(n.parent_node_id, arr);
  }
  const out: { node: RoadmapNode; level: number }[] = [];
  const walk = (id: string, level: number) => {
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    out.push({ node, level });
    if (level >= depth) return;
    for (const c of byParent.get(id) ?? []) walk(c.id, level + 1);
  };
  walk(rootId, 0);
  return out;
}

function RoadmapBranchRender({
  roadmapId,
  rootNodeId,
  depth,
  setProps,
}: {
  roadmapId: string;
  rootNodeId: string;
  depth: number;
  setProps: (p: Record<string, string | number>) => void;
}) {
  const [picking, setPicking] = useState(false);
  const q = useQuery({
    queryKey: ["embed-branch-live", roadmapId, rootNodeId, depth],
    enabled: !!roadmapId && !!rootNodeId,
    queryFn: async () => {
      const { data } = await supabase
        .from("roadmap_nodes")
        .select("id, title, status, progress_percent, parent_node_id, type, position_y")
        .eq("document_id", roadmapId);
      const nodes = (data ?? []) as RoadmapNode[];
      return buildSubtree(nodes, rootNodeId, depth);
    },
  });
  return (
    <EmbedShell icon={<GitBranch className="h-3 w-3" />} kicker={`Roadmap branch · depth ${depth}`}>
      {!rootNodeId ? (
        <ChooseButton label="Choose a roadmap branch…" onClick={() => setPicking(true)} />
      ) : (
        <div className="space-y-0.5">
          {q.data?.map(({ node, level }) => (
            <div
              key={node.id}
              className="flex items-center gap-2 text-[13px]"
              style={{ paddingLeft: level * 16 }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: statusMeta(node.status).dotToken }}
              />
              <span className="truncate">{node.title}</span>
              <span className="ml-auto text-[10px] tabular-nums text-[var(--text-tertiary)]">
                {node.progress_percent}%
              </span>
            </div>
          ))}
          {q.data && q.data.length === 0 && (
            <p className="text-[12px] text-[var(--text-tertiary)]">Branch root not found.</p>
          )}
        </div>
      )}
      {picking && (
        <NodePicker
          branch
          onClose={() => setPicking(false)}
          onPick={(v) => {
            setProps({ roadmapId: v.roadmapId, rootNodeId: v.nodeId, depth: v.depth });
            setPicking(false);
          }}
        />
      )}
    </EmbedShell>
  );
}

/* ------------------------------- Block specs ------------------------------ */

export const CanvasFrameBlock = createReactBlockSpec(
  {
    type: "embed_canvas_frame",
    propSchema: { documentId: { default: "" }, frameId: { default: "" }, label: { default: "" } },
    content: "none",
  },
  {
    render: (props) => (
      <CanvasFrameRender
        documentId={props.block.props.documentId}
        frameId={props.block.props.frameId}
        setProps={(p) => props.editor.updateBlock(props.block, { props: p })}
      />
    ),
    // Hook-free serialization for export (blocksToMarkdownLossy renders this
    // out of the React tree, so it must not use hooks / React Query).
    toExternalHTML: (props) => (
      <p>[Canvas embed: {props.block.props.label || props.block.props.documentId || "unlinked"}]</p>
    ),
  },
);

export const RoadmapNodeBlock = createReactBlockSpec(
  {
    type: "embed_roadmap_node",
    propSchema: { roadmapId: { default: "" }, nodeId: { default: "" }, label: { default: "" } },
    content: "none",
  },
  {
    render: (props) => (
      <RoadmapNodeRender
        roadmapId={props.block.props.roadmapId}
        nodeId={props.block.props.nodeId}
        setProps={(p) => props.editor.updateBlock(props.block, { props: p })}
      />
    ),
    toExternalHTML: (props) => (
      <p>[Roadmap node: {props.block.props.label || props.block.props.nodeId || "unlinked"}]</p>
    ),
  },
);

export const RoadmapBranchBlock = createReactBlockSpec(
  {
    type: "embed_roadmap_branch",
    propSchema: { roadmapId: { default: "" }, rootNodeId: { default: "" }, depth: { default: 2 } },
    content: "none",
  },
  {
    render: (props) => (
      <RoadmapBranchRender
        roadmapId={props.block.props.roadmapId}
        rootNodeId={props.block.props.rootNodeId}
        depth={props.block.props.depth}
        setProps={(p) => props.editor.updateBlock(props.block, { props: p })}
      />
    ),
    toExternalHTML: (props) => (
      <p>[Roadmap branch: {props.block.props.rootNodeId || "unlinked"}]</p>
    ),
  },
);

export const docSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    // createReactBlockSpec returns a factory — call it to get the BlockSpec.
    embed_canvas_frame: CanvasFrameBlock(),
    embed_roadmap_node: RoadmapNodeBlock(),
    embed_roadmap_branch: RoadmapBranchBlock(),
  },
});

export type DocSchema = typeof docSchema;
