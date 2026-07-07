import { Link } from "@tanstack/react-router";
import { Boxes, PenLine, Map as MapIcon, Sparkles, ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

const FEATURES = [
  {
    icon: PenLine,
    title: "Infinite canvas",
    desc: "Sketch, group, and connect ideas on a boundless board.",
  },
  {
    icon: MapIcon,
    title: "Structured roadmaps",
    desc: "Turn notes into typed nodes with owners and dependencies.",
  },
  {
    icon: Sparkles,
    title: "AI copilot",
    desc: "Generate, expand, and explain — with your project's context.",
  },
];

export function AuthLayout({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* Left — marketing / brand panel */}
      <aside className="relative hidden overflow-hidden border-r border-border bg-[var(--surface-subtle)] lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "radial-gradient(ellipse 90% 70% at 30% 20%, black 30%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 90% 70% at 30% 20%, black 30%, transparent 100%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(50% 45% at 25% 10%, color-mix(in oklab, var(--primary) 16%, transparent) 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10 flex flex-1 flex-col p-12">
          <Link to="/" className="inline-flex items-center gap-2 text-[15px] font-semibold">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Boxes className="h-4 w-4" />
            </span>
            Thinkboard
          </Link>

          <div className="mt-auto max-w-md">
            <p className="mb-3 text-[11px] uppercase tracking-[0.2em] text-[var(--text-tertiary)]">
              {eyebrow}
            </p>
            <h2 className="text-balance text-3xl font-semibold leading-tight tracking-tight">
              The AI workspace that{" "}
              <span className="font-display italic text-[var(--text-secondary)]">
                thinks with you.
              </span>
            </h2>

            <ul className="mt-8 space-y-4">
              {FEATURES.map((f) => (
                <li key={f.title} className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-primary">
                    <f.icon className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-[14px] font-medium">{f.title}</div>
                    <div className="text-[13px] text-[var(--text-secondary)]">{f.desc}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-auto pt-10 text-[12px] text-[var(--text-tertiary)]">
            Free forever · No credit card required
          </p>
        </div>
      </aside>

      {/* Right — Clerk auth */}
      <main className="relative flex flex-col items-center justify-center bg-background px-6 py-10">
        <Link
          to="/"
          className="absolute left-6 top-6 inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] transition hover:text-foreground lg:hidden"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>

        <div className="w-full max-w-sm">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-1.5 text-[14px] text-[var(--text-secondary)]">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

/** Shared Clerk appearance so the widget blends into the right panel (no floating card). */
export const clerkAppearance = {
  elements: {
    rootBox: "w-full",
    cardBox: "w-full shadow-none",
    card: "w-full bg-transparent shadow-none border-0 p-0",
    header: "hidden",
    footer: "bg-transparent",
    footerAction: "justify-center",
    socialButtonsBlockButton: "border-border",
    formButtonPrimary: "bg-foreground text-background hover:opacity-90 shadow-none normal-case",
  },
} as const;
