import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useUser } from "@clerk/tanstack-react-start";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Briefcase,
  Building2,
  Check,
  FileText,
  GraduationCap,
  LayoutGrid,
  Lightbulb,
  Map as MapIcon,
  Rocket,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { ONBOARDING_STORAGE_KEY } from "@/lib/onboarding";

export const Route = createFileRoute("/_authenticated/onboarding")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Welcome — Thinkboard" }, { name: "robots", content: "noindex" }],
  }),
  component: Onboarding,
});

type Option = { value: string; label: string; icon: React.ComponentType<{ className?: string }> };

type Step = {
  id: string;
  title: string;
  subtitle: string;
  multi?: boolean;
  options: Option[];
};

const STEPS: Step[] = [
  {
    id: "role",
    title: "Which of these sounds most like you?",
    subtitle: "We'll tailor Thinkboard to how you work.",
    options: [
      { value: "student", label: "Student", icon: GraduationCap },
      { value: "developer", label: "Developer / Engineer", icon: Boxes },
      { value: "founder", label: "Startup founder", icon: Rocket },
      { value: "business", label: "Business owner", icon: Briefcase },
      { value: "product", label: "Product / Design", icon: LayoutGrid },
      { value: "exploring", label: "Just exploring", icon: User },
    ],
  },
  {
    id: "orgType",
    title: "What are you building with Thinkboard?",
    subtitle: "Pick the closest fit.",
    options: [
      { value: "startup", label: "A startup", icon: Rocket },
      { value: "small_business", label: "A small business", icon: Briefcase },
      { value: "agency", label: "An agency / consultancy", icon: Users },
      { value: "enterprise", label: "An enterprise team", icon: Building2 },
      { value: "personal", label: "Personal projects", icon: User },
      { value: "education", label: "School / coursework", icon: GraduationCap },
    ],
  },
  {
    id: "teamSize",
    title: "How many people are on your team?",
    subtitle: "This helps us set up collaboration defaults.",
    options: [
      { value: "solo", label: "Just me", icon: User },
      { value: "2-5", label: "2–5 people", icon: Users },
      { value: "6-20", label: "6–20 people", icon: Users },
      { value: "21-50", label: "21–50 people", icon: Building2 },
      { value: "50+", label: "50+ people", icon: Building2 },
    ],
  },
  {
    id: "goals",
    title: "What do you want to do first?",
    subtitle: "Choose one or more — you can change this anytime.",
    multi: true,
    options: [
      { value: "roadmap", label: "Plan a roadmap", icon: MapIcon },
      { value: "canvas", label: "Brainstorm on a canvas", icon: Boxes },
      { value: "docs", label: "Write specs & docs", icon: FileText },
      { value: "organize", label: "Organize projects", icon: LayoutGrid },
      { value: "unsure", label: "Not sure yet", icon: Lightbulb },
    ],
  },
];

type Answers = Record<string, string[]>;

