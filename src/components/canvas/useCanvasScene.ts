import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/tanstack-react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  cleanAppState,
  type BinaryFiles,
  type CanvasAppState,
  type CanvasElement,
  type DiagramSpec,
  type ExcalidrawApi,
  type SaveStatus,
} from "@/lib/canvas/types";
import { dedupeDomainIds } from "@/lib/canvas/domain";
import { exportCanvas, type ExportFormat } from "@/lib/canvas/export";
import { findIcon, iconToDataUrl } from "@/lib/canvas/iconLibrary";
import { buildDiagramSkeleton } from "@/lib/canvas/diagram";

const SAVE_DEBOUNCE_MS = 800;

/** Marks elements the Copilot generated, so a later update replaces them in place. */
const COPILOT_TAG = "copilotDiagram";

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const isCopilotEl = (e: CanvasElement): boolean => e.customData?.[COPILOT_TAG] === true;

/** Cheap structural signature — Excalidraw bumps element.version on real edits. */
function sceneSignature(elements: readonly CanvasElement[]): number {
  let sig = elements.length;
  for (const el of elements) sig = (sig * 33 + (el.version ?? 0)) >>> 0;
  return sig;
}

/**
 * Plain-text summary of the current scene (nodes, connections, labels) so the
 * Copilot can build on top of what's already drawn instead of starting fresh.
 * The node/edge shape doubles as valid Mermaid so the model can extend it.
 */
function describeSceneElements(elements: readonly CanvasElement[]): string {
  const live = elements.filter((e) => !e.isDeleted);
  if (live.length === 0) return "The canvas is currently empty — nothing has been drawn yet.";

  const typeOf = (e: CanvasElement) => (typeof e.type === "string" ? (e.type as string) : "");
  const textOf = (e: CanvasElement) => (typeof e.text === "string" ? (e.text as string).trim() : "");
  const containerOf = (e: CanvasElement) =>
    typeof e.containerId === "string" ? (e.containerId as string) : null;

  // Label bound to a container shape (Mermaid nodes render text this way).
  const labelFor = (id: string): string => {
    for (const t of live) {
      if (typeOf(t) === "text" && containerOf(t) === id) {
        const txt = textOf(t);
        if (txt) return txt;
      }
    }
    return "";
  };

  const nodeLabelById = new Map<string, string>();
  const nodes: string[] = [];
  for (const e of live) {
    const t = typeOf(e);
    if (t === "rectangle" || t === "ellipse" || t === "diamond") {
      const label = labelFor(e.id) || "(unlabeled)";
      nodeLabelById.set(e.id, label);
      nodes.push(label);
    }
  }

  const edges: string[] = [];
  for (const e of live) {
    const t = typeOf(e);
    if (t === "arrow" || t === "line") {
      const from = nodeLabelById.get(
        (e.startBinding as { elementId?: string } | undefined)?.elementId ?? "",
      );
      const to = nodeLabelById.get(
        (e.endBinding as { elementId?: string } | undefined)?.elementId ?? "",
      );
      if (from && to) edges.push(`${from} --> ${to}`);
    }
  }

  const boundText = new Set(
    live.filter((e) => typeOf(e) === "text" && containerOf(e)).map((e) => e.id),
  );
  const freeText: string[] = [];
  for (const e of live) {
    if (typeOf(e) === "text" && !boundText.has(e.id)) {
      const txt = textOf(e);
      if (txt) freeText.push(txt);
    }
  }
  const images = live.filter((e) => typeOf(e) === "image").length;

  const parts: string[] = [`The canvas currently has ${live.length} element(s).`];
  if (nodes.length) parts.push(`Shapes/nodes: ${nodes.join(", ")}.`);
  if (edges.length) parts.push(`Connections:\n${edges.join("\n")}`);
  if (freeText.length) parts.push(`Standalone text/icon labels: ${freeText.slice(0, 40).join(", ")}.`);
  if (images) parts.push(`${images} icon/image element(s).`);
  return parts.join("\n").slice(0, 4000);
}

