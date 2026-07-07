import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { X, Sparkles, Loader2, Wand2, AlertTriangle } from "lucide-react";
import { generateRoadmap } from "@/lib/roadmap/ai";
import type { GeneratedPlan, ExplainOutput, GapOutput } from "@/lib/roadmap/ai-schema";

function Modal({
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium">{title}</span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function GenerateDialog({
  workspaceId,
  documentId,
  onClose,
  onApply,
  applying,
}: {
  workspaceId: string;
  documentId: string;
  onClose: () => void;
  onApply: (plan: GeneratedPlan) => void;
  applying: boolean;
}) {
  const [goal, setGoal] = useState("");
  const [level, setLevel] = useState<"beginner" | "intermediate" | "advanced">("beginner");
  const [hoursPerWeek, setHoursPerWeek] = useState(5);
  const [deadline, setDeadline] = useState("");

  const gen = useMutation({
    mutationFn: () =>
      generateRoadmap({
        data: { goal, level, hoursPerWeek, deadline: deadline || null, workspaceId, documentId },
      }),
  });

  const plan = gen.data;

  return (
    <Modal title="Generate roadmap" onClose={onClose}>
      {!plan ? (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              What do you want to plan?
            </span>
            <textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={3}
              placeholder="e.g. Become a full-stack TypeScript developer / Launch a B2B SaaS MVP"
              className="w-full resize-none rounded-md border border-input bg-surface px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
            />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                Level
              </span>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as typeof level)}
                className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-[13px]"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                Hrs/week
              </span>
              <input
                type="number"
                min={1}
                max={80}
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(Number(e.target.value))}
                className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-[13px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                Deadline
              </span>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-[13px]"
              />
            </label>
          </div>
          {gen.error && (
            <p className="flex items-start gap-1.5 rounded-md bg-destructive/10 px-3 py-2 text-[12px] text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {gen.error instanceof Error ? gen.error.message : "Generation failed."}
            </p>
          )}
          <button
            type="button"
            disabled={goal.trim().length < 3 || gen.isPending}
            onClick={() => gen.mutate()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
          >
            {gen.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            {gen.isPending ? "Generating…" : "Generate"}
          </button>
        </div>
      ) : (
        <PlanPreview
          plan={plan}
          applying={applying}
          onRegenerate={() => gen.reset()}
          onApply={() => onApply(plan)}
        />
      )}
    </Modal>
  );
}

function PlanPreview({
  plan,
  applying,
  onRegenerate,
  onApply,
}: {
  plan: GeneratedPlan;
  applying: boolean;
  onRegenerate: () => void;
  onApply: () => void;
}) {
  const total = plan.phases.reduce((s, p) => s + p.nodes.length, 0);
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">{plan.title}</h3>
        {plan.summary && (
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{plan.summary}</p>
        )}
        <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">
          {plan.phases.length} phases · {total} nodes
        </p>
      </div>
      {plan.assumptions.length > 0 && (
        <div className="rounded-md bg-[var(--surface-subtle)] p-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
            Assumptions
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-[var(--text-secondary)]">
            {plan.assumptions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="space-y-2">
        {plan.phases.map((p, i) => (
          <div key={i} className="rounded-md border border-border p-2.5">
            <p className="text-[13px] font-medium">{p.title}</p>
            <ul className="mt-1 space-y-0.5">
              {p.nodes.map((n) => (
                <li
                  key={n.temporaryId}
                  className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]"
                >
                  <span className="h-1 w-1 rounded-full bg-[var(--border-strong)]" />
                  {n.title}
                  <span className="text-[10px] uppercase text-[var(--text-tertiary)]">
                    {n.type}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onRegenerate}
          disabled={applying}
          className="flex-1 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-[var(--surface-hover)] disabled:opacity-50"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onApply}
          disabled={applying}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
        >
          {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Apply to roadmap
        </button>
      </div>
    </div>
  );
}

export function ExplainDialog({
  title,
  result,
  onClose,
}: {
  title: string;
  result: ExplainOutput;
  onClose: () => void;
}) {
  return (
    <Modal title={`Explain: ${title}`} onClose={onClose}>
      <div className="space-y-3 text-[13px]">
        <p className="whitespace-pre-wrap text-foreground">{result.explanation}</p>
        {result.whyItMatters && <Section label="Why it matters">{result.whyItMatters}</Section>}
        {result.prerequisites.length > 0 && (
          <ListSection label="Prerequisites" items={result.prerequisites} />
        )}
        {result.examples.length > 0 && <ListSection label="Examples" items={result.examples} />}
        {result.commonMistakes.length > 0 && (
          <ListSection label="Common mistakes" items={result.commonMistakes} />
        )}
        {result.completionCheck && (
          <Section label="You're done when">{result.completionCheck}</Section>
        )}
      </div>
    </Modal>
  );
}

export function GapDialog({ result, onClose }: { result: GapOutput; onClose: () => void }) {
  const groups = (
    [
      ["Missing prerequisites", result.missingPrerequisites],
      ["Duplicate topics", result.duplicateTopics],
      ["Circular dependencies", result.circularDependencies],
      ["Overly broad nodes", result.overlyBroadNodes],
      ["Unbalanced phases", result.unbalancedPhases],
      ["Unrealistic estimates", result.unrealisticEstimates],
    ] as [string, string[]][]
  ).filter(([, v]) => v.length > 0);
  return (
    <Modal title="Gap analysis" onClose={onClose}>
      <div className="space-y-3 text-[13px]">
        {result.summary && <p className="text-[var(--text-secondary)]">{result.summary}</p>}
        {groups.length === 0 ? (
          <p className="text-[var(--text-tertiary)]">No significant issues found. Nice roadmap.</p>
        ) : (
          groups.map(([label, items]) => <ListSection key={label} label={label} items={items} />)
        )}
      </div>
    </Modal>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
        {label}
      </p>
      <p className="mt-0.5 text-[var(--text-secondary)]">{children}</p>
    </div>
  );
}

function ListSection({ label, items }: { label: string; items: string[] }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
        {label}
      </p>
      <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[var(--text-secondary)]">
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    </div>
  );
}