function Onboarding() {
  const navigate = useNavigate();
  const { user } = useUser();
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});

  const isSummary = stepIndex === STEPS.length;
  const step = STEPS[stepIndex];
  const totalSegments = STEPS.length;

  // Auto-advance timers: snappy for single-select, longer for multi-select
  // so the user can pick several goals before we move on.
  const SINGLE_DELAY = 650;
  const MULTI_DELAY = 2000;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };
  useEffect(() => clearTimer, []);

  const handlePick = (stepId: string, value: string, multi?: boolean) => {
    let selectedCount = 0;
    setAnswers((prev) => {
      const current = prev[stepId] ?? [];
      let updated: string[];
      if (multi) {
        updated = current.includes(value)
          ? current.filter((v) => v !== value)
          : [...current, value];
      } else {
        updated = [value];
      }
      selectedCount = updated.length;
      return { ...prev, [stepId]: updated };
    });

    clearTimer();
    if (selectedCount > 0) {
      timerRef.current = setTimeout(next, multi ? MULTI_DELAY : SINGLE_DELAY);
    }
  };

  const back = () => {
    clearTimer();
    setStepIndex((i) => Math.max(0, i - 1));
  };
  const next = () => setStepIndex((i) => Math.min(STEPS.length, i + 1));

  const finish = () => {
    try {
      localStorage.setItem(
        ONBOARDING_STORAGE_KEY,
        JSON.stringify({ completedAt: new Date().toISOString(), answers }),
      );
    } catch {
      // localStorage unavailable — proceed anyway; onboarding is not persisted server-side yet.
    }
    navigate({ to: "/app", replace: true });
  };

  const firstName = user?.firstName ?? user?.username ?? "there";

  return (
    <div className="relative min-h-screen bg-[var(--surface-subtle)]">
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-6 py-10">
        {/* header */}
        <div className="mb-8 flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Boxes className="h-4 w-4" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Thinkboard</span>
        </div>

        {/* progress segments */}
        <div className="mb-8 grid grid-cols-4 gap-2" aria-hidden>
          {Array.from({ length: totalSegments }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-colors ${
                i <= stepIndex ? "bg-primary" : "bg-border"
              }`}
            />
          ))}
        </div>

        <div className="flex flex-1 flex-col">
          <AnimatePresence mode="wait">
            {!isSummary ? (
              <motion.div
                key={step.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                {stepIndex === 0 && (
                  <p className="mb-2 text-[13px] font-medium text-primary">
                    Welcome, {firstName} 👋
                  </p>
                )}
                <h1 className="text-balance text-2xl font-semibold tracking-tight md:text-3xl">
                  {step.title}
                </h1>
                <p className="mt-2 text-[14px] text-[var(--text-secondary)]">{step.subtitle}</p>

                <div className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {step.options.map((opt) => {
                    const selected = (answers[step.id] ?? []).includes(opt.value);
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handlePick(step.id, opt.value, step.multi)}
                        aria-pressed={selected}
                        className={`group flex items-center gap-3 rounded-xl border bg-surface px-4 py-3.5 text-left transition ${
                          selected
                            ? "border-primary ring-2 ring-ring/20"
                            : "border-border hover:border-border-strong hover:bg-[var(--surface-hover)]"
                        }`}
                      >
                        <span
                          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition ${
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-primary-soft text-primary"
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="flex-1 text-[14px] font-medium">{opt.label}</span>
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border transition ${
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border text-transparent"
                          }`}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="summary"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h1 className="text-balance text-2xl font-semibold tracking-tight md:text-3xl">
                  You're all set, {firstName}.
                </h1>
                <p className="mt-2 text-[14px] text-[var(--text-secondary)]">
                  Here's what we picked up. You can refine any of this later in settings.
                </p>

                <div className="mt-7 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
                  {STEPS.map((s) => (
                    <div key={s.id} className="bg-surface p-4">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--text-tertiary)]">
                        {summaryLabel(s.id)}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {(answers[s.id] ?? []).length === 0 ? (
                          <span className="text-[13px] text-[var(--text-tertiary)]">—</span>
                        ) : (
                          (answers[s.id] ?? []).map((v) => (
                            <span
                              key={v}
                              className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[12px] text-[var(--text-secondary)]"
                            >
                              {optionLabel(s.id, v)}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* footer controls */}
          <div className="mt-auto flex items-center justify-between pt-10">
            <button
              type="button"
              onClick={back}
              disabled={stepIndex === 0}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[13px] text-[var(--text-secondary)] transition hover:text-foreground disabled:pointer-events-none disabled:opacity-0"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>

            <div className="flex items-center gap-3">
              {isSummary ? (
                <button
                  type="button"
                  onClick={finish}
                  className="group inline-flex items-center gap-2 rounded-md bg-foreground px-5 py-2.5 text-[14px] font-medium text-background transition hover:opacity-90"
                >
                  Enter Thinkboard
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              ) : (
                <span className="text-[12px] text-[var(--text-tertiary)]">
                  Step {stepIndex + 1} of {STEPS.length}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function summaryLabel(stepId: string): string {
  switch (stepId) {
    case "role":
      return "You are";
    case "orgType":
      return "Building";
    case "teamSize":
      return "Team size";
    case "goals":
      return "First goals";
    default:
      return stepId;
  }
}

function optionLabel(stepId: string, value: string): string {
  const step = STEPS.find((s) => s.id === stepId);
  return step?.options.find((o) => o.value === value)?.label ?? value;
}
