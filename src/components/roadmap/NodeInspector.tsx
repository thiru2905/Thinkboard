import { useState } from "react";
import { X, Lock, Unlock, Trash2, Sparkles, GitBranch, Loader2 } from "lucide-react";
import type { RoadmapNode, NodeType, NodeStatus, Difficulty, Priority } from "@/lib/roadmap/types";
import {
  NODE_TYPES,
  NODE_STATUSES,
  STATUS_META,
  NODE_TYPE_LABEL,
  DIFFICULTY_TO_NUM,
  PRIORITY_TO_NUM,
  difficultyLabel,
  priorityLabel,
} from "@/lib/roadmap/types";
import { NodeTypeIcon, ProgressBar } from "./RoadmapBits";

const EFFORT_UNITS = ["minutes", "hours", "days", "weeks", "points"];

export function NodeInspector({
  node,
  onClose,
  onUpdate,
  onDelete,
  onExpand,
  onExplain,
  expandPending,
  explainPending,
}: {
  node: RoadmapNode;
  onClose: () => void;
  onUpdate: (patch: Partial<RoadmapNode>) => void;
  onDelete: () => void;
  onExpand: (depth: "quick" | "standard" | "deep") => void;
  onExplain: () => void;
  expandPending: boolean;
  explainPending: boolean;
}) {
  const [depth, setDepth] = useState<"quick" | "standard" | "deep">("standard");

  return (
    <aside className="flex h-full w-[320px] shrink-0 flex-col border-l border-border bg-surface">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <span className="text-[var(--text-tertiary)]">
          <NodeTypeIcon type={node.type} />
        </span>
        <span className="text-sm font-medium">Node</span>
        <button
          type="button"
          onClick={() => onUpdate({ locked: !node.locked })}
          title={node.locked ? "Unlock" : "Lock"}
          className="ml-auto rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)]"
        >
          {node.locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <Field label="Title">
          <input
            value={node.title}
            onChange={(e) => onUpdate({ title: e.target.value })}
            className="w-full rounded-md border border-input bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
          />
        </Field>

        <Field label="Summary">
          <textarea
            value={node.summary ?? ""}
            onChange={(e) => onUpdate({ summary: e.target.value })}
            rows={3}
            placeholder="Short description…"
            className="w-full resize-none rounded-md border border-input bg-surface px-2.5 py-1.5 text-[13px] outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select
              value={node.type}
              onChange={(v) => onUpdate({ type: v as NodeType })}
              options={NODE_TYPES.map((t) => [t, NODE_TYPE_LABEL[t]])}
            />
          </Field>
          <Field label="Status">
            <Select
              value={node.status}
              onChange={(v) => onUpdate({ status: v as NodeStatus })}
              options={NODE_STATUSES.map((s) => [s, STATUS_META[s].label])}
            />
          </Field>
        </div>

        <Field label={`Progress — ${node.progress_percent}%`}>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={node.progress_percent}
            onChange={(e) => onUpdate({ progress_percent: Number(e.target.value) })}
            className="w-full accent-[color:var(--primary)]"
          />
          <ProgressBar percent={node.progress_percent} className="mt-1" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Difficulty">
            <Select
              value={difficultyLabel(node.difficulty) ?? ""}
              onChange={(v) =>
                onUpdate({ difficulty: v ? DIFFICULTY_TO_NUM[v as Difficulty] : null })
              }
              options={[
                ["", "—"],
                ["beginner", "Beginner"],
                ["intermediate", "Intermediate"],
                ["advanced", "Advanced"],
              ]}
            />
          </Field>
          <Field label="Priority">
            <Select
              value={priorityLabel(node.priority) ?? ""}
              onChange={(v) => onUpdate({ priority: v ? PRIORITY_TO_NUM[v as Priority] : null })}
              options={[
                ["", "—"],
                ["low", "Low"],
                ["medium", "Medium"],
                ["high", "High"],
                ["urgent", "Urgent"],
              ]}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Effort">
            <input
              type="number"
              min={0}
              value={node.effort_value ?? ""}
              onChange={(e) =>
                onUpdate({ effort_value: e.target.value ? Number(e.target.value) : null })
              }
              className="w-full rounded-md border border-input bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-ring"
            />
          </Field>
          <Field label="Unit">
            <Select
              value={node.effort_unit ?? ""}
              onChange={(v) => onUpdate({ effort_unit: v || null })}
              options={[["", "—"], ...EFFORT_UNITS.map((u) => [u, u] as [string, string])]}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Start">
            <input
              type="date"
              value={node.start_at ? node.start_at.slice(0, 10) : ""}
              onChange={(e) =>
                onUpdate({
                  start_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                })
              }
              className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-[13px] outline-none focus:border-ring"
            />
          </Field>
          <Field label="Due">
            <input
              type="date"
              value={node.due_at ? node.due_at.slice(0, 10) : ""}
              onChange={(e) =>
                onUpdate({ due_at: e.target.value ? new Date(e.target.value).toISOString() : null })
              }
              className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-[13px] outline-none focus:border-ring"
            />
          </Field>
        </div>

        <div className="space-y-2 rounded-lg border border-border p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> AI actions
          </p>
          <div className="flex items-center gap-2">
            <Select
              value={depth}
              onChange={(v) => setDepth(v as typeof depth)}
              options={[
                ["quick", "Quick"],
                ["standard", "Standard"],
                ["deep", "Deep"],
              ]}
            />
            <button
              type="button"
              disabled={expandPending}
              onClick={() => onExpand(depth)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)] disabled:opacity-50"
            >
              {expandPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <GitBranch className="h-3.5 w-3.5" />
              )}
              Generate children
            </button>
          </div>
          <button
            type="button"
            disabled={explainPending}
            onClick={onExplain}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)] disabled:opacity-50"
          >
            {explainPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Explain this node
          </button>
        </div>
      </div>

      <div className="shrink-0 border-t border-border p-3">
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-[12px] font-medium text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete node
        </button>
      </div>
    </aside>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
        {label}
      </span>
      {children}
    </label>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-[13px] outline-none focus:border-ring"
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
