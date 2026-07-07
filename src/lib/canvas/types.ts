// Thin, engine-agnostic surface over Excalidraw. App code depends on these
// types, not on Excalidraw internals, so the engine can be swapped later.

export type SaveStatus = "idle" | "saving" | "saved" | "offline" | "error";

export interface CanvasElement {
  id: string;
  version?: number;
  groupIds?: readonly string[];
  customData?: Record<string, unknown> | null;
  isDeleted?: boolean;
  [key: string]: unknown;
}

export type BinaryFiles = Record<string, unknown>;

export interface CanvasAppState {
  scrollX?: number;
  scrollY?: number;
  zoom?: { value: number };
  theme?: "light" | "dark";
  viewBackgroundColor?: string;
  gridSize?: number | null;
  [key: string]: unknown;
}

export interface ExcalidrawApi {
  getSceneElements: () => readonly CanvasElement[];
  getAppState: () => CanvasAppState & Record<string, unknown>;
  getFiles: () => BinaryFiles;
  updateScene: (scene: {
    elements?: readonly CanvasElement[];
    appState?: Partial<CanvasAppState>;
  }) => void;
  scrollToContent?: (target?: unknown, opts?: unknown) => void;
  /** Register binary files (e.g. inline SVG icons) so image elements resolve. */
  addFiles?: (
    files: Array<{ id: string; dataURL: string; mimeType: string; created: number }>,
  ) => void;
}

/** Whitelist the persistable slice of app state (camera + theme + bg). */
export function cleanAppState(a: Record<string, unknown>): CanvasAppState {
  return {
    scrollX: typeof a.scrollX === "number" ? a.scrollX : 0,
    scrollY: typeof a.scrollY === "number" ? a.scrollY : 0,
    zoom:
      a.zoom && typeof (a.zoom as { value?: number }).value === "number"
        ? { value: (a.zoom as { value: number }).value }
        : { value: 1 },
    theme: a.theme === "dark" ? "dark" : "light",
    viewBackgroundColor:
      typeof a.viewBackgroundColor === "string" ? a.viewBackgroundColor : undefined,
    gridSize: typeof a.gridSize === "number" ? a.gridSize : null,
  };
}
