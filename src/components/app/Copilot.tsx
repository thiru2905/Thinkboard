import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Sparkles,
  Send,
  X,
  Loader2,
  Check,
  Wand2,
  FileText,
  Map as MapIcon,
  Boxes,
} from "lucide-react";
import { toast } from "sonner";
import {
  generateCopilot,
  copilotAct,
  type CopilotMessage,
  type CopilotAction,
} from "@/lib/copilot";
import { useCopilotDoc, getCopilotDoc, type CopilotDocKind } from "@/lib/copilot-bridge";

type ChatItem = {
  role: "user" | "assistant";
  content: string;
  /** An action the assistant proposed for the open document. */
  action?: CopilotAction | null;
  /** Set once the user applies or dismisses the proposal. */
  resolved?: "applied" | "dismissed";
};

const SUGGESTIONS: Record<CopilotDocKind | "none", string[]> = {
  page: [
    "Draft a PRD outline for this page",
    "Rewrite this page to be tighter and clearer",
    "Add a risks & mitigations section",
  ],
  roadmap: [
    "Generate a 6-week roadmap for a B2B SaaS launch",
    "Break this project into phases with dependencies",
    "What risks or gaps should I watch out for?",
  ],
  canvas: [
    "Diagram the user signup flow",
    "Draw a microservices architecture with a gateway and queue",
    "Design a system with icons: React, Node API, Postgres, Redis",
  ],
  none: [
    "Generate a 6-week roadmap for a B2B SaaS launch",
    "Break this project into phases with owners and dependencies",
    "What risks or gaps should I watch out for?",
  ],
};

