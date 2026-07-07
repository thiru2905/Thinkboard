import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Lock, Eye, TriangleAlert, FileText, Boxes, Network, Loader2 } from "lucide-react";
import { resolvePublicShare } from "@/lib/sharing/server";
import {
  parseShareErrorCode,
  stripShareErrorCode,
  ShareError,
  PERMISSION_LABEL,
} from "@/lib/sharing/types";
import { statusMeta } from "@/lib/roadmap/types";

export const Route = createFileRoute("/share/$slug")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Shared · Thinkboard" }, { name: "robots", content: "noindex" }],
  }),
  component: PublicSharePage,
});

type ResolveResult = Awaited<ReturnType<typeof resolvePublicShare>>;

function PublicSharePage() {
  const { slug } = Route.useParams();
  const [password, setPassword] = useState("");
  const [result, setResult] = useState<ResolveResult | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);

  const resolve = useMutation({
    mutationFn: (pw?: string) => resolvePublicShare({ data: { slug, password: pw ?? null } }),
    onSuccess: (r) => {
      setResult(r);
      setNeedsPassword(false);
    },
    onError: (err) => {
      const code = parseShareErrorCode(err);
      if (code === ShareError.PASSWORD_REQUIRED || code === ShareError.PASSWORD_INCORRECT) {
        setNeedsPassword(true);
      }
    },
  });

  useEffect(() => {
    resolve.mutate(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const errorCode = parseShareErrorCode(resolve.error);
  const hardError =
    resolve.isError &&
    errorCode !== ShareError.PASSWORD_REQUIRED &&
    errorCode !== ShareError.PASSWORD_INCORRECT;

  return (
    <div className="min-h-screen bg-[var(--surface-subtle)]">
      <header className="flex h-14 items-center justify-between border-b border-border bg-surface px-5">
        <Link to="/" className="text-sm font-semibold">
          Thinkboard
        </Link>
        {result && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
            <Eye className="h-3 w-3" /> {PERMISSION_LABEL[result.permission]} · read-only
          </span>
        )}
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10">
        {resolve.isPending && !result && (
          <div className="flex items-center gap-2 text-sm text-[var(--text-tertiary)]">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading shared content…
          </div>
        )}

        {hardError && (
          <div className="rounded-xl border border-border bg-surface p-8 text-center">
            <TriangleAlert className="mx-auto mb-3 h-6 w-6 text-[color:var(--warning)]" />
            <p className="text-sm text-[var(--text-secondary)]">
              {stripShareErrorCode(resolve.error)}
            </p>
          </div>
        )}

        {needsPassword && !result && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              resolve.mutate(password);
            }}
            className="mx-auto max-w-sm rounded-xl border border-border bg-surface p-6 text-center"
          >
            <Lock className="mx-auto mb-3 h-6 w-6 text-[var(--text-tertiary)]" />
            <h1 className="text-base font-semibold">Password required</h1>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              This shared link is password protected.
            </p>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              className="mt-4 w-full rounded-md border border-input bg-surface px-3 py-2 text-sm outline-none focus:border-ring"
              placeholder="Enter password"
            />
            {errorCode === ShareError.PASSWORD_INCORRECT && (
              <p className="mt-2 text-[12px] text-destructive">Incorrect password.</p>
            )}
            <button
              type="submit"
              disabled={resolve.isPending || !password}
              className="mt-3 w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            >
              {resolve.isPending ? "Checking…" : "Unlock"}
            </button>
          </form>
        )}

        {result && <SharedContent result={result} />}
      </main>
    </div>
  );
}

