import { BookOpen, Zap, CheckSquare, Flag, Layers, MapPin, Link2, Folder } from "lucide-react";
import type { NodeType, NodeStatus } from "@/lib/roadmap/types";
import { STATUS_META, difficultyLabel, priorityLabel } from "@/lib/roadmap/types";

const TYPE_ICON: Record<NodeType, React.ComponentType<{ className?: string }>> = {
  topic: BookOpen,
  skill: Zap,
  task: CheckSquare,
  milestone: Flag,
  phase: Layers,
  checkpoint: MapPin,
  resource: Link2,
  group: Folder,
};

export function NodeTypeIcon({ type, className }: { type: NodeType; className?: string }) {
  const Icon = TYPE_ICON[type] ?? BookOpen;
  return <Icon className={className ?? "h-3.5 w-3.5"} />;
}

export function StatusPill({ status }: { status: NodeStatus }) {
  const s = STATUS_META[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
      style={{ color: s.token, backgroundColor: `color-mix(in srgb, ${s.token} 12%, transparent)` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.dotToken }} />
      {s.label}
    </span>
  );
}

export function ProgressBar({ percent, className = "" }: { percent: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      className={`h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)] ${className}`}
    >
      <div
        className="h-full rounded-full transition-all"
        style={{
          width: `${pct}%`,
          backgroundColor: pct >= 100 ? "var(--success)" : "var(--primary)",
        }}
      />
    </div>
  );
}

export function DifficultyChip({ value }: { value: number | null }) {
  const label = difficultyLabel(value);
  if (!label) return null;
  return (
    <span className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] capitalize text-[var(--text-secondary)]">
      {label}
    </span>
  );
}

export function PriorityChip({ value }: { value: number | null }) {
  const label = priorityLabel(value);
  if (!label) return null;
  const tokenByLabel: Record<string, string> = {
    low: "var(--text-tertiary)",
    medium: "var(--info)",
    high: "var(--warning)",
    urgent: "var(--destructive)",
  };
  const token = tokenByLabel[label];
  return (
    <span
      className="rounded px-1.5 py-0.5 text-[10px] font-medium capitalize"
      style={{ color: token, backgroundColor: `color-mix(in srgb, ${token} 12%, transparent)` }}
    >
      {label}
    </span>
  );
}
