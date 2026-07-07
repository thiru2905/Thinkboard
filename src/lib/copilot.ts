import { createServerFn } from "@tanstack/react-start";
import { auth } from "@clerk/tanstack-react-start/server";
import { z } from "zod";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(8000),
});

const inputSchema = z.object({
  messages: z.array(messageSchema).min(1).max(40),
  context: z.string().max(6000).optional(),
});

export type CopilotMessage = z.infer<typeof messageSchema>;

const SYSTEM_PROMPT = [
  "You are Thinkboard Copilot, an AI assistant embedded in a visual product-management workspace",
  "(infinite canvas, roadmaps, and specs). Help product teams turn scattered ideas into shipped work.",
  "Be concise and practical. When asked to plan, produce clear, structured output:",
  "use short headings, ordered steps, and bullet lists. Prefer roadmaps with phases, owners,",
  "dependencies, and rough effort. Never invent private data; if context is missing, state your assumptions.",
].join(" ");

/**
 * Clerk-protected server function that proxies DeepSeek chat completions.
 * The API key is read from server env only and never reaches the client.
 */
export const generateCopilot = createServerFn({ method: "POST" })
  .validator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }) => {
    const { userId } = await auth();
    if (!userId) throw new Error("You must be signed in to use Copilot.");

    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) {
      throw new Error("Copilot is not configured on the server (missing DEEPSEEK_API_KEY).");
    }

    const messages = [
      {
        role: "system",
        content:
          SYSTEM_PROMPT +
          (data.context ? `\n\nContext for the current document:\n${data.context}` : ""),
      },
      ...data.messages,
    ];

    let res: Response;
    try {
      res = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "deepseek-chat",
          messages,
          temperature: 0.6,
          max_tokens: 1200,
          stream: false,
        }),
      });
    } catch {
      throw new Error("Couldn't reach the Copilot service. Check your connection and try again.");
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      // Don't leak the key or full upstream payload to the client.
      throw new Error(
        res.status === 401 || res.status === 403
          ? "Copilot credentials were rejected. The API key may be invalid or expired."
          : `Copilot request failed (${res.status}). Please try again.` +
              (body ? ` ${body.slice(0, 160)}` : ""),
      );
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = json.choices?.[0]?.message?.content?.trim() ?? "";
    return {
      content: content || "I couldn't generate a response. Try rephrasing your prompt.",
      usage: json.usage ?? null,
    };
  });

/* ========================================================================== */
/*  Agentic Copilot — proposes a structured action for the open document.     */
/* ========================================================================== */

/**
 * A change the Copilot proposes to the currently-open document. The client
 * shows a preview and only applies it after the user confirms.
 */
const docEditSchema = z.object({
  find: z.string().min(1).max(4000),
  replace: z.string().max(8000),
});

const actionSchema = z.discriminatedUnion("target", [
  z.object({
    target: z.literal("doc"),
    mode: z.enum(["append", "replace", "edit"]).default("append"),
    markdown: z.string().max(20000).optional(),
    edits: z.array(docEditSchema).max(40).optional(),
  }),
  z.object({
    target: z.literal("roadmap"),
    goal: z.string().min(3).max(1000),
  }),
  z.object({
    target: z.literal("canvas"),
    mermaid: z.string().min(3).max(8000),
  }),
]);

export type CopilotAction = z.infer<typeof actionSchema>;
export type DocEdit = z.infer<typeof docEditSchema>;

/** A parsed doc action is only usable if it carries the payload its mode needs. */
function docActionIsComplete(a: CopilotAction): boolean {
  if (a.target !== "doc") return true;
  if (a.mode === "edit") return Array.isArray(a.edits) && a.edits.length > 0;
  return typeof a.markdown === "string" && a.markdown.trim().length > 0;
}

const DOC_KIND = z.enum(["page", "roadmap", "canvas"]);

const actInputSchema = z.object({
  messages: z.array(messageSchema).min(1).max(40),
  docKind: DOC_KIND,
  docSummary: z.string().max(8000).optional(),
});

/** Each doc kind may only ever produce one action target. */
const KIND_TO_TARGET: Record<z.infer<typeof DOC_KIND>, CopilotAction["target"]> = {
  page: "doc",
  roadmap: "roadmap",
  canvas: "canvas",
};

