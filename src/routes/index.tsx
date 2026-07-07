import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Check,
  Command,
  FolderKanban,
  GitBranch,
  Layers,
  Lock,
  Plug,
  Shield,
  Smartphone,
  Sparkles,
  Zap,
} from "lucide-react";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { UserButton, Show } from "@clerk/tanstack-react-start";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ThemePalette } from "@/components/ThemePalette";

export const Route = createFileRoute("/")({
  component: Landing,
  head: () => ({
    meta: [
      { title: "Thinkboard — The AI workspace for product teams" },
      {
        name: "description",
        content:
          "Thinkboard turns messy thinking into shipped work. AI copilot, canvas, roadmap, and docs in one workspace.",
      },
    ],
  }),
});

function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <Nav />
      <Hero />
      <Stats />
      <Logos />
      <Bento />
      <Workflow />
      <Testimonials />
      <Pricing />
      <Footer />
    </div>
  );
}

/* ————————————— NAV ————————————— */
function Nav() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">Thinkboard</span>
        </Link>
        <nav className="hidden items-center gap-7 text-[13px] text-[var(--text-secondary)] md:flex">
          <a href="#product" className="transition hover:text-foreground">
            Product
          </a>
          <a href="#workflow" className="transition hover:text-foreground">
            How it works
          </a>
          <a href="#pricing" className="transition hover:text-foreground">
            Pricing
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <ThemePalette />
          <ThemeToggle />
          <Show when="signed-out">
            <Link
              to="/sign-in/$"
              params={{ _splat: "" }}
              className="hidden rounded-md px-3 py-1.5 text-[13px] text-[var(--text-secondary)] hover:text-foreground md:inline-flex"
            >
              Sign in
            </Link>
            <Link
              to="/sign-up/$"
              params={{ _splat: "" }}
              className="group inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-1.5 text-[13px] font-medium text-background transition hover:opacity-90"
            >
              Get started
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </Show>
          <Show when="signed-in">
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-1.5 text-[13px] font-medium text-background transition hover:opacity-90"
            >
              Open app
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <UserButton />
          </Show>
        </div>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
      <Boxes className="h-4 w-4" />
    </span>
  );
}

