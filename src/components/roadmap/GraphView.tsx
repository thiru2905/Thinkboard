import { useCallback, useEffect, useRef, useState } from "react";
import { MoreHorizontal, Plus, Minus, Maximize } from "lucide-react";
import type { RoadmapNode, RoadmapEdge } from "@/lib/roadmap/types";
import { EDGE_META, NODE_DIMENSIONS } from "@/lib/roadmap/types";
import { NodeTypeIcon, StatusPill, DifficultyChip, ProgressBar } from "./RoadmapBits";

type Pos = { x: number; y: number };

export function GraphView({
  nodes,
  edges,
  selectedId,
  progressById,
  onSelect,
  onMoveNodes,
  onConnect,
}: {
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
  selectedId: string | null;
  progressById: Map<string, number>;
  onSelect: (id: string | null) => void;
  onMoveNodes: (updates: { id: string; x: number; y: number }[]) => void;
  onConnect: (source: string, target: string) => void;
}) {
  const [offset, setOffset] = useState<Pos>({ x: 40, y: 24 });
  const [scale, setScale] = useState(1);
  const [drag, setDrag] = useState<{ id: string; start: Pos; origin: Pos } | null>(null);
  const [pan, setPan] = useState<{ start: Pos; origin: Pos } | null>(null);
  const [local, setLocal] = useState<Map<string, Pos>>(new Map());
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const posOf = useCallback(
    (n: RoadmapNode): Pos => local.get(n.id) ?? { x: n.position_x, y: n.position_y },
    [local],
  );

  const dimOf = (n: RoadmapNode) => ({
    w: n.width ?? NODE_DIMENSIONS.standard.width,
    h: n.height ?? NODE_DIMENSIONS.standard.height,
  });

  const onNodePointerDown = (e: React.PointerEvent, n: RoadmapNode) => {
    if (n.locked) return;
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ id: n.id, start: { x: e.clientX, y: e.clientY }, origin: posOf(n) });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (drag) {
      const dx = (e.clientX - drag.start.x) / scale;
      const dy = (e.clientY - drag.start.y) / scale;
      setLocal((m) => new Map(m).set(drag.id, { x: drag.origin.x + dx, y: drag.origin.y + dy }));
    } else if (pan) {
      setOffset({
        x: pan.origin.x + (e.clientX - pan.start.x),
        y: pan.origin.y + (e.clientY - pan.start.y),
      });
    }
  };

  const onPointerUp = () => {
    if (drag) {
      const p = local.get(drag.id);
      if (p) onMoveNodes([{ id: drag.id, x: Math.round(p.x), y: Math.round(p.y) }]);
      setDrag(null);
    }
    if (pan) setPan(null);
  };

  const onBackgroundPointerDown = (e: React.PointerEvent) => {
    onSelect(null);
    setConnectFrom(null);
    setPan({ start: { x: e.clientX, y: e.clientY }, origin: offset });
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setScale((s) => Math.min(1.6, Math.max(0.4, s - e.deltaY * 0.001)));
  };

  const fitView = useCallback(() => {
    setScale(1);
    setOffset({ x: 40, y: 24 });
    setLocal(new Map());
  }, []);

  useEffect(() => {
    // Clear local overrides when the underlying data changes (e.g. after save).
    if (!drag) setLocal(new Map());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);

  const handleConnectClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (connectFrom == null) {
      setConnectFrom(id);
    } else if (connectFrom !== id) {
      onConnect(connectFrom, id);
      setConnectFrom(null);
    } else {
      setConnectFrom(null);
    }
  };

  const byId = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--surface-subtle)]">
      {/* dotted grid backdrop */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)",
          backgroundSize: `${24 * scale}px ${24 * scale}px`,
          backgroundPosition: `${offset.x}px ${offset.y}px`,
        }}
      />
      <div
        ref={containerRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        onPointerDown={onBackgroundPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onWheel={onWheel}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }}
        >
          <svg
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
            width={1}
            height={1}
          >
            <defs>
              {Object.entries(EDGE_META).map(([type, meta]) => (
                <marker
                  key={type}
                  id={`arrow-${type}`}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={meta.token} />
                </marker>
              ))}
            </defs>
            {edges.map((edge) => {
              const s = byId.get(edge.source_node_id);
              const t = byId.get(edge.target_node_id);
              if (!s || !t) return null;
              const sp = posOf(s);
              const tp = posOf(t);
              const sd = dimOf(s);
              const td = dimOf(t);
              const x1 = sp.x + sd.w / 2;
              const y1 = sp.y + sd.h / 2;
              const x2 = tp.x + td.w / 2;
              const y2 = tp.y + td.h / 2;
              const meta = EDGE_META[edge.type];
              const mx = (x1 + x2) / 2;
              return (
                <path
                  key={edge.id}
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={meta.token}
                  strokeWidth={1.5}
                  strokeDasharray={meta.dash}
                  markerEnd={meta.arrow ? `url(#arrow-${edge.type})` : undefined}
                />
              );
            })}
          </svg>

          {nodes.map((n) => {
            const p = posOf(n);
            const d = dimOf(n);
            const selected = n.id === selectedId;
            const isConnectSource = connectFrom === n.id;
            const progress = progressById.get(n.id) ?? n.progress_percent;
            return (
              <div
                key={n.id}
                onPointerDown={(e) => onNodePointerDown(e, n)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(n.id);
                }}
                className="group absolute select-none rounded-xl border bg-surface shadow-sm transition-shadow"
                style={{
                  left: p.x,
                  top: p.y,
                  width: d.w,
                  minHeight: d.h,
                  cursor: n.locked ? "default" : "grab",
                  borderColor: selected ? "var(--primary)" : "var(--border)",
                  boxShadow: selected
                    ? "0 0 0 2px color-mix(in srgb, var(--primary) 30%, transparent)"
                    : undefined,
                }}
              >
                <div className="flex items-start gap-2 px-3 pt-2">
                  <span className="mt-0.5 text-[var(--text-tertiary)]">
                    <NodeTypeIcon type={n.type} />
                  </span>
                  <span className="line-clamp-2 flex-1 text-[13px] font-medium leading-tight">
                    {n.title}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(n.id);
                    }}
                    className="rounded p-0.5 text-[var(--text-tertiary)] opacity-0 hover:bg-[var(--surface-hover)] group-hover:opacity-100"
                  >
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>
                {n.summary && (
                  <p className="line-clamp-1 px-3 pt-1 text-[11px] text-[var(--text-tertiary)]">
                    {n.summary}
                  </p>
                )}
                <div className="flex items-center gap-1.5 px-3 pb-2 pt-2">
                  <StatusPill status={n.status} />
                  <DifficultyChip value={n.difficulty} />
                  <span className="ml-auto text-[10px] tabular-nums text-[var(--text-tertiary)]">
                    {Math.round(progress)}%
                  </span>
                </div>
                <div className="px-3 pb-2">
                  <ProgressBar percent={progress} />
                </div>
                {/* connect handle */}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => handleConnectClick(e, n.id)}
                  title={connectFrom ? "Connect to this node" : "Start a connection"}
                  className="absolute -right-2 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full border text-[10px] opacity-0 transition group-hover:opacity-100"
                  style={{
                    borderColor: isConnectSource ? "var(--primary)" : "var(--border-strong)",
                    background: isConnectSource ? "var(--primary)" : "var(--surface)",
                    color: isConnectSource ? "var(--primary-foreground)" : "var(--text-tertiary)",
                  }}
                >
                  +
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {connectFrom && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full border border-border bg-surface px-3 py-1 text-[11px] text-[var(--text-secondary)] shadow-sm">
          Click another node's <span className="mx-1 font-medium">+</span> handle to connect
          (prerequisite)
        </div>
      )}

      <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg border border-border bg-surface p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setScale((s) => Math.max(0.4, s - 0.1))}
          className="rounded p-1 hover:bg-[var(--surface-hover)]"
          title="Zoom out"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-10 text-center text-[11px] tabular-nums text-[var(--text-tertiary)]">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setScale((s) => Math.min(1.6, s + 0.1))}
          className="rounded p-1 hover:bg-[var(--surface-hover)]"
          title="Zoom in"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={fitView}
          className="rounded p-1 hover:bg-[var(--surface-hover)]"
          title="Reset view"
        >
          <Maximize className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
