import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/tanstack-react-start";
import { toast } from "sonner";
import {
  Check,
  Cloud,
  CloudOff,
  Loader2,
  TriangleAlert,
  History,
  Download,
  Sparkles,
  ChevronDown,
  X,
  Upload,
  FileUp,
  ClipboardPaste,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { SaveStatus } from "@/lib/canvas/types";
import { usePageContent } from "./usePageContent";
import type { PageEditorApi } from "./PageEditor";
import { summarizeDocument, docWrite } from "@/lib/docs/ai";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { registerCopilotDoc, type CopilotDocApi } from "@/lib/copilot-bridge";

const PageEditor = lazy(() => import("./PageEditor"));

function useIsDark() {
  const [dark, setDark] = useState(
    () => typeof document !== "undefined" && document.documentElement.classList.contains("dark"),
  );
  useEffect(() => {
    const el = document.documentElement;
    const obs = new MutationObserver(() => setDark(el.classList.contains("dark")));
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

export function PageDocument({
  documentId,
  workspaceId,
  projectId,
  name,
}: {
  documentId: string;
  workspaceId: string;
  projectId: string;
  name: string;
}) {
  const page = usePageContent({ documentId, workspaceId });
  const isDark = useIsDark();
  const [mounted, setMounted] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const apiRef = useRef<PageEditorApi | null>(null);
  useEffect(() => setMounted(true), []);

  // Let the Copilot chat write into this page (append / rewrite).
  const flushRef = useRef(page.flush);
  flushRef.current = page.flush;
  useEffect(() => {
    const api: CopilotDocApi = {
      kind: "page",
      summarize: async () => {
        const ed = apiRef.current;
        if (!ed) return "";
        try {
          const md = await ed.toMarkdown();
          // The model needs the real text to produce exact `find` strings for
          // targeted edits. Keep this within the Copilot docSummary limit (8000)
          // so the request never trips server-side validation.
          return md.length > 7900 ? `${md.slice(0, 7900)}\n…(truncated)` : md;
        } catch {
          return "";
        }
      },
      apply: async (action) => {
        const ed = apiRef.current;
        if (!ed) throw new Error("The editor isn't ready yet.");
        if (action.target !== "doc") throw new Error("That change doesn't apply to a page.");
        if (action.mode === "edit") {
          const n = ed.applyEdits(action.edits ?? []);
          if (n === 0) {
            throw new Error("I couldn't find that exact text in the page to change.");
          }
          flushRef.current();
          return `Updated ${n} section${n === 1 ? "" : "s"} in the page.`;
        }
        const replace = action.mode === "replace";
        await ed.importMarkdown(action.markdown ?? "", replace);
        flushRef.current();
        return replace ? "Rewrote the page." : "Added the content to your page.";
      },
    };
    return registerCopilotDoc(api);
  }, []);

  if (page.isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-[var(--text-tertiary)]">
        Loading page…
      </div>
    );
  }
  if (page.error) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-destructive">
        Couldn't load this page.
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-border px-4 py-2">
        <SaveIndicator status={page.status} />
        <div className="ml-auto flex items-center gap-1.5">
          <SnapshotMenu
            documentId={documentId}
            workspaceId={workspaceId}
            apiRef={apiRef}
            onFlush={page.flush}
          />
          <ImportMenu apiRef={apiRef} onFlush={page.flush} />
          <AiMenu documentId={documentId} workspaceId={workspaceId} apiRef={apiRef} />
          <ExportMenu name={name} apiRef={apiRef} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {mounted ? (
          <ErrorBoundary
            key={editorKey}
            fallback={(error, reset) => (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
                <p className="text-sm font-medium text-foreground">The editor hit a snag.</p>
                <p className="max-w-md text-xs text-[var(--text-tertiary)]">{error.message}</p>
                <button
                  type="button"
                  onClick={() => {
                    reset();
                    setEditorKey((k) => k + 1);
                  }}
                  className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
                >
                  Reload editor
                </button>
              </div>
            )}
          >
            <Suspense
              fallback={
                <div className="p-8 text-sm text-[var(--text-tertiary)]">Loading editor…</div>
              }
            >
              <PageEditor
                initialContent={page.initialContent}
                projectId={projectId}
                workspaceId={workspaceId}
                isDark={isDark}
                onChange={page.onChange}
                onReady={(api) => (apiRef.current = api)}
              />
            </Suspense>
          </ErrorBoundary>
        ) : (
          <div className="p-8 text-sm text-[var(--text-tertiary)]">Loading editor…</div>
        )}
      </div>
    </div>
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  const map: Record<SaveStatus, { label: string; icon: React.ReactNode; className: string }> = {
    idle: {
      label: "All changes saved",
      icon: <Cloud className="h-3.5 w-3.5" />,
      className: "text-[var(--text-tertiary)]",
    },
    saving: {
      label: "Saving…",
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
      className: "text-[var(--text-secondary)]",
    },
    saved: {
      label: "Saved",
      icon: <Check className="h-3.5 w-3.5" />,
      className: "text-[color:var(--success)]",
    },
    offline: {
      label: "Offline — will retry",
      icon: <CloudOff className="h-3.5 w-3.5" />,
      className: "text-[color:var(--warning)]",
    },
    error: {
      label: "Save failed — retrying",
      icon: <TriangleAlert className="h-3.5 w-3.5" />,
      className: "text-destructive",
    },
  };
  const s = map[status];
  return (
    <div className={`inline-flex items-center gap-1.5 text-[12px] ${s.className}`}>
      {s.icon}
      {s.label}
    </div>
  );
}

function Dropdown({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-[12px] font-medium hover:bg-[var(--surface-hover)]"
      >
        {icon}
        {label}
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1 w-56 rounded-lg border border-border bg-popover p-1 shadow-lg">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function SnapshotMenu({
  documentId,
  workspaceId,
  apiRef,
  onFlush,
}: {
  documentId: string;
  workspaceId: string;
  apiRef: React.MutableRefObject<PageEditorApi | null>;
  onFlush: () => void;
}) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const snaps = useQuery({
    queryKey: ["page-snapshots", documentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("page_snapshots")
        .select("id, label, created_at")
        .eq("document_id", documentId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      if (!apiRef.current || !userId) throw new Error("Editor not ready.");
      const blocks = apiRef.current.getBlocks();
      const { error } = await supabase.from("page_snapshots").insert({
        document_id: documentId,
        workspace_id: workspaceId,
        content_json: blocks as unknown as Json,
        label: new Date().toLocaleString(),
        created_by: userId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["page-snapshots", documentId] });
      toast.success("Snapshot saved.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Snapshot failed"),
  });

  const restore = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from("page_snapshots")
        .select("content_json")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data?.content_json as unknown[] | null;
    },
    onSuccess: (blocks) => {
      if (blocks && apiRef.current) {
        apiRef.current.replaceAll(blocks);
        onFlush();
        toast.success("Snapshot restored.");
      }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Restore failed"),
  });

  return (
    <Dropdown label="History" icon={<History className="h-3.5 w-3.5" />}>
      {(close) => (
        <div>
          <button
            type="button"
            onClick={() => {
              create.mutate();
              close();
            }}
            className="block w-full rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
          >
            Save snapshot now
          </button>
          <div className="my-1 border-t border-border" />
          <div className="max-h-56 overflow-auto">
            {snaps.data?.length ? (
              snaps.data.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    restore.mutate(s.id);
                    close();
                  }}
                  className="block w-full truncate rounded px-2.5 py-1.5 text-left text-[12px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  Restore · {s.label ?? new Date(s.created_at).toLocaleString()}
                </button>
              ))
            ) : (
              <p className="px-2.5 py-1.5 text-[12px] text-[var(--text-tertiary)]">
                No snapshots yet.
              </p>
            )}
          </div>
        </div>
      )}
    </Dropdown>
  );
}