function SharedContent({ result }: { result: ResolveResult }) {
  return (
    <article className="rounded-xl border border-border bg-surface p-8">
      <h1 className="mb-4 text-2xl font-semibold">{result.resource.name}</h1>
      {result.payload.kind === "page" ? (
        <BlockRenderer blocks={result.payload.blocks ?? []} />
      ) : result.payload.kind === "roadmap" ? (
        <RoadmapReadonly nodes={result.payload.nodes ?? []} />
      ) : result.payload.kind === "canvas" ? (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-[var(--surface-subtle)] p-4 text-sm text-[var(--text-secondary)]">
          <Boxes className="h-4 w-4" />
          Canvas with {result.payload.elementCount ?? 0} element(s). Open in Thinkboard to view the
          full board.
        </div>
      ) : result.payload.kind === "project" ? (
        <ul className="space-y-1.5">
          {(result.payload.documents ?? []).map((d) => (
            <li key={d.id} className="flex items-center gap-2 text-sm">
              {d.type === "roadmap" ? (
                <Network className="h-4 w-4 text-[var(--text-tertiary)]" />
              ) : (
                <FileText className="h-4 w-4 text-[var(--text-tertiary)]" />
              )}
              {d.name}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--text-tertiary)]">Nothing to preview.</p>
      )}
    </article>
  );
}

/* --------------------- minimal read-only renderers ------------------------ */

type Block = {
  type?: string;
  props?: Record<string, unknown>;
  content?: unknown;
  children?: Block[];
};

function inlineText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((c) => {
      const item = c as { type?: string; text?: string; content?: unknown };
      if (item.type === "text") return item.text ?? "";
      if (item.type === "link") return inlineText(item.content);
      return "";
    })
    .join("");
}

function BlockRenderer({ blocks }: { blocks: unknown[] }) {
  const render = (list: Block[], depth: number): React.ReactNode =>
    list.map((b, i) => {
      const text = inlineText(b.content);
      const kids = b.children && b.children.length > 0 ? render(b.children, depth + 1) : null;
      const wrap = (node: React.ReactNode) => (
        <div key={i} style={{ marginLeft: depth * 16 }}>
          {node}
          {kids}
        </div>
      );
      switch (b.type) {
        case "heading": {
          const level = Number((b.props as { level?: number })?.level ?? 2);
          const cls =
            level === 1
              ? "text-xl font-semibold mt-4"
              : level === 2
                ? "text-lg font-semibold mt-3"
                : "text-base font-semibold mt-2";
          return wrap(<p className={cls}>{text}</p>);
        }
        case "bulletListItem":
          return wrap(<p className="ml-4 text-[14px]">• {text}</p>);
        case "numberedListItem":
          return wrap(
            <p className="ml-4 text-[14px]">
              {i + 1}. {text}
            </p>,
          );
        case "checkListItem":
          return wrap(
            <p className="ml-4 text-[14px]">
              {(b.props as { checked?: boolean })?.checked ? "☑" : "☐"} {text}
            </p>,
          );
        case "quote":
          return wrap(
            <blockquote className="border-l-2 border-border pl-3 text-[14px] italic text-[var(--text-secondary)]">
              {text}
            </blockquote>,
          );
        case "codeBlock":
          return wrap(
            <pre className="overflow-auto rounded-md bg-[var(--surface-subtle)] p-3 font-mono text-[12px]">
              {text}
            </pre>,
          );
        case "divider":
          return wrap(<hr className="my-3 border-border" />);
        case "embed_canvas_frame":
        case "embed_roadmap_node":
        case "embed_roadmap_branch":
          return wrap(
            <div className="rounded-md border border-border bg-[var(--surface-subtle)] px-3 py-2 text-[12px] text-[var(--text-tertiary)]">
              Embedded {b.type.replace("embed_", "").replace(/_/g, " ")}
            </div>,
          );
        default:
          return wrap(<p className="text-[14px] leading-relaxed">{text || "\u00A0"}</p>);
      }
    });
  return <div className="space-y-1.5">{render(blocks as Block[], 0)}</div>;
}

function RoadmapReadonly({
  nodes,
}: {
  nodes: {
    id: string;
    title: string;
    status: string;
    progress_percent: number;
    parent_node_id: string | null;
    position_y: number;
  }[];
}) {
  const byParent = new Map<string | null, typeof nodes>();
  for (const n of nodes) {
    const arr = byParent.get(n.parent_node_id) ?? [];
    arr.push(n);
    byParent.set(n.parent_node_id, arr);
  }
  const render = (parentId: string | null, depth: number): React.ReactNode =>
    (byParent.get(parentId) ?? [])
      .slice()
      .sort((a, b) => a.position_y - b.position_y)
      .map((n) => (
        <div key={n.id}>
          <div
            className="flex items-center gap-2 py-1 text-[14px]"
            style={{ paddingLeft: depth * 18 }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: statusMeta(n.status).dotToken }}
            />
            <span>{n.title}</span>
            <span className="ml-auto text-[11px] tabular-nums text-[var(--text-tertiary)]">
              {n.progress_percent}%
            </span>
          </div>
          {render(n.id, depth + 1)}
        </div>
      ));
  return <div>{render(null, 0)}</div>;
}
