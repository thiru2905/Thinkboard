import { findIcon, iconToDataUrl } from "./iconLibrary";
import type { DiagramSpec } from "./types";

export interface DiagramFile {
  id: string;
  dataURL: string;
  mimeType: string;
  created: number;
}

export interface DiagramBuild {
  /** Excalidraw element skeletons (fed to convertToExcalidrawElements). */
  skeleton: Record<string, unknown>[];
  /** Icon image files that must be registered before rendering. */
  files: DiagramFile[];
}

const IMG = 52;
const CARD_W = 168;
const CARD_H = 116;
const COL_GAP = 260;
const ROW_GAP = 172;

function uid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `f-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

/**
 * Turn a structured system-design spec into Excalidraw element skeletons using
 * real icons from the canvas library. Nodes are placed in layers (depth =
 * longest path from a root) so the result reads like an architecture diagram.
 *
 * Every node is a bindable rectangle "card" (the arrow target) — icons are
 * drawn as decorative image elements ON TOP of the card. Arrows can only bind
 * to shapes (not images), so binding them to the card avoids the converter
 * crashing on "id of undefined".
 */
export function buildDiagramSkeleton(spec: DiagramSpec): DiagramBuild {
  // De-duplicate node ids (keep first) so arrow bindings resolve uniquely.
  const seen = new Set<string>();
  const nodes = (spec.nodes ?? []).filter((n) => {
    if (!n || !n.id || !n.label || seen.has(n.id)) return false;
    seen.add(n.id);
    return true;
  });
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (spec.edges ?? []).filter(
    (e) => e && ids.has(e.from) && ids.has(e.to) && e.from !== e.to,
  );

  // Layered layout: depth[to] = max(depth[from] + 1). Bounded iterations keep
  // cycles from looping forever.
  const depth = new Map<string, number>();
  for (const n of nodes) depth.set(n.id, 0);
  for (let i = 0; i < nodes.length; i++) {
    let changed = false;
    for (const e of edges) {
      const d = (depth.get(e.from) ?? 0) + 1;
      if (d > (depth.get(e.to) ?? 0)) {
        depth.set(e.to, d);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const byDepth = new Map<number, string[]>();
  for (const n of nodes) {
    const d = depth.get(n.id) ?? 0;
    const col = byDepth.get(d);
    if (col) col.push(n.id);
    else byDepth.set(d, [n.id]);
  }

  const posById = new Map<string, { x: number; y: number }>();
  for (const [d, colIds] of byDepth) {
    const k = colIds.length;
    colIds.forEach((id, idx) => {
      posById.set(id, { x: d * COL_GAP, y: (idx - (k - 1) / 2) * ROW_GAP });
    });
  }

  const skeleton: Record<string, unknown>[] = [];
  const files: DiagramFile[] = [];
  const fileIdByIcon = new Map<string, string>();

  if (spec.title && spec.title.trim()) {
    skeleton.push({
      type: "text",
      x: -20,
      y: -ROW_GAP,
      text: spec.title.trim(),
      fontSize: 24,
    });
  }

  for (const n of nodes) {
    const pos = posById.get(n.id) ?? { x: 0, y: 0 };
    const icon = findIcon(n.icon) ?? findIcon(n.label);

    if (icon) {
      // Bindable card (arrow target) + icon image + label beneath it.
      skeleton.push({
        type: "rectangle",
        id: n.id,
        x: pos.x,
        y: pos.y,
        width: CARD_W,
        height: CARD_H,
        backgroundColor: "transparent",
        strokeColor: "#94a3b8",
        roundness: { type: 3 },
      });

      let fid = fileIdByIcon.get(icon.id);
      if (!fid) {
        fid = uid();
        fileIdByIcon.set(icon.id, fid);
        files.push({
          id: fid,
          dataURL: iconToDataUrl(icon.svg),
          mimeType: "image/svg+xml",
          created: Date.now(),
        });
      }
      skeleton.push({
        type: "image",
        fileId: fid,
        x: pos.x + (CARD_W - IMG) / 2,
        y: pos.y + 18,
        width: IMG,
        height: IMG,
      });

      const fontSize = 15;
      const estW = Math.max(n.label.length * fontSize * 0.55, 24);
      skeleton.push({
        type: "text",
        x: pos.x + CARD_W / 2 - estW / 2,
        y: pos.y + 18 + IMG + 10,
        text: n.label,
        fontSize,
      });
    } else {
      // No icon → a labelled card (bound, centered text).
      skeleton.push({
        type: "rectangle",
        id: n.id,
        x: pos.x,
        y: pos.y,
        width: CARD_W,
        height: CARD_H,
        backgroundColor: "transparent",
        strokeColor: "#94a3b8",
        roundness: { type: 3 },
        label: { text: n.label, fontSize: 15 },
      });
    }
  }

  for (const e of edges) {
    const from = posById.get(e.from) ?? { x: 0, y: 0 };
    skeleton.push({
      type: "arrow",
      x: from.x + CARD_W / 2,
      y: from.y + CARD_H / 2,
      start: { id: e.from },
      end: { id: e.to },
      ...(e.label && e.label.trim() ? { label: { text: e.label.trim() } } : {}),
    });
  }

  return { skeleton, files };
}
