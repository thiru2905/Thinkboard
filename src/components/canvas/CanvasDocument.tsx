import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Cloud,
  CloudOff,
  Download,
  Loader2,
  Shapes,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { CanvasEditor } from "./CanvasEditor";
import { useCanvasScene } from "./useCanvasScene";
import type { CanvasElement, SaveStatus } from "@/lib/canvas/types";
import type { ExportFormat } from "@/lib/canvas/export";
import { registerCopilotDoc, type CopilotDocApi } from "@/lib/copilot-bridge";
import {
  CANVAS_ICONS,
  ICON_CATEGORIES,
  iconToDataUrl,
  loadAllIcons,
  type CanvasIcon,
} from "@/lib/canvas/iconLibrary";

export function CanvasDocument({
  documentId,
  workspaceId,
  name,
}: {
  documentId: string;
  workspaceId: string;
  name: string;
}) {
  const canvas = useCanvasScene({ documentId, workspaceId });

  // Let the Copilot chat build/update diagrams on this canvas.
  // Keep live refs so the registered handlers always call the latest closures.
  const syncDiagramRef = useRef(canvas.syncDiagram);
  syncDiagramRef.current = canvas.syncDiagram;
  const insertArchitectureRef = useRef(canvas.insertArchitecture);
  insertArchitectureRef.current = canvas.insertArchitecture;
  const describeSceneRef = useRef(canvas.describeScene);
  describeSceneRef.current = canvas.describeScene;
  useEffect(() => {
    const api: CopilotDocApi = {
      kind: "canvas",
      summarize: () => describeSceneRef.current(),
      apply: async (action) => {
        if (action.target !== "canvas") throw new Error("That change doesn't apply to a canvas.");

        // Preferred path: a structured, icon-based system-design diagram.
        if (action.nodes && action.nodes.length > 0) {
          const { count, replaced } = await insertArchitectureRef.current({
            title: action.title,
            nodes: action.nodes,
            edges: action.edges ?? [],
          });
          return replaced
            ? `Updated the architecture diagram (${count} shapes).`
            : `Drew an architecture diagram (${count} shapes) with icons.`;
        }

        // Fallback: a Mermaid flowchart/sequence diagram.
        if (!action.mermaid) throw new Error("That diagram had nothing to draw.");
        const [{ parseMermaidToExcalidraw }, { convertToExcalidrawElements }] = await Promise.all([
          import("@excalidraw/mermaid-to-excalidraw"),
          import("@excalidraw/excalidraw"),
        ]);
        let parsed: { elements: unknown };
        try {
          parsed = await parseMermaidToExcalidraw(action.mermaid);
        } catch {
          throw new Error("Couldn't parse that diagram — try describing it a different way.");
        }
        const els = convertToExcalidrawElements(
          parsed.elements as never,
        ) as unknown as CanvasElement[];
        if (els.length === 0) throw new Error("That produced an empty diagram.");
        // Replaces the Copilot's previous diagram in place so the canvas stays
        // one consistent, evolving diagram (user shapes/icons are preserved).
        const { count, replaced } = syncDiagramRef.current(els);
        return replaced
          ? `Updated the canvas diagram (${count} shapes).`
          : `Added a diagram (${count} shapes) to the canvas.`;
      },
    };
    return registerCopilotDoc(api);
  }, [documentId]);

  if (canvas.isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-[var(--text-tertiary)]">
        Loading canvas…
      </div>
    );
  }

  if (canvas.error) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-destructive">
        Couldn't load this canvas.
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <SaveIndicator status={canvas.status} />
        <div className="flex items-center gap-2">
          <IconPalette
            onInsert={async (icon) => {
              try {
                await canvas.insertIcon(icon);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Couldn't add that icon.");
              }
            }}
          />
          <ExportMenu
            onExport={(format, transparent) => canvas.exportScene(format, { transparent, name })}
          />
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <CanvasEditor
          initialElements={canvas.initialElements}
          initialAppState={canvas.initialAppState}
          initialFiles={canvas.initialFiles}
          onApiReady={canvas.onApiReady}
          onChange={canvas.onChange}
        />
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