function actSystemPrompt(kind: z.infer<typeof DOC_KIND>): string {
  const shape =
    kind === "page"
      ? [
          "For a page, return EXACTLY ONE of these actions:",
          '1. {"target":"doc","mode":"edit","edits":[{"find":"<exact text currently in the document>","replace":"<new text>"}]}',
          "   — PREFERRED for small, targeted changes (rename a title/heading, fix a sentence, change a value, tweak a phrase).",
          '   Copy each "find" VERBATIM from the document content shown below — exact wording, casing, and punctuation, and long enough to be unique.',
          '   Use an empty "replace" ("") to delete that text/line. You may include multiple edits.',
          '2. {"target":"doc","mode":"append","markdown":"<new Markdown to add at the end>"} — to ADD new content.',
          '3. {"target":"doc","mode":"replace","markdown":"<the FULL new document in Markdown>"} — ONLY when the user wants to rewrite most of the page.',
          'ALWAYS prefer "edit" for minor/targeted changes so the rest of the document (and any embeds) is preserved exactly. Do NOT use "replace" for a small change.',
        ].join(" ")
      : kind === "roadmap"
        ? `{"target":"roadmap","goal":"<one concise line describing what to build a dependency-aware roadmap for>"}`
        : `{"target":"canvas","mermaid":"<a valid, simple Mermaid diagram, e.g. 'flowchart TD\\n  A[Start] --> B[Next]'>"}`;
  return [
    "You are Thinkboard Copilot, embedded in a visual product-management workspace.",
    `The user is currently editing a ${kind} document.`,
    'Reply ONLY with a JSON object of the form {"reply": string, "action": <action-or-null>}.',
    '"reply" is a short, friendly note to the user (1-3 sentences). Do NOT put the document content or the edits themselves inside "reply".',
    'Set "action" when the latest user message asks you to create, add, write, generate, restructure, or change content in THIS document. Otherwise set "action" to null and just answer conversationally in "reply".',
    `When you emit an action for this document: ${shape}`,
    "Never emit an action whose target does not match the current document type.",
    kind === "canvas"
      ? "Keep Mermaid syntactically valid and simple. Prefer flowchart or sequenceDiagram. Do not wrap it in code fences."
      : kind === "page"
        ? "When writing Markdown, keep it well-structured with headings, short paragraphs, and lists."
        : "Keep the goal specific and scoped to what the user asked.",
  ].join(" ");
}

/**
 * Clerk-protected agentic endpoint. Given the open document's kind and a short
 * content summary, it returns a friendly reply plus an optional structured
 * action for the client to preview and (on confirm) apply.
 */
export const copilotAct = createServerFn({ method: "POST" })
  .validator((data: unknown) => actInputSchema.parse(data))
  .handler(async ({ data }): Promise<{ reply: string; action: CopilotAction | null }> => {
    const { userId } = await auth();
    if (!userId) throw new Error("You must be signed in to use Copilot.");

    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) {
      throw new Error("Copilot is not configured on the server (missing DEEPSEEK_API_KEY).");
    }

    const system =
      actSystemPrompt(data.docKind) +
      (data.docSummary ? `\n\nCurrent document content (for context):\n${data.docSummary}` : "");

    let res: Response;
    try {
      res = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: "deepseek-chat",
          messages: [{ role: "system", content: system }, ...data.messages],
          temperature: 0.4,
          max_tokens: 8000,
          response_format: { type: "json_object" },
          stream: false,
        }),
      });
    } catch {
      throw new Error("Couldn't reach the Copilot service. Check your connection and try again.");
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        res.status === 401 || res.status === 403
          ? "Copilot credentials were rejected. The API key may be invalid or expired."
          : `Copilot request failed (${res.status}). Please try again.` +
              (body ? ` ${body.slice(0, 160)}` : ""),
      );
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
    };
    const content = json.choices?.[0]?.message?.content ?? "";
    const truncated = json.choices?.[0]?.finish_reason === "length";

    let parsed: unknown;
    try {
      parsed = parseJsonLooseCopilot(content);
    } catch {
      // Never surface a raw/'{'-prefixed JSON blob to the user. If the model
      // hit the token ceiling mid-object, guide them to a smaller change.
      return {
        reply: truncated
          ? "That change was too large to complete in one go. Try a smaller, more specific edit (for example, name the exact heading or sentence to change)."
          : "I couldn't put that change together reliably. Try rephrasing or making it more specific.",
        action: null,
      };
    }

    const obj = (parsed ?? {}) as { reply?: unknown; action?: unknown };
    const reply =
      typeof obj.reply === "string" && obj.reply.trim()
        ? obj.reply.trim()
        : "Here's what I came up with.";

    // Validate the action and drop it if the model targeted the wrong module
    // or omitted the payload its mode needs.
    let action: CopilotAction | null = null;
    if (obj.action && typeof obj.action === "object") {
      const result = actionSchema.safeParse(obj.action);
      if (
        result.success &&
        result.data.target === KIND_TO_TARGET[data.docKind] &&
        docActionIsComplete(result.data)
      ) {
        action = result.data;
      }
    }

    return { reply, action };
  });

/** Same forgiving JSON extraction used by the roadmap AI layer. */
function parseJsonLooseCopilot(content: string): unknown {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new SyntaxError("no-json");
  }
}
