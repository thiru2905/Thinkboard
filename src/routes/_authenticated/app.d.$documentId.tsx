import { createFileRoute, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CanvasDocument } from "@/components/canvas/CanvasDocument";
import { RoadmapDocument } from "@/components/roadmap/RoadmapDocument";
import { PageDocument } from "@/components/docs/PageDocument";
import { Copilot } from "@/components/app/Copilot";
import { SharePanel } from "@/components/sharing/SharePanel";
import { Boxes, FileText, Map as MapIcon, Layers, Sparkles, Share2 } from "lucide-react";

type Doc = {
  id: string;
  name: string;
  type: "canvas" | "roadmap" | "page" | "hybrid";
  project_id: string;
  workspace_id: string;
  updated_at: string;
};

export const Route = createFileRoute("/_authenticated/app/d/$documentId")({
  head: () => ({
    meta: [{ title: "Document — Thinkboard" }, { name: "robots", content: "noindex" }],
  }),
  component: DocumentPage,
});

function DocumentPage() {
  const { documentId } = Route.useParams();
  const docQuery = useQuery({
    queryKey: ["document", documentId],
    queryFn: async (): Promise<Doc> => {
      const { data, error } = await supabase
        .from("documents")
        .select("id, name, type, project_id, workspace_id, updated_at")
        .eq("id", documentId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return data as Doc;
    },
  });

  return (
    <AppShell activeDocumentId={documentId}>
      {docQuery.isLoading ? (
        <div className="flex flex-1 items-center justify-center text-sm text-[var(--text-tertiary)]">
          Loading…
        </div>
      ) : docQuery.error ? (
        <div className="flex flex-1 items-center justify-center text-sm text-destructive">
          Couldn't load document.
        </div>
      ) : docQuery.data ? (
        <DocumentView doc={docQuery.data} />
      ) : null}
    </AppShell>
  );
}

function DocumentView({ doc }: { doc: Doc }) {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-5">
        <DocIcon type={doc.type} />
        <h1 className="text-sm font-medium">{doc.name}</h1>
        <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs uppercase tracking-wide text-[var(--text-tertiary)]">
          {doc.type}
        </span>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-xs text-[var(--text-tertiary)] sm:inline">
            Updated {new Date(doc.updated_at).toLocaleString()}
          </span>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-border-strong hover:text-foreground"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
          <button
            type="button"
            onClick={() => setCopilotOpen((v) => !v)}
            aria-pressed={copilotOpen}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              copilotOpen
                ? "border-primary bg-primary-soft text-primary"
                : "border-border text-[var(--text-secondary)] hover:border-border-strong hover:text-foreground"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Copilot
          </button>
        </div>
      </header>
      {shareOpen && (
        <SharePanel
          documentId={doc.id}
          workspaceId={doc.workspace_id}
          projectId={doc.project_id}
          name={doc.name}
          onClose={() => setShareOpen(false)}
        />
      )}
      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {doc.type === "canvas" || doc.type === "hybrid" ? (
            <CanvasDocument documentId={doc.id} workspaceId={doc.workspace_id} name={doc.name} />
          ) : doc.type === "roadmap" ? (
            <RoadmapDocument documentId={doc.id} workspaceId={doc.workspace_id} name={doc.name} />
          ) : doc.type === "page" ? (
            <PageDocument
              documentId={doc.id}
              workspaceId={doc.workspace_id}
              projectId={doc.project_id}
              name={doc.name}
            />
          ) : (
            <ComingSoonView type={doc.type} />
          )}
        </div>
        {copilotOpen && (
          <Copilot
            context={`Document: "${doc.name}" (type: ${doc.type}).`}
            onClose={() => setCopilotOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

function DocIcon({ type }: { type: Doc["type"] }) {
  const cls = "h-4 w-4 text-[var(--text-tertiary)]";
  if (type === "canvas") return <Boxes className={cls} />;
  if (type === "roadmap") return <MapIcon className={cls} />;
  if (type === "page") return <FileText className={cls} />;
  return <Layers className={cls} />;
}

function ComingSoonView({ type }: { type: Doc["type"] }) {
  const copy: Record<Doc["type"], { title: string; desc: string }> = {
    canvas: {
      title: "Canvas editor coming next",
      desc: "This document will host the Excalidraw-based infinite canvas — shapes, arrows, freehand, frames, autosave, and PNG/SVG/JSON export.",
    },
    roadmap: {
      title: "Roadmap editor coming next",
      desc: "This document will host the structured roadmap view — typed nodes, dependencies, status, owners, and outline/table views over the same data.",
    },
    page: {
      title: "Page editor coming next",
      desc: "A block-based writer for specs and PRDs, with embeds for canvas frames and roadmap nodes.",
    },
    hybrid: {
      title: "Hybrid document coming next",
      desc: "Canvas + roadmap + doc, linked by shared IDs. Every canvas shape backed by a real record.",
    },
  };
  const c = copy[type];
  return (
    <div className="flex h-full items-center justify-center bg-[var(--surface-subtle)] px-6">
      <div className="max-w-md rounded-xl border border-border bg-surface p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Layers className="h-5 w-5" />
        </div>
        <h2 className="text-lg font-semibold">{c.title}</h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">{c.desc}</p>
        <p className="mt-5 text-xs text-[var(--text-tertiary)]">
          The document is saved and ready — the editor lands in the next update.
        </p>
      </div>
    </div>
  );
}