export function useCanvasScene({
  documentId,
  workspaceId,
}: {
  documentId: string;
  workspaceId: string;
}) {
  const { userId } = useAuth();
  const [status, setStatus] = useState<SaveStatus>("idle");

  const apiRef = useRef<ExcalidrawApi | null>(null);
  const baseVersionRef = useRef(0);
  const lastSigRef = useRef<number | null>(null);
  const pendingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const query = useQuery({
    queryKey: ["canvas-scene", documentId],
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("canvas_scenes")
        .select("scene_json, app_state_json, files_json, version")
        .eq("document_id", documentId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (query.data) baseVersionRef.current = query.data.version ?? 0;
  }, [query.data]);

  const doSave = useCallback(async () => {
    const api = apiRef.current;
    if (!api) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      pendingRef.current = true;
      setStatus("offline");
      return;
    }

    const elements = api.getSceneElements().filter((e) => !e.isDeleted);
    const appState = cleanAppState(api.getAppState());
    const files = api.getFiles();

    setStatus("saving");
    try {
      // Conflict awareness: warn (but still last-write-wins) if the server
      // moved ahead of the version we based our edits on.
      const { data: current } = await supabase
        .from("canvas_scenes")
        .select("version")
        .eq("document_id", documentId)
        .maybeSingle();
      const serverVersion = current?.version ?? 0;
      if (serverVersion > baseVersionRef.current) {
        toast.warning("This canvas changed elsewhere — your latest edits were saved on top.");
      }
      const nextVersion = Math.max(serverVersion, baseVersionRef.current) + 1;

      const { error } = await supabase.from("canvas_scenes").upsert(
        {
          document_id: documentId,
          workspace_id: workspaceId,
          scene_json: elements as unknown as Json,
          app_state_json: appState as unknown as Json,
          files_json: files as unknown as Json,
          version: nextVersion,
          updated_by: userId ?? null,
        },
        { onConflict: "document_id" },
      );
      if (error) throw error;

      baseVersionRef.current = nextVersion;
      pendingRef.current = false;
      setStatus("saved");
    } catch {
      pendingRef.current = true;
      setStatus(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error");
    }
  }, [documentId, workspaceId, userId]);

  const flush = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    void doSave();
  }, [doSave]);

  const scheduleSave = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void doSave();
    }, SAVE_DEBOUNCE_MS);
  }, [doSave]);

  const onChange = useCallback(
    (elements: readonly CanvasElement[]) => {
      const sig = sceneSignature(elements);
      // First onChange (Excalidraw fires it on mount) establishes the baseline
      // without triggering a save.
      if (lastSigRef.current === null) {
        lastSigRef.current = sig;
        return;
      }
      if (sig === lastSigRef.current) return; // no structural change (pan/select)
      lastSigRef.current = sig;

      // Duplicating a roadmap-node/doc-embed group must mint a new domainId.
      const { elements: deduped, changed } = dedupeDomainIds(elements);
      if (changed && apiRef.current) {
        const api = apiRef.current;
        setTimeout(() => api.updateScene({ elements: deduped }), 0);
      }

      scheduleSave();
    },
    [scheduleSave],
  );

  const onApiReady = useCallback((api: ExcalidrawApi) => {
    apiRef.current = api;
  }, []);

  // Flush on tab hide / close / route change; retry a pending save on reconnect.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && pendingRef.current) flush();
    };
    const onBeforeUnload = () => {
      if (pendingRef.current) flush();
    };
    const onOnline = () => {
      if (pendingRef.current) flush();
    };
    const onOffline = () => setStatus("offline");

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if (pendingRef.current) flush(); // flush-before-navigate
    };
  }, [flush]);

  const exportScene = useCallback(
    (format: ExportFormat, opts?: { transparent?: boolean; name?: string }) =>
      exportCanvas(apiRef.current, format, opts),
    [],
  );

  /**
   * Append freshly-built elements (e.g. a Copilot-generated diagram) to the
   * scene, offset to the right of existing content so nothing overlaps.
   */
  const addElements = useCallback(
    (els: CanvasElement[]) => {
      const api = apiRef.current;
      if (!api) throw new Error("The canvas isn't ready yet.");
      if (els.length === 0) return;
      const existing = api.getSceneElements().filter((e) => !e.isDeleted);
      let offsetX = 0;
      if (existing.length > 0) {
        const maxRight = Math.max(
          ...existing.map(
            (e) =>
              (typeof e.x === "number" ? e.x : 0) + (typeof e.width === "number" ? e.width : 0),
          ),
        );
        if (Number.isFinite(maxRight)) offsetX = maxRight + 120;
      }
      const shifted =
        offsetX === 0
          ? els
          : els.map((e) => ({
              ...e,
              x: (typeof e.x === "number" ? e.x : 0) + offsetX,
            }));
      api.updateScene({ elements: [...existing, ...shifted] });
      try {
        api.scrollToContent?.(shifted as never, { fitToContent: true } as never);
      } catch {
        // scrollToContent is best-effort
      }
      flush();
    },
    [flush],
  );

  /** Describe the current scene for the Copilot (nodes, edges, labels). */
  const describeScene = useCallback((): string => {
    const api = apiRef.current;
    const fallback = (query.data?.scene_json ?? []) as unknown as CanvasElement[];
    const elements = api ? api.getSceneElements() : fallback;
    return describeSceneElements(elements);
  }, [query.data]);

  /**
   * Apply a freshly-generated Copilot diagram. To keep the canvas consistent,
   * this REPLACES the Copilot's previous diagram in place (same anchor) instead
   * of scattering a new one — user-drawn shapes and inserted icons are untouched.
   */
  const syncDiagram = useCallback(
    (els: CanvasElement[]): { count: number; replaced: boolean } => {
      const api = apiRef.current;
      if (!api) throw new Error("The canvas isn't ready yet.");
      if (els.length === 0) return { count: 0, replaced: false };

      const existing = api.getSceneElements().filter((e) => !e.isDeleted);
      const prior = existing.filter(isCopilotEl);
      const others = existing.filter((e) => !isCopilotEl(e));

      // Anchor: reuse the prior Copilot diagram's top-left so updates stay put;
      // otherwise place to the right of any user content to avoid overlap.
      let anchorX = 0;
      let anchorY = 0;
      if (prior.length > 0) {
        anchorX = Math.min(...prior.map((e) => num(e.x)));
        anchorY = Math.min(...prior.map((e) => num(e.y)));
      } else if (others.length > 0) {
        anchorX = Math.max(...others.map((e) => num(e.x) + num(e.width))) + 120;
        anchorY = Math.min(...others.map((e) => num(e.y)));
      }

      const baseX = Math.min(...els.map((e) => num(e.x)));
      const baseY = Math.min(...els.map((e) => num(e.y)));
      const dx = anchorX - baseX;
      const dy = anchorY - baseY;

      const tagged = els.map((e) => ({
        ...e,
        x: num(e.x) + dx,
        y: num(e.y) + dy,
        customData: { ...(e.customData ?? {}), [COPILOT_TAG]: true },
      }));

      api.updateScene({ elements: [...others, ...tagged] });
      try {
        api.scrollToContent?.(tagged as never, { fitToContent: true } as never);
      } catch {
        // best-effort
      }
      flush();
      return { count: tagged.length, replaced: prior.length > 0 };
    },
    [flush],
  );

  /**
   * Render a structured system-design diagram (nodes with real icons + edges)
   * using the canvas icon library, then place it via `syncDiagram` so it
   * evolves in place like any other Copilot diagram.
   */
  const insertArchitecture = useCallback(
    async (spec: DiagramSpec): Promise<{ count: number; replaced: boolean }> => {
      const api = apiRef.current;
      if (!api?.addFiles) throw new Error("The canvas isn't ready yet.");
      if (!spec.nodes || spec.nodes.length === 0) {
        throw new Error("That diagram had no components to draw.");
      }
      const { convertToExcalidrawElements } = await import("@excalidraw/excalidraw");
      const { skeleton, files } = buildDiagramSkeleton(spec);
      if (files.length) api.addFiles(files);
      const els = convertToExcalidrawElements(skeleton as never) as unknown as CanvasElement[];
      if (els.length === 0) throw new Error("That produced an empty diagram.");
      return syncDiagram(els);
    },
    [syncDiagram],
  );

  /**
   * Drop a labelled icon/logo (inline SVG) onto the canvas as an image element,
   * offset to the right of existing content. Reuses `addElements` for placement.
   */
  const insertIcon = useCallback(
    async (icon: { svg: string; label: string }) => {
      const api = apiRef.current;
      if (!api?.addFiles) throw new Error("The canvas isn't ready yet.");
      const { convertToExcalidrawElements } = await import("@excalidraw/excalidraw");
      const fileId = crypto.randomUUID();
      api.addFiles([
        {
          id: fileId,
          dataURL: iconToDataUrl(icon.svg),
          mimeType: "image/svg+xml",
          created: Date.now(),
        },
      ]);
      const els = convertToExcalidrawElements([
        { type: "image", fileId, x: 0, y: 0, width: 80, height: 80 } as never,
        {
          type: "text",
          x: 0,
          y: 92,
          text: icon.label,
          fontSize: 16,
          textAlign: "center",
          width: 80,
        } as never,
      ]) as unknown as CanvasElement[];
      addElements(els);
    },
    [addElements],
  );

  return {
    status,
    isLoading: query.isLoading,
    error: query.error as Error | null,
    initialElements: (query.data?.scene_json ?? []) as unknown as CanvasElement[],
    initialAppState: (query.data?.app_state_json ?? {}) as unknown as Partial<CanvasAppState>,
    initialFiles: (query.data?.files_json ?? {}) as unknown as BinaryFiles,
    onApiReady,
    onChange,
    flush,
    exportScene,
    addElements,
    syncDiagram,
    insertArchitecture,
    describeScene,
    insertIcon,
  };
}
