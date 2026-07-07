import { useMemo, useState } from "react";
import { ArrowUpDown, Trash2 } from "lucide-react";
import type { RoadmapNode, NodeStatus, Priority } from "@/lib/roadmap/types";
import {
  NODE_STATUSES,
  STATUS_META,
  PRIORITY_TO_NUM,
  priorityLabel,
  NODE_TYPE_LABEL,
} from "@/lib/roadmap/types";
import { NodeTypeIcon } from "./RoadmapBits";

type SortKey =
  "title" | "type" | "status" | "priority" | "due_at" | "effort_value" | "progress_percent";
const ROW_H = 44;
const OVERSCAN = 8;

export function TableView({
  nodes,
  search,
  statusFilter,
  progressById,
  onSelect,
  onUpdate,
  onBulkStatus,
  onDelete,
}: {
  nodes: RoadmapNode[];
  search: string;
  statusFilter: NodeStatus | "all";
  progressById: Map<string, number>;
  onSelect: (id: string) => void;
  onUpdate: (id: string, patch: Partial<RoadmapNode>) => void;
  onBulkStatus: (ids: string[], status: NodeStatus) => void;
  onDelete: (id: string) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "title", dir: 1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(600);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nodes.filter(
      (n) =>
        (statusFilter === "all" || n.status === statusFilter) &&
        (q === "" || n.title.toLowerCase().includes(q)),
    );
  }, [nodes, search, statusFilter]);

  const sorted = useMemo(() => {
    const val = (n: RoadmapNode): string | number => {
      switch (sort.key) {
        case "title":
          return n.title.toLowerCase();
        case "type":
          return n.type;
        case "status":
          return n.status;
        case "priority":
          return n.priority ?? 0;
        case "due_at":
          return n.due_at ?? "";
        case "effort_value":
          return n.effort_value ?? 0;
        case "progress_percent":
          return progressById.get(n.id) ?? n.progress_percent;
      }
    };
    return filtered.slice().sort((a, b) => {
      const av = val(a);
      const bv = val(b);
      if (av < bv) return -1 * sort.dir;
      if (av > bv) return 1 * sort.dir;
      return 0;
    });
  }, [filtered, sort, progressById]);

  const start = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
  const end = Math.min(sorted.length, Math.ceil((scrollTop + viewportH) / ROW_H) + OVERSCAN);
  const visible = sorted.slice(start, end);

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allSelected = sorted.length > 0 && sorted.every((n) => selected.has(n.id));

  const header = (key: SortKey, label: string, w: string) => (
    <button
      type="button"
      onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === 1 ? -1 : 1 }))}
      className={`flex items-center gap-1 text-left text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)] ${w}`}
    >
      {label}
      <ArrowUpDown className="h-3 w-3 opacity-50" />
    </button>
  );

  return (
    <div className="flex h-full flex-col">
      {selected.size > 0 && (
        <div className="flex items-center gap-3 border-b border-border bg-primary-soft px-4 py-2 text-[12px]">
          <span className="font-medium">{selected.size} selected</span>
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                onBulkStatus([...selected], e.target.value as NodeStatus);
                e.target.value = "";
              }
            }}
            className="rounded border border-border bg-surface px-2 py-1"
          >
            <option value="">Set status…</option>
            {NODE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              [...selected].forEach((id) => onDelete(id));
              setSelected(new Set());
            }}
            className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-1 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="ml-auto text-[var(--text-tertiary)] hover:text-foreground"
          >
            Clear
          </button>
        </div>
      )}

      <div className="flex items-center gap-3 border-b border-border px-4 py-2">
        <input
          type="checkbox"
          checked={allSelected}
          onChange={(e) =>
            setSelected(e.target.checked ? new Set(sorted.map((n) => n.id)) : new Set())
          }
          className="h-3.5 w-3.5 accent-[color:var(--primary)]"
        />
        {header("title", "Title", "flex-1")}
        {header("type", "Type", "w-24")}
        {header("status", "Status", "w-32")}
        {header("progress_percent", "Progress", "w-24")}
        {header("priority", "Priority", "w-24")}
        {header("effort_value", "Effort", "w-20")}
        {header("due_at", "Due", "w-28")}
        <span className="w-8" />
      </div>

      <div
        className="min-h-0 flex-1 overflow-auto"
        ref={(el) => {
          if (el) setViewportH(el.clientHeight);
        }}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      >
        {sorted.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-tertiary)]">No nodes match.</p>
        ) : (
          <div style={{ height: sorted.length * ROW_H, position: "relative" }}>
            <div style={{ transform: `translateY(${start * ROW_H}px)` }}>
              {visible.map((n) => {
                const pct = Math.round(progressById.get(n.id) ?? n.progress_percent);
                return (
                  <div
                    key={n.id}
                    style={{ height: ROW_H }}
                    className="flex items-center gap-3 border-b border-border px-4 text-[13px] hover:bg-[var(--surface-hover)]"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(n.id)}
                      onChange={() => toggle(n.id)}
                      className="h-3.5 w-3.5 accent-[color:var(--primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => onSelect(n.id)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      <span className="text-[var(--text-tertiary)]">
                        <NodeTypeIcon type={n.type} />
                      </span>
                      <span className="truncate">{n.title}</span>
                    </button>
                    <span className="w-24 truncate text-[12px] text-[var(--text-secondary)]">
                      {NODE_TYPE_LABEL[n.type]}
                    </span>
                    <select
                      value={n.status}
                      onChange={(e) => onUpdate(n.id, { status: e.target.value as NodeStatus })}
                      className="w-32 rounded border border-transparent bg-transparent px-1 py-0.5 text-[12px] hover:border-border"
                      style={{ color: STATUS_META[n.status].token }}
                    >
                      {NODE_STATUSES.map((s) => (
                        <option key={s} value={s} style={{ color: "var(--foreground)" }}>
                          {STATUS_META[s].label}
                        </option>
                      ))}
                    </select>
                    <span className="w-24 text-[12px] tabular-nums text-[var(--text-tertiary)]">
                      {pct}%
                    </span>
                    <select
                      value={priorityLabel(n.priority) ?? ""}
                      onChange={(e) =>
                        onUpdate(n.id, {
                          priority: e.target.value
                            ? PRIORITY_TO_NUM[e.target.value as Priority]
                            : null,
                        })
                      }
                      className="w-24 rounded border border-transparent bg-transparent px-1 py-0.5 text-[12px] capitalize hover:border-border"
                    >
                      <option value="">—</option>
                      {(["low", "medium", "high", "urgent"] as Priority[]).map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <span className="w-20 text-[12px] text-[var(--text-secondary)]">
                      {n.effort_value != null
                        ? `${n.effort_value}${(n.effort_unit ?? "")[0] ?? ""}`
                        : "—"}
                    </span>
                    <input
                      type="date"
                      value={n.due_at ? n.due_at.slice(0, 10) : ""}
                      onChange={(e) =>
                        onUpdate(n.id, {
                          due_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                        })
                      }
                      className="w-28 rounded border border-transparent bg-transparent px-1 py-0.5 text-[12px] text-[var(--text-secondary)] hover:border-border"
                    />
                    <button
                      type="button"
                      onClick={() => onDelete(n.id)}
                      className="w-8 rounded p-1 text-[var(--text-tertiary)] hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="border-t border-border px-4 py-1.5 text-[11px] text-[var(--text-tertiary)]">
        {sorted.length} node{sorted.length === 1 ? "" : "s"}
      </div>
    </div>
  );
}
