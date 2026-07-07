import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/app/w/$workspaceSlug")({
  head: () => ({
    meta: [{ title: "Workspace — Thinkboard" }, { name: "robots", content: "noindex" }],
  }),
  component: WorkspacePage,
});

function WorkspacePage() {
  const { workspaceSlug } = Route.useParams();
  return (
    <AppShell workspaceSlug={workspaceSlug}>
      <div className="flex flex-1 items-center justify-center px-6">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Pick a document</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Choose one from the sidebar, or hover a project to add a new canvas, roadmap, or page.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