/* Reusable grid-line background (no color gradient, just structure) */
function GridLines({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 -z-10 ${className}`}
      style={{
        backgroundImage:
          "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
        backgroundSize: "56px 56px",
        maskImage: "radial-gradient(ellipse 100% 70% at 50% 0%, black 40%, transparent 100%)",
        WebkitMaskImage: "radial-gradient(ellipse 100% 70% at 50% 0%, black 40%, transparent 100%)",
      }}
    />
  );
}

/* ————————————— HERO ————————————— */
function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border">
      <GridLines />
      {/* diminishing light gradient glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[620px]"
        style={{
          background:
            "radial-gradient(58% 55% at 50% -4%, color-mix(in oklab, var(--primary) 18%, transparent) 0%, color-mix(in oklab, var(--primary) 7%, transparent) 34%, transparent 72%)",
        }}
      />
      <div className="relative z-10 mx-auto max-w-5xl px-6 pt-20 pb-14 text-center md:pt-28">
        <a
          href="#product"
          className="group mx-auto mb-8 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-[12px] text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)]"
        >
          <span className="inline-flex h-1.5 w-1.5 rounded-full bg-[color:var(--success)]" />
          New — Copilot 2.0 with reasoning
          <ArrowUpRight className="h-3 w-3 opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </a>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-4xl text-balance text-[2.75rem] font-semibold leading-[1.05] tracking-tight md:text-[4.5rem]"
        >
          The AI workspace that
          <br />
          <span className="font-display italic text-[var(--text-secondary)]">thinks with you.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="mx-auto mt-6 max-w-xl text-balance text-[15px] leading-relaxed text-[var(--text-secondary)] md:text-[17px]"
        >
          Turn scattered ideas into shipped work. Thinkboard combines a canvas, roadmap, and docs —
          with an AI copilot that actually understands your project.
        </motion.p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/sign-up/$"
            params={{ _splat: "" }}
            className="group inline-flex items-center gap-2 rounded-md bg-foreground px-5 py-2.5 text-[14px] font-medium text-background transition hover:opacity-90"
          >
            Start for free
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <a
            href="#product"
            className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-5 py-2.5 text-[14px] font-medium text-foreground hover:bg-[var(--surface-hover)]"
          >
            <Command className="h-3.5 w-3.5" />
            Watch demo
          </a>
        </div>

        <p className="mt-5 text-[11px] uppercase tracking-[0.18em] text-[var(--text-tertiary)]">
          Free forever · No credit card
        </p>
      </div>

      <div className="mx-auto max-w-6xl px-6 pb-16">
        <AppPreview />
      </div>
    </section>
  );
}

function AppPreview() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "center center"],
  });
  const rotateX = useTransform(scrollYProgress, [0, 1], [22, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.88, 1]);
  const y = useTransform(scrollYProgress, [0, 1], [90, 0]);
  const opacity = useTransform(scrollYProgress, [0, 0.35], [0, 1]);

  return (
    <div ref={ref} className="relative" style={{ perspective: "1200px" }}>
      <FloatingBadges />
      <motion.div
        style={{ rotateX, scale, y, opacity, transformStyle: "preserve-3d" }}
        className="relative overflow-hidden rounded-xl border border-border bg-background shadow-xl"
      >
        {/* window chrome */}
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-muted" />
          <span className="h-2.5 w-2.5 rounded-full bg-muted" />
          <span className="h-2.5 w-2.5 rounded-full bg-muted" />
          <div className="ml-3 flex items-center gap-2 rounded-md bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-tertiary)]">
            <span className="h-1 w-1 rounded-full bg-[color:var(--success)]" />
            thinkboard.app / q4-launch
          </div>
        </div>
        <div className="grid min-h-[720px] grid-cols-1 md:grid-cols-[200px_1fr_260px]">
          {/* sidebar */}
          <aside className="hidden border-r border-border bg-[var(--sidebar)] p-3 text-[12px] md:block">
            <div className="mb-2 px-2 text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">
              Workspace
            </div>
            {[
              ["Q4 Launch", true],
              ["Onboarding v2", false],
              ["Growth ideas", false],
              ["Platform vision", false],
            ].map(([name, active]) => (
              <div
                key={name as string}
                className={`mb-0.5 flex items-center gap-2 rounded-md px-2 py-1.5 ${
                  active
                    ? "bg-[var(--surface-hover)] text-foreground"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    active ? "bg-primary" : "bg-border-strong"
                  }`}
                />
                {name}
              </div>
            ))}
          </aside>

          {/* canvas — dot grid keeps the grid motif */}
          <div className="relative overflow-hidden">
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  "radial-gradient(circle at center, color-mix(in oklab, var(--foreground) 9%, transparent) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            />
            <div className="relative grid h-full grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  t: "Research",
                  s: "done",
                  c: "bg-[color:var(--success)]",
                  items: ["12 user interviews", "Jobs-to-be-done map", "Competitive teardown"],
                  meta: "AL · 3d",
                },
                {
                  t: "Prototype",
                  s: "in progress",
                  c: "bg-[color:var(--warning)]",
                  items: ["Board canvas v3", "Node grouping", "Realtime cursors"],
                  meta: "MK · today",
                  progress: 62,
                },
                {
                  t: "Beta",
                  s: "planned",
                  c: "bg-border-strong",
                  items: ["Invite 25 teams", "Feedback loop", "NPS baseline"],
                  meta: "Nov 14",
                },
                {
                  t: "Auth flow",
                  s: "done",
                  c: "bg-[color:var(--success)]",
                  items: ["SSO · Google", "Magic link", "Session refresh"],
                  meta: "JS · 1w",
                },
                {
                  t: "AI copilot",
                  s: "in progress",
                  c: "bg-[color:var(--warning)]",
                  items: ["Context memory", "Node generation", "Inline rewrites"],
                  meta: "MK · today",
                  progress: 40,
                },
                {
                  t: "GA launch",
                  s: "blocked",
                  c: "bg-[color:var(--destructive)]",
                  items: ["Pricing page", "Docs polish", "Status page"],
                  meta: "waiting on legal",
                },
              ].map((n, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-80px" }}
                  transition={{ delay: i * 0.06, duration: 0.4, ease: "easeOut" }}
                  whileHover={{
                    y: -6,
                    transition: { type: "spring", stiffness: 320, damping: 22 },
                  }}
                  className="cursor-pointer rounded-lg border border-border bg-surface p-3 shadow-sm transition-[box-shadow,border-color] duration-300 hover:border-border-strong hover:shadow-xl"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px] font-medium">
                    <div className="flex items-center gap-2">
                      <span className={`h-1.5 w-1.5 rounded-full ${n.c}`} />
                      {n.t}
                    </div>
                    <span className="text-[9px] uppercase tracking-wider text-[var(--text-tertiary)]">
                      {n.s}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {n.items.map((it) => (
                      <li
                        key={it}
                        className="flex items-start gap-1.5 text-[10px] text-[var(--text-secondary)]"
                      >
                        <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-border-strong" />
                        {it}
                      </li>
                    ))}
                  </ul>
                  {typeof n.progress === "number" && (
                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${n.progress}%` }}
                      />
                    </div>
                  )}
                  <div className="mt-2 flex items-center justify-between text-[9px] text-[var(--text-tertiary)]">
                    <span>{n.meta}</span>
                    <div className="flex -space-x-1">
                      {["#f5b8a1", "#c9d8b6", "#a7c5eb"].slice(0, (i % 3) + 1).map((bg, k) => (
                        <span
                          key={k}
                          className="h-3.5 w-3.5 rounded-full border border-surface"
                          style={{ background: bg }}
                        />
                      ))}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* AI panel */}
          <aside className="hidden border-l border-border bg-[var(--surface-subtle)] p-4 md:block">
            <div className="mb-3 flex items-center gap-2 text-[12px] font-medium">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Sparkles className="h-3 w-3" />
              </span>
              Copilot
            </div>
            <div className="space-y-2 text-[11px]">
              <div className="rounded-lg bg-surface p-2.5 text-[var(--text-secondary)]">
                Generate a 6-week onboarding roadmap for a B2B SaaS.
              </div>
              <div className="rounded-lg border border-border bg-surface p-2.5">
                <div className="mb-1.5 flex items-center gap-1 text-[10px] text-primary">
                  <Sparkles className="h-2.5 w-2.5" /> Generated 6 nodes
                </div>
                <div className="space-y-1 text-[var(--text-secondary)]">
                  <div>• W1 — Discovery interviews</div>
                  <div>• W2 — Wireframe activation</div>
                  <div>• W3 — Prototype flows</div>
                  <div className="text-[var(--text-tertiary)]">• W4 — Beta w/ 5 accounts</div>
                  <div className="text-[var(--text-tertiary)]">• W5 — Metrics + iterate</div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 text-[var(--text-tertiary)]">
                <Sparkles className="h-3 w-3" />
                Ask anything…
              </div>
            </div>
          </aside>
        </div>
      </motion.div>
    </div>
  );
}