function ExportMenu({
  name,
  apiRef,
}: {
  name: string;
  apiRef: React.MutableRefObject<PageEditorApi | null>;
}) {
  const exportMd = async () => {
    if (!apiRef.current) return;
    const md = await apiRef.current.toMarkdown();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(name || "document").replace(/[^\w.-]+/g, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const printPdf = async () => {
    if (!apiRef.current) return;
    const md = await apiRef.current.toMarkdown();
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(
      `<!doctype html><html><head><title>${name}</title><meta charset="utf-8"><style>body{font-family:ui-sans-serif,system-ui;max-width:720px;margin:40px auto;padding:0 24px;line-height:1.6;white-space:pre-wrap}</style></head><body>${md
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")}</body></html>`,
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };
  return (
    <Dropdown label="Export" icon={<Download className="h-3.5 w-3.5" />}>
      {(close) => (
        <div>
          <button
            type="button"
            onClick={() => {
              exportMd();
              close();
            }}
            className="block w-full rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
          >
            Markdown (.md)
          </button>
          <button
            type="button"
            onClick={() => {
              printPdf();
              close();
            }}
            className="block w-full rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
          >
            Print / Save as PDF
          </button>
        </div>
      )}
    </Dropdown>
  );
}

const ACCEPTED_IMPORT = ".md,.markdown,.txt,.html,.htm,.docx";

async function parseFileToBlocks(file: File, api: PageEditorApi, replace: boolean) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".docx")) {
    // Browser build avoids Node-only `fs` usage from mammoth's main entry.
    const mammoth = await import("mammoth/mammoth.browser");
    const arrayBuffer = await file.arrayBuffer();
    const { value } = await mammoth.convertToHtml({ arrayBuffer });
    await api.importHTML(value, replace);
  } else if (name.endsWith(".html") || name.endsWith(".htm")) {
    await api.importHTML(await file.text(), replace);
  } else {
    await api.importMarkdown(await file.text(), replace);
  }
}