function IconPalette({ onInsert }: { onInsert: (icon: CanvasIcon) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [library, setLibrary] = useState<CanvasIcon[] | null>(null);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  // Lazily pull in the full icon set (~3,400 brands) the first time we open.
  useEffect(() => {
    if (!open || library || loading) return;
    setLoading(true);
    loadAllIcons()
      .then(setLibrary)
      .catch(() => setLibrary(CANVAS_ICONS))
      .finally(() => setLoading(false));
  }, [open, library, loading]);

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;

  // Default (no query): curated categorized view — instant, no full load needed.
  const groups = useMemo(
    () =>
      ICON_CATEGORIES.map((cat) => ({
        category: cat,
        icons: CANVAS_ICONS.filter((i) => i.category === cat),
      })).filter((g) => g.icons.length > 0),
    [],
  );

  // Search: across the full library (falls back to curated until it loads).
  const results = useMemo(() => {
    if (!searching) return [];
    const source = library ?? CANVAS_ICONS;
    const out: CanvasIcon[] = [];
    for (const ic of source) {
      if (ic.label.toLowerCase().includes(q) || ic.keywords.includes(q)) {
        out.push(ic);
        if (out.length >= 180) break;
      }
    }
    return out;
  }, [q, searching, library]);

  const renderIcon = (icon: CanvasIcon) => (
    <button
      key={icon.id}
      type="button"
      title={icon.label}
      onClick={() => {
        onInsert(icon);
        setOpen(false);
      }}
      className="flex flex-col items-center gap-1 rounded-md border border-transparent p-1.5 hover:border-border hover:bg-[var(--surface-hover)]"
    >
      <img src={iconToDataUrl(icon.svg)} alt={icon.label} className="h-8 w-8" draggable={false} />
      <span className="w-full truncate text-center text-[10px] text-[var(--text-secondary)]">
        {icon.label}
      </span>
    </button>
  );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)]"
      >
        <Shapes className="h-3.5 w-3.5" />
        Icons
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-80 rounded-lg border border-border bg-popover shadow-lg">
          <div className="border-b border-border p-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                loading ? "Loading icon library…" : "Search 3,400+ icons — AWS, Figma, Redis…"
              }
              className="w-full rounded-md border border-input bg-surface px-2.5 py-1.5 text-[12px] outline-none focus:border-ring"
            />
          </div>
          <div className="max-h-[380px] overflow-y-auto p-2">
            {searching ? (
              results.length === 0 ? (
                <div className="py-8 text-center text-[12px] text-[var(--text-tertiary)]">
                  {loading ? "Loading icon library…" : `No icons match “${query}”.`}
                </div>
              ) : (
                <>
                  <div className="mb-1.5 px-1 text-[10px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                    {results.length}
                    {results.length >= 180 ? "+" : ""} result{results.length === 1 ? "" : "s"}
                    {loading ? " (loading more…)" : ""}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">{results.map(renderIcon)}</div>
                </>
              )
            ) : (
              groups.map((g) => (
                <div key={g.category} className="mb-3 last:mb-0">
                  <div className="mb-1.5 px-1 text-[10px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                    {g.category}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">{g.icons.map(renderIcon)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ExportMenu({
  onExport,
}: {
  onExport: (format: ExportFormat, transparent: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [transparent, setTransparent] = useState(false);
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
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[12px] font-medium hover:bg-[var(--surface-hover)]"
      >
        <Download className="h-3.5 w-3.5" />
        Export
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-52 rounded-lg border border-border bg-popover p-1 shadow-lg">
          {(
            [
              ["png", "PNG image"],
              ["svg", "SVG vector"],
              ["json", "Excalidraw JSON"],
            ] as const
          ).map(([format, label]) => (
            <button
              key={format}
              type="button"
              onClick={() => {
                onExport(format, transparent);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--surface-hover)]"
            >
              {label}
              <span className="font-mono text-[10px] uppercase text-[var(--text-tertiary)]">
                .{format === "json" ? "excalidraw" : format}
              </span>
            </button>
          ))}
          <label className="mt-1 flex items-center gap-2 border-t border-border px-2.5 py-2 text-[12px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={transparent}
              onChange={(e) => setTransparent(e.target.checked)}
              className="h-3.5 w-3.5 accent-[color:var(--primary)]"
            />
            Transparent background
          </label>
        </div>
      )}
    </div>
  );
}
