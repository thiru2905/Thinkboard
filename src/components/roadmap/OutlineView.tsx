import { useMemo, useRef } from "react";
import { ChevronRight, ChevronDown, Plus, Trash2, GripVertical } from "lucide-react";
import type { RoadmapNode, NodeStatus } from "@/lib/roadmap/types";
import { NODE_STATUSES, STATUS_META } from "@/lib/roadmap/types";
import { childrenByParent } from "@/lib/roadmap/progress";
import { NodeTypeIcon } from "./RoadmapBits";

type Row = { node: RoadmapNode; depth: number };

export function OutlineView({
  nodes,
  selectedId,
  search,
  statusFilter,
  progressById,
  onSelect,
  onUpdate,
  onAddChild,
  onDelete,
}: {
  nodes: RoadmapNode[];
  selectedId: string | null;
  search: string;
  statusFilter: NodeStatus | "all";
  progressById: Map<string, number>;
  onSelect: (id: string) => void;
  onUpdate: (id: string, patch: Partial<RoadmapNode>) => void;
  onAddChild: (parentId: string | null) => void;
  onDelete: (id: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => {
    const byParent = childrenByParent(nodes);
    const q = search.trim().toLowerCase();

    // A node is kept if it matches, or any descendant matches.
    const matches = (n: RoadmapNode) =>
      (statusFilter === "all" || n.status === statusFilter) &&
      (q === "" ||
        n.title.toLowerCase().includes(q) ||
        (n.summary ?? "").toLowerCase().includes(q));

    const byId = new Map(nodes.map((n) => [n.id, n]));
    const subtreeMatches = new Map<string, boolean>();
    const computeMatch = (id: string): boolean => {
      const kids = byParent.get(id) ?? [];
      let any = false;
      for (const k of kids) any = computeMatch(k.id) || any;
      const node = byId.get(id)!;
      const res = matches(node) || any;
      subtreeMatches.set(id, res);
      return res;
    };
    for (const root of byParent.get(null) ?? []) computeMatch(root.id);

    const out: Row[] = [];
    const walk = (parentId: string | null, depth: number) => {
      const kids = (byParent.get(parentId) ?? [])
        .slice()
        .sort((a, b) => a.position_y - b.position_y || a.created_at.localeCompare(b.created_at));
      for (const n of kids) {
        if (!(subtreeMatches.get(n.id) ?? true)) continue;
        out.push({ node: n, depth });
        if (!n.collapsed) walk(n.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [nodes, search, statusFilter]);

  const byParent = useMemo(() => childrenByParent(nodes), [nodes]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!selectedId) return;
    const idx = rows.findIndex((r) => r.node.id === selectedId);
    if (idx < 0) return;
    const cur = rows[idx].node;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = rows[Math.min(rows.length - 1, idx + 1)];
      if (next) onSelect(next.node.id);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = rows[Math.max(0, idx - 1)];
      if (prev) onSelect(prev.node.id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (!cur.collapsed && (byParent.get(cur.id)?.length ?? 0) > 0)
        onUpdate(cur.id, { collapsed: true });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (cur.collapsed) onUpdate(cur.id, { collapsed: false });
    }
  };

  return (
    <div
      ref={listRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="h-full overflow-auto px-3 py-3 outline-none"
    >
      {rows.length === 0 ? (
        <p className="px-2 py-8 text-center text-sm text-[var(--text-tertiary)]">No nodes match.</p>
      ) : (
        rows.map(({ node, depth }) => {
          const hasKids = (byParent.get(node.id)?.length ?? 0) > 0;
          const selected = node.id === selectedId;
          const pct = Math.round(progressById.get(node.id) ?? node.progress_percent);
          return (
            <div
              key={node.id}
              onClick={() => onSelect(node.id)}
              className={`group flex items-center gap-1.5 rounded-md py-1 pr-2 text-[13px] ${
                selected ? "bg-primary-soft" : "hover:bg-[var(--surface-hover)]"
              }`}
              style={{ paddingLeft: depth * 18 + 4 }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (hasKids) onUpdate(node.id, { collapsed: !node.collapsed });
                }}
                className={`flex h-4 w-4 items-center justify-center text-[var(--text-tertiary)] ${hasKids ? "" : "invisible"}`}
              >
                {node.collapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <span className="text-[var(--text-tertiary)]">
                <NodeTypeIcon type={node.type} />
              </span>
              <span className="min-w-0 flex-1 truncate">{node.title}</span>

              <span className="w-10 text-right text-[11px] tabular-nums text-[var(--text-tertiary)]">
                {pct}%
              </span>

              <select
                value={node.status}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => onUpdate(node.id, { status: e.target.value as NodeStatus })}
                className="rounded border border-transparent bg-transparent px-1 py-0.5 text-[11px] hover:border-border"
                style={{ color: STATUS_META[node.status].token }}
              >
                {NODE_STATUSES.map((s) => (
                  <option key={s} value={s} style={{ color: "var(--foreground)" }}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddChild(node.id);
                }}
                title="Add child"
                className="rounded p-0.5 text-[var(--text-tertiary)] opacity-0 hover:bg-[var(--surface-hover)] group-hover:opacity-100"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(node.id);
                }}
                title="Delete"
                className="rounded p-0.5 text-[var(--text-tertiary)] opacity-0 hover:bg-[var(--surface-hover)] hover:text-destructive group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <GripVertical className="h-3.5 w-3.5 text-[var(--border-strong)] opacity-0 group-hover:opacity-100" />
            </div>
          );
        })
      )}
    </div>
  );
}