function FloatingBadges() {
  return (
    <>
      <motion.div
        aria-hidden
        initial={{ opacity: 0, y: 8 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ delay: 0.6, duration: 0.5 }}
        className="pointer-events-none absolute -left-2 top-16 z-20 hidden md:block"
      >
        <motion.span
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/90 px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] shadow-lg backdrop-blur"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--success)]" />
          Synced · 2s ago
        </motion.span>
      </motion.div>

      <motion.div
        aria-hidden
        initial={{ opacity: 0, y: 8 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ delay: 0.8, duration: 0.5 }}
        className="pointer-events-none absolute right-6 top-36 z-20 hidden md:block"
      >
        <motion.span
          animate={{ y: [0, 7, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] shadow-lg backdrop-blur"
        >
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles className="h-2.5 w-2.5" />
          </span>
          Copilot suggested 3 nodes
        </motion.span>
      </motion.div>
    </>
  );
}

/* ————————————— STATS (grid with dividers) ————————————— */
function Stats() {
  const stats = [
    { v: "12k+", l: "Teams shipping" },
    { v: "2M+", l: "Nodes created" },
    { v: "40%", l: "Faster planning" },
    { v: "99.9%", l: "Uptime" },
  ];
  return (
    <section className="border-b border-border bg-[var(--surface-subtle)]">
      <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-border md:grid-cols-4 [&>*]:border-t [&>*]:border-border md:[&>*]:border-t-0">
        {stats.map((s) => (
          <div key={s.l} className="px-6 py-8 text-center">
            <div className="text-3xl font-semibold tracking-tight">{s.v}</div>
            <div className="mt-1 text-[12px] uppercase tracking-[0.14em] text-[var(--text-tertiary)]">
              {s.l}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ————————————— LOGOS (static grid) ————————————— */
function Logos() {
  const brands = ["Linear", "Notion", "Vercel", "Framer", "Loom", "Stripe", "Figma", "Raycast"];
  return (
    <section className="border-b border-border py-12">
      <div className="mx-auto max-w-6xl px-6">
        <p className="text-center text-[11px] uppercase tracking-[0.22em] text-[var(--text-tertiary)]">
          Trusted by fast-moving teams
        </p>
        <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4 md:grid-cols-8">
          {brands.map((b) => (
            <div
              key={b}
              className="flex items-center justify-center bg-background px-4 py-6 text-[16px] font-semibold tracking-tight text-[var(--text-tertiary)] transition hover:text-foreground"
            >
              {b}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ————————————— BENTO GRID ————————————— */
function Bento() {
  return (
    <section id="product" className="border-b border-border py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-[11px] uppercase tracking-[0.22em] text-primary">The product</span>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight md:text-5xl">
            Everything to go from{" "}
            <span className="text-[var(--text-secondary)]">idea → shipped.</span>
          </h2>
        </div>

        {/* bento: gap-px on a bordered container gives crisp grid lines */}
        <div className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-3 md:grid-rows-2">
          <BentoCell
            className="md:col-span-2"
            icon={Sparkles}
            title="AI Copilot that understands your context"
            desc="Ask it to expand a node, find gaps, or generate a full roadmap. Every action is previewed and undoable."
          >
            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              {["Generate roadmap", "Expand any node", "Find dependencies"].map((t) => (
                <div
                  key={t}
                  className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-[12px] text-[var(--text-secondary)]"
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-primary" /> {t}
                </div>
              ))}
            </div>
          </BentoCell>

          <BentoCell
            icon={Zap}
            title="Real-time collab"
            desc="Multi-cursor, presence, comments. Feels instant, everywhere."
          />

          <BentoCell
            icon={Layers}
            title="Three views, one truth"
            desc="Canvas, roadmap, docs — always in sync."
          />

          <BentoCell
            className="md:col-span-2"
            icon={GitBranch}
            title="Structured data behind every shape"
            desc="Status, owner, dates, dependencies. Your canvas is a real database — query it, filter it, export it."
          >
            <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {["status", "owner", "dates", "deps", "priority", "labels"].map((t) => (
                <div
                  key={t}
                  className="rounded-md border border-border bg-background px-2.5 py-1.5 text-center font-mono text-[11px] text-[var(--text-secondary)]"
                >
                  {t}
                </div>
              ))}
            </div>
          </BentoCell>
        </div>

        {/* secondary feature grid */}
        <div className="mt-4 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Lock, t: "Security & SSO", d: "SAML, audit logs, granular access." },
            { icon: Plug, t: "Integrations", d: "Slack, GitHub, Jira, Figma, Linear." },
            { icon: Smartphone, t: "Mobile apps", d: "Capture ideas on iOS & Android." },
            { icon: BarChart3, t: "Insights", d: "Track progress and spot blockers." },
            { icon: FolderKanban, t: "Templates", d: "Roadmaps, retros, launch plans." },
            { icon: Shield, t: "SOC 2 ready", d: "Enterprise-grade security." },
            { icon: Command, t: "Keyboard-first", d: "Ship without touching a mouse." },
            { icon: GitBranch, t: "Version history", d: "Branch, review, merge." },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="bg-background p-5">
              <Icon className="mb-3 h-4 w-4 text-primary" />
              <div className="text-[14px] font-semibold tracking-tight">{t}</div>
              <div className="mt-1 text-[13px] text-[var(--text-secondary)]">{d}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function BentoCell({
  icon: Icon,
  title,
  desc,
  children,
  className = "",
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`group bg-background p-6 transition hover:bg-[var(--surface-subtle)] ${className}`}
    >
      <div className="mb-4 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
        <Icon className="h-4 w-4" />
      </div>
      <h3 className="text-[17px] font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-[14px] text-[var(--text-secondary)]">{desc}</p>
      {children}
    </div>
  );
}

/* ————————————— WORKFLOW ————————————— */
function Workflow() {
  const steps = [
    {
      n: "01",
      t: "Dump your ideas",
      d: "Sketch, paste, or import. Thinkboard organizes without judgment.",
    },
    {
      n: "02",
      t: "Ask AI to structure it",
      d: "Copilot turns chaos into a roadmap with owners, dates, and dependencies.",
    },
    {
      n: "03",
      t: "Ship, together",
      d: "Real-time collab. Comments. Version history. Ready when your team is.",
    },
  ];
  return (
    <section id="workflow" className="border-b border-border py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-[11px] uppercase tracking-[0.22em] text-primary">How it works</span>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight md:text-5xl">
            Three steps. <span className="text-[var(--text-secondary)]">Zero busywork.</span>
          </h2>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-3">
          {steps.map((s) => (
            <div key={s.n} className="bg-background p-8">
              <div className="mb-6 font-mono text-[12px] text-primary">{s.n}</div>
              <h3 className="text-[18px] font-semibold tracking-tight">{s.t}</h3>
              <p className="mt-2 text-[14px] text-[var(--text-secondary)]">{s.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ————————————— TESTIMONIALS (grid) ————————————— */
const TESTIMONIALS = [
  {
    quote:
      "Thinkboard replaced 3 tools for our product team. The AI copilot writes better PRDs than our PM (sorry Jake).",
    name: "Ana Rodriguez",
    title: "Head of Product, Vercel",
  },
  {
    quote:
      "Finally a canvas that isn't just pretty. Every node is real data. Every doc links back. It just clicks.",
    name: "Marcus Chen",
    title: "Founder, Slate",
  },
  {
    quote:
      "I generated a full 6-week roadmap from one prompt. Then edited it. Then shipped it. Wild.",
    name: "Priya Shah",
    title: "Staff Eng, Linear",
  },
  {
    quote: "The keyboard shortcuts alone are worth it. I haven't touched my mouse in 2 hours.",
    name: "Leo Fischer",
    title: "Design Lead, Framer",
  },
  {
    quote:
      "We migrated our entire Notion + Figjam workflow in a weekend. Team is 2x faster in standups.",
    name: "Sara Kim",
    title: "COO, Northwind",
  },
  {
    quote:
      "The AI doesn't hallucinate roadmaps. It cites the exact note I wrote 3 weeks ago. Chef's kiss.",
    name: "Nadia Patel",
    title: "Founder, Kernel",
  },
];

function Testimonials() {
  return (
    <section className="border-b border-border py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-[11px] uppercase tracking-[0.22em] text-primary">
            Loved on the internet
          </span>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight md:text-5xl">
            What teams are{" "}
            <span className="font-display italic text-[var(--text-secondary)]">saying.</span>
          </h2>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <figure
              key={t.name}
              className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-6"
            >
              <blockquote className="text-[14px] leading-relaxed text-foreground">
                “{t.quote}”
              </blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-[12px] font-semibold text-primary">
                  {t.name.charAt(0)}
                </span>
                <span className="text-[12px]">
                  <span className="block font-medium text-foreground">{t.name}</span>
                  <span className="text-[var(--text-tertiary)]">{t.title}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ————————————— PRICING ————————————— */
function Pricing() {
  const tiers = [
    {
      name: "Free",
      price: "$0",
      desc: "Everything to get started.",
      features: ["Unlimited canvases", "Up to 3 members", "Basic AI copilot"],
      cta: "Start free",
      highlight: false,
    },
    {
      name: "Pro",
      price: "$12",
      desc: "For growing teams that ship.",
      features: ["Unlimited members", "Advanced AI copilot", "Version history", "Priority support"],
      cta: "Start free trial",
      highlight: true,
    },
    {
      name: "Enterprise",
      price: "Custom",
      desc: "Security, SSO, and scale.",
      features: ["SSO / SAML", "SOC 2 report", "Dedicated success", "Custom SLAs"],
      cta: "Talk to sales",
      highlight: false,
    },
  ];
  return (
    <section id="pricing" className="border-b border-border bg-[var(--surface-subtle)] py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-[11px] uppercase tracking-[0.22em] text-primary">Pricing</span>
          <h2 className="mt-3 text-balance text-4xl font-semibold tracking-tight md:text-5xl">
            Simple pricing. <span className="text-[var(--text-secondary)]">Serious value.</span>
          </h2>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-3">
          {tiers.map((t) => (
            <div
              key={t.name}
              className={`relative flex flex-col rounded-2xl border bg-surface p-6 ${
                t.highlight ? "border-primary" : "border-border"
              }`}
            >
              {t.highlight && (
                <span className="absolute -top-2.5 left-6 rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-primary-foreground">
                  Most popular
                </span>
              )}
              <div className="text-[13px] text-[var(--text-secondary)]">{t.name}</div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-semibold tracking-tight">{t.price}</span>
                {t.price !== "Custom" && (
                  <span className="text-[13px] text-[var(--text-tertiary)]">/user/mo</span>
                )}
              </div>
              <p className="mt-2 text-[13px] text-[var(--text-secondary)]">{t.desc}</p>
              <ul className="mt-6 flex-1 space-y-2.5 text-[13px]">
                {t.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <Check className="h-3.5 w-3.5 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                to="/sign-up/$"
                params={{ _splat: "" }}
                className={`mt-7 inline-flex w-full items-center justify-center gap-1.5 rounded-md px-4 py-2.5 text-[13px] font-medium transition ${
                  t.highlight
                    ? "bg-foreground text-background hover:opacity-90"
                    : "border border-border bg-background text-foreground hover:bg-[var(--surface-hover)]"
                }`}
              >
                {t.cta} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ————————————— FOOTER ————————————— */
function Footer() {
  return (
    <footer className="py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 text-[12px] text-[var(--text-tertiary)] md:flex-row">
        <div className="flex items-center gap-2">
          <Logo />
          <span>© {new Date().getFullYear()} Thinkboard</span>
        </div>
        <div>Built for teams who ship.</div>
      </div>
    </footer>
  );
}
