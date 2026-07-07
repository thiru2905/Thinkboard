import type { RoadmapNode, RoadmapEdge } from "./types";
import { STATUS_META, NODE_TYPE_LABEL, difficultyLabel, priorityLabel } from "./types";
import { childrenByParent } from "./progress";

export type RoadmapExportFormat = "markdown" | "csv" | "json";

function download(filename: string, mime: string, content: string) {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toMarkdownOutline(nodes: RoadmapNode[], title: string): string {
  const byParent = childrenByParent(nodes);
  const lines: string[] = [`# ${title}`, ""];
  const walk = (parentId: string | null, depth: number) => {
    const kids = (byParent.get(parentId) ?? []).slice().sort((a, b) => a.position_y - b.position_y);
    for (const n of kids) {
      const indent = "  ".repeat(depth);
      const status = STATUS_META[n.status].label;
      const pct = n.progress_percent ? ` — ${n.progress_percent}%` : "";
      lines.push(`${indent}- [${status}] **${n.title}** (${NODE_TYPE_LABEL[n.type]})${pct}`);
      if (n.summary) lines.push(`${indent}  ${n.summary}`);
      walk(n.id, depth + 1);
    }
  };
  walk(null, 0);
  return lines.join("\n");
}

function csvCell(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(nodes: RoadmapNode[]): string {
  const header = [
    "title",
    "type",
    "status",
    "progress_percent",
    "difficulty",
    "priority",
    "effort_value",
    "effort_unit",
    "due_at",
  ];
  const rows = nodes.map((n) =>
    [
      n.title,
      n.type,
      n.status,
      n.progress_percent,
      difficultyLabel(n.difficulty) ?? "",
      priorityLabel(n.priority) ?? "",
      n.effort_value ?? "",
      n.effort_unit ?? "",
      n.due_at ?? "",
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

export function exportRoadmap(
  format: RoadmapExportFormat,
  { nodes, edges, name }: { nodes: RoadmapNode[]; edges: RoadmapEdge[]; name: string },
) {
  const safe = name.replace(/[^\w.-]+/g, "_") || "roadmap";
  if (format === "markdown") {
    download(`${safe}.md`, "text/markdown", toMarkdownOutline(nodes, name));
  } else if (format === "csv") {
    download(`${safe}.csv`, "text/csv", toCsv(nodes));
  } else {
    download(
      `${safe}.roadmap.json`,
      "application/json",
      JSON.stringify({ name, nodes, edges }, null, 2),
    );
  }
}