export function Copilot({
  context,
  onClose,
  className = "",
}: {
  context?: string;
  onClose?: () => void;
  className?: string;
}) {
  const doc = useCopilotDoc();
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => SUGGESTIONS[doc?.kind ?? "none"], [doc?.kind]);

  const chat = useMutation({
    mutationFn: async (history: ChatItem[]) => {
      const payload: CopilotMessage[] = history.map((m) => ({ role: m.role, content: m.content }));
      const active = getCopilotDoc();
      if (active) {
        let summary = "";
        try {
          summary = (await Promise.resolve(active.summarize())) || "";
        } catch {
          summary = "";
        }
        return copilotAct({
          data: { messages: payload, docKind: active.kind, docSummary: summary || undefined },
        });
      }
      const res = await generateCopilot({ data: { messages: payload, context } });
      return { reply: res.content, action: null as CopilotAction | null };
    },
    onSuccess: (res) => {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: res.reply, action: res.action ?? null },
      ]);
    },
    onError: (err) => {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: err instanceof Error ? `⚠️ ${err.message}` : "⚠️ Something went wrong.",
        },
      ]);
    },
  });

  const applyAction = useMutation({
    mutationFn: async (vars: { index: number; action: CopilotAction }) => {
      const active = getCopilotDoc();
      if (!active) throw new Error("Open a document to apply changes.");
      return active.apply(vars.action);
    },
    onSuccess: (summary, vars) => {
      setMessages((prev) => {
        const marked = prev.map((m, i) =>
          i === vars.index ? { ...m, resolved: "applied" as const } : m,
        );
        return [...marked, { role: "assistant", content: `✓ ${summary}` }];
      });
      toast.success(summary);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Couldn't apply that change."),
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, chat.isPending]);

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chat.isPending) return;
    const next: ChatItem[] = [...messages, { role: "user", content: trimmed }];
    setMessages(next);
    setInput("");
    chat.mutate(next);
  };

  const dismiss = (index: number) =>
    setMessages((prev) =>
      prev.map((m, i) => (i === index ? { ...m, resolved: "dismissed" as const } : m)),
    );

  const applyingIndex = applyAction.isPending ? applyAction.variables?.index : undefined;

  return (
    <aside
      className={`flex min-h-0 w-[360px] shrink-0 flex-col border-l border-border bg-[var(--surface-subtle)] ${className}`}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Sparkles className="h-3.5 w-3.5" />
        </span>
        <span className="text-sm font-medium">Copilot</span>
        <span className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[var(--text-tertiary)]">
          DeepSeek
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Copilot"
            className="ml-auto rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)] hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && !chat.isPending ? (
          <div className="space-y-3">
            <p className="text-[13px] text-[var(--text-secondary)]">
              {doc
                ? "Ask Copilot to change this document — it can draft, restructure, and build directly here. Try:"
                : "Ask Copilot to plan, expand, or pressure-test your ideas. Try:"}
            </p>
            <div className="space-y-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="flex w-full items-start gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left text-[13px] text-[var(--text-secondary)] transition hover:border-border-strong hover:text-foreground"
                >
                  <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) => (
            <div key={i} className="space-y-2">
              <div className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[13px] leading-relaxed ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-surface text-foreground"
                  }`}
                >
                  {m.content}
                </div>
              </div>
              {m.action && (
                <ActionCard
                  action={m.action}
                  resolved={m.resolved}
                  applying={applyingIndex === i}
                  onApply={() => applyAction.mutate({ index: i, action: m.action! })}
                  onDismiss={() => dismiss(i)}
                />
              )}
            </div>
          ))
        )}
        {chat.isPending && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-surface px-3 py-2 text-[13px] text-[var(--text-secondary)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="shrink-0 border-t border-border p-3"
      >
        <div className="flex items-end gap-2 rounded-xl border border-input bg-surface px-3 py-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder={doc ? `Ask Copilot to edit this ${doc.kind}…` : "Ask anything…"}
            className="max-h-32 min-h-[20px] flex-1 resize-none bg-transparent text-[13px] outline-none placeholder:text-[var(--text-tertiary)]"
          />
          <button
            type="submit"
            disabled={!input.trim() || chat.isPending}
            aria-label="Send"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-foreground text-background transition hover:opacity-90 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
        <p className="mt-1.5 px-1 text-[10px] text-[var(--text-tertiary)]">
          Copilot can make mistakes. Verify important details.
        </p>
      </form>
    </aside>
  );
}

function ActionCard({
  action,
  resolved,
  applying,
  onApply,
  onDismiss,
}: {
  action: CopilotAction;
  resolved?: "applied" | "dismissed";
  applying: boolean;
  onApply: () => void;
  onDismiss: () => void;
}) {
  const meta = describeAction(action);
  return (
    <div className="rounded-xl border border-primary/30 bg-primary-soft/40 p-2.5">
      <div className="flex items-center gap-2 text-[12px] font-medium text-foreground">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-primary/15 text-primary">
          {meta.icon}
        </span>
        {meta.title}
      </div>
      {meta.preview && (
        <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-surface px-2.5 py-2 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
          {meta.preview}
        </pre>
      )}

      {resolved === "applied" ? (
        <div className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-[color:var(--success)]">
          <Check className="h-3.5 w-3.5" /> Applied
        </div>
      ) : resolved === "dismissed" ? (
        <div className="mt-2 text-[12px] text-[var(--text-tertiary)]">Dismissed</div>
      ) : (
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={onApply}
            disabled={applying}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-[12px] font-medium text-primary-foreground transition hover:bg-primary-hover disabled:opacity-50"
          >
            {applying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            {applying ? "Applying…" : "Apply"}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            disabled={applying}
            className="rounded-md border border-border px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] disabled:opacity-50"
          >
            Discard
          </button>
        </div>
      )}
    </div>
  );
}

function describeAction(action: CopilotAction): {
  title: string;
  preview: string | null;
  icon: React.ReactNode;
} {
  const cls = "h-3 w-3";
  if (action.target === "doc") {
    if (action.mode === "edit") {
      const preview = (action.edits ?? [])
        .map((e) => `• "${e.find}"\n  → ${e.replace === "" ? "(delete)" : `"${e.replace}"`}`)
        .join("\n");
      return {
        title: `Edit this page (${action.edits?.length ?? 0} change${
          (action.edits?.length ?? 0) === 1 ? "" : "s"
        })`,
        preview: preview.slice(0, 1200),
        icon: <FileText className={cls} />,
      };
    }
    return {
      title: action.mode === "replace" ? "Rewrite this page" : "Add to this page",
      preview: (action.markdown ?? "").slice(0, 800),
      icon: <FileText className={cls} />,
    };
  }
  if (action.target === "roadmap") {
    return {
      title: "Generate a roadmap",
      preview: action.goal,
      icon: <MapIcon className={cls} />,
    };
  }
  if (action.nodes && action.nodes.length > 0) {
    const nodeLines = action.nodes
      .map((n) => `• ${n.label}${n.icon ? ` (${n.icon})` : ""}`)
      .join("\n");
    const edgeLines = (action.edges ?? [])
      .map((e) => `${e.from} → ${e.to}${e.label ? ` : ${e.label}` : ""}`)
      .join("\n");
    return {
      title: `Architecture diagram (${action.nodes.length} components)`,
      preview: [nodeLines, edgeLines].filter(Boolean).join("\n\n").slice(0, 900),
      icon: <Boxes className={cls} />,
    };
  }
  return {
    title: "Update the canvas diagram",
    preview: (action.mermaid ?? "").slice(0, 800),
    icon: <Boxes className={cls} />,
  };
}
