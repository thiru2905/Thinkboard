import { lazy, Suspense, useEffect, useState } from "react";
import type { BinaryFiles, CanvasAppState, CanvasElement, ExcalidrawApi } from "@/lib/canvas/types";

// Engine + styles are loaded only on the client, only when the canvas mounts —
// keeps Excalidraw (which touches `window`) out of the SSR/server bundle.
const Excalidraw = lazy(async () => {
  await import("@excalidraw/excalidraw/index.css");
  const mod = await import("@excalidraw/excalidraw");
  return { default: mod.Excalidraw };
});

export interface CanvasEditorProps {
  initialElements: readonly CanvasElement[];
  initialAppState?: Partial<CanvasAppState>;
  initialFiles?: BinaryFiles;
  onChange: (
    elements: readonly CanvasElement[],
    appState: CanvasAppState,
    files: BinaryFiles,
  ) => void;
  onApiReady: (api: ExcalidrawApi) => void;
}

function useIsDark(): boolean {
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

function CanvasFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[var(--surface-subtle)] text-sm text-[var(--text-tertiary)]">
      Loading canvas…
    </div>
  );
}

export function CanvasEditor({
  initialElements,
  initialAppState,
  initialFiles,
  onChange,
  onApiReady,
}: CanvasEditorProps) {
  const isDark = useIsDark();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return <CanvasFallback />;

  return (
    <div className="absolute inset-0">
      <Suspense fallback={<CanvasFallback />}>
        <Excalidraw
          theme={isDark ? "dark" : "light"}
          initialData={
            {
              elements: initialElements,
              appState: {
                ...(initialAppState ?? {}),
                theme: isDark ? "dark" : "light",
              },
              files: initialFiles ?? {},
            } as never
          }
          excalidrawAPI={((api: unknown) => onApiReady(api as ExcalidrawApi)) as never}
          onChange={
            ((elements: unknown, appState: unknown, files: unknown) =>
              onChange(
                elements as readonly CanvasElement[],
                appState as CanvasAppState,
                files as BinaryFiles,
              )) as never
          }
          // Image tool is disabled until object-storage uploads land (spec §5) —
          // avoids inlining base64 image bytes into the relational row.
          UIOptions={{ tools: { image: false } } as never}
        />
      </Suspense>
    </div>
  );
}