function ImportMenu({
  apiRef,
  onFlush,
}: {
  apiRef: React.MutableRefObject<PageEditorApi | null>;
  onFlush: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [md, setMd] = useState("");
  const [busy, setBusy] = useState(false);

  const runImport = async (fn: () => Promise<void>, label: string) => {
    setBusy(true);
    try {
      await fn();
      onFlush();
      toast.success(label);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !apiRef.current) return;
    const api = apiRef.current;
    const replace = api.isEmpty();
    await runImport(
      () => parseFileToBlocks(file, api, replace),
      `Imported "${file.name}"${replace ? "" : " (appended)"}.`,
    );
  };

  const applyPaste = (replace: boolean) => {
    const text = md.trim();
    if (!text || !apiRef.current) return;
    const api = apiRef.current;
    setPasteOpen(false);
    setMd("");
    void runImport(
      () => api.importMarkdown(text, replace),
      replace ? "Document replaced from Markdown." : "Markdown appended.",
    );
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPTED_IMPORT}
        className="hidden"
        onChange={onFile}
      />
      <Dropdown label="Import" icon={<Upload className="h-3.5 w-3.5" />}>
        {(close) => (
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                close();
                fileRef.current?.click();
              }}
              className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)] disabled:opacity-50"
            >
              <FileUp className="h-3.5 w-3.5 opacity-70" />
              Upload file…
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                setMd("");
                setPasteOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
            >
              <ClipboardPaste className="h-3.5 w-3.5 opacity-70" />
              Paste Markdown…
            </button>
            <p className="px-2.5 pb-1 pt-1.5 text-[11px] leading-snug text-[var(--text-tertiary)]">
              Supports .md, .txt, .html and .docx
            </p>
          </div>
        )}
      </Dropdown>

      {pasteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setPasteOpen(false)}
        >
          <div
            className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-surface p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="mb-3 flex items-center gap-2">
              <ClipboardPaste className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Import Markdown</span>
            </div>
            <textarea
              autoFocus
              value={md}
              onChange={(e) => setMd(e.target.value)}
              rows={12}
              placeholder={"# Paste your Markdown here\n\n- Headings, lists, **bold**, `code`…"}
              className="w-full flex-1 resize-none rounded-lg border border-input bg-surface px-3 py-2.5 font-mono text-[13px] outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!md.trim()}
                onClick={() => applyPaste(false)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-[var(--surface-hover)] disabled:opacity-50"
              >
                Append
              </button>
              <button
                type="button"
                disabled={!md.trim()}
                onClick={() => applyPaste(true)}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
              >
                Replace
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function AiMenu({
  documentId,
  workspaceId,
  apiRef,
}: {
  documentId: string;
  workspaceId: string;
  apiRef: React.MutableRefObject<PageEditorApi | null>;
}) {
  const [preview, setPreview] = useState<{ title: string; markdown: string } | null>(null);
  const [askWrite, setAskWrite] = useState(false);
  const [instruction, setInstruction] = useState("");

  const summarize = useMutation({
    mutationFn: async () => {
      if (!apiRef.current) throw new Error("Editor not ready.");
      const markdown = await apiRef.current.toMarkdown();
      if (!markdown.trim()) throw new Error("The document is empty.");
      return summarizeDocument({
        data: { markdown: markdown.slice(0, 30000), workspaceId, documentId },
      });
    },
    onSuccess: (r) => setPreview({ title: "Summary", markdown: r.markdown }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Summarize failed"),
  });

  const write = useMutation({
    mutationFn: async (instruction: string) => {
      const contextMarkdown = apiRef.current ? await apiRef.current.toMarkdown() : "";
      return docWrite({
        data: {
          instruction,
          contextMarkdown: contextMarkdown.slice(0, 12000),
          workspaceId,
          documentId,
        },
      });
    },
    onSuccess: (r) => setPreview({ title: "AI draft", markdown: r.markdown }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "AI write failed"),
  });

  const insert = async () => {
    if (preview && apiRef.current) {
      await apiRef.current.insertMarkdownAfterCursor(preview.markdown);
      toast.success("Inserted. Press Ctrl/Cmd+Z to undo.");
      setPreview(null);
    }
  };

  return (
    <>
      <Dropdown label="AI" icon={<Sparkles className="h-3.5 w-3.5 text-primary" />}>
        {(close) => (
          <div>
            <button
              type="button"
              disabled={summarize.isPending}
              onClick={() => {
                summarize.mutate();
                close();
              }}
              className="block w-full rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)] disabled:opacity-50"
            >
              Summarize document
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                setInstruction("");
                setAskWrite(true);
              }}
              className="block w-full rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
            >
              Ask AI to write…
            </button>
          </div>
        )}
      </Dropdown>

      {(summarize.isPending || write.isPending) && (
        <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-tertiary)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
        </span>
      )}

      {askWrite && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setAskWrite(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-surface p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Ask AI to write</span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = instruction.trim();
                if (v) {
                  write.mutate(v);
                  setAskWrite(false);
                }
              }}
            >
              <textarea
                autoFocus
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                rows={3}
                placeholder={'e.g. "Draft a PRD outline for a mobile app"'}
                className="w-full resize-none rounded-lg border border-input bg-surface px-3 py-2.5 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
              />
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAskWrite(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!instruction.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Generate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setPreview(null)}
        >
          <div
            className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-11 items-center gap-2 border-b border-border px-4">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">{preview.title}</span>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="ml-auto rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap p-4 text-[13px] text-foreground">
              {preview.markdown}
            </div>
            <div className="flex gap-2 border-t border-border p-3">
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="flex-1 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-[var(--surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={insert}
                className="flex-1 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
              >
                Insert into doc
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
