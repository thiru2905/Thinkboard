import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/app/")({
  head: () => ({ meta: [{ title: "Home — Thinkboard" }, { name: "robots", content: "noindex" }] }),
  component: AppHome,
});

function AppHome() {
  return (
    <AppShell>
      <EmptyState />
    </AppShell>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-1 items-center justify-center px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Sparkles className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Welcome to Thinkboard</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Create your first project from the sidebar, then add a canvas, roadmap, or page.
        </p>
      </div>
    </div>
  );
}
