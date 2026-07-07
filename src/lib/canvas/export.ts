import type { ExcalidrawApi } from "./types";

export type ExportFormat = "png" | "svg" | "json";

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke on next tick so the download has a chance to start.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Client-side export. Large/background export jobs (per spec §5) are deferred;
 * this covers the interactive PNG / SVG / JSON paths of the Definition of Done.
 */
export async function exportCanvas(
  api: ExcalidrawApi | null,
  format: ExportFormat,
  opts: { transparent?: boolean; name?: string } = {},
): Promise<void> {
  if (!api) return;
  const elements = api.getSceneElements().filter((e) => !e.isDeleted);
  const appState = api.getAppState();
  const files = api.getFiles();
  const name = opts.name?.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase() || "canvas";

  const engine = await import("@excalidraw/excalidraw");

  if (format === "json") {
    const json = engine.serializeAsJSON(
      elements as never,
      appState as never,
      files as never,
      "local",
    );
    download(new Blob([json], { type: "application/json" }), `${name}.excalidraw`);
    return;
  }

  const exportAppState = {
    ...appState,
    exportBackground: !opts.transparent,
  };

  if (format === "svg") {
    const svg = await engine.exportToSvg({
      elements: elements as never,
      appState: exportAppState as never,
      files: files as never,
      exportPadding: 16,
    } as never);
    download(new Blob([svg.outerHTML], { type: "image/svg+xml" }), `${name}.svg`);
    return;
  }

  const blob = await engine.exportToBlob({
    elements: elements as never,
    appState: exportAppState as never,
    files: files as never,
    mimeType: "image/png",
    quality: 1,
  } as never);
  download(blob, `${name}.png`);
}
