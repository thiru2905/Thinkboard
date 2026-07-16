import { createServerFn } from "@tanstack/react-start";
import { auth } from "@clerk/tanstack-react-start/server";
import { z } from "zod";
import { boundedString, friendlyValidate } from "@/lib/ai-validate";

/**
 * Icon keys the canvas library can resolve (kept in sync with iconLibrary.ts).
 * Inlined here so this mixed client/server module doesn't pull `simple-icons`
 * across the server-function boundary — resolution itself is fuzzy, so the list
 * only needs to be representative.
 */
const CANVAS_ICON_KEYS = [
  "Client, Mobile, Server, Database, API / Service, Gateway / Auth, Load Balancer, Cache,",
  "Queue, Cloud, Internet, User, Team, PostgreSQL, MySQL, MongoDB, Redis, SQLite, MariaDB,",
  "Elasticsearch, Snowflake, Cassandra, Supabase, Firebase, Google Cloud, Cloudflare, Vercel,",
  "Docker, Kubernetes, NGINX, Node.js, Python, Go, GraphQL, Kafka, RabbitMQ, Clerk, Stripe,",
  "React, Next.js, TypeScript, Tailwind CSS",
].join(" ");

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: boundedString(8000, 1),
});

const inputSchema = z.object({
  messages: z.array(messageSchema).min(1).max(40),
  context: boundedString(6000).optional(),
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
  .validator((data: unknown) => friendlyValidate(inputSchema, data))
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
    title: z.string().max(120).optional(),
    // Either a structured icon-based architecture (preferred for system design)
    // or a Mermaid diagram (generic flowchart/sequence fallback).
    nodes: z
      .array(
        z.object({
          id: z.string().min(1).max(60),
          label: z.string().min(1).max(80),
          icon: z.string().max(60).optional(),
        }),
      )
      .max(48)
      .optional(),
    edges: z
      .array(
        z.object({
          from: z.string().min(1).max(60),
          to: z.string().min(1).max(60),
          label: z.string().max(80).optional(),
        }),
      )
      .max(96)
      .optional(),
    mermaid: z.string().max(8000).optional(),
  }),
]);

export type CopilotAction = z.infer<typeof actionSchema>;
export type DocEdit = z.infer<typeof docEditSchema>;

/** A parsed action is only usable if it carries the payload its mode needs. */
function actionIsComplete(a: CopilotAction): boolean {
  if (a.target === "doc") {
    if (a.mode === "edit") return Array.isArray(a.edits) && a.edits.length > 0;
    return typeof a.markdown === "string" && a.markdown.trim().length > 0;
  }
  if (a.target === "canvas") {
    const hasNodes = Array.isArray(a.nodes) && a.nodes.length > 0;
    const hasMermaid = typeof a.mermaid === "string" && a.mermaid.trim().length >= 3;
    return hasNodes || hasMermaid;
  }
  return true; // roadmap: `goal` is required by the schema
}

const DOC_KIND = z.enum(["page", "roadmap", "canvas"]);

const actInputSchema = z.object({
  messages: z.array(messageSchema).min(1).max(40),
  docKind: DOC_KIND,
  // Truncates instead of rejecting — a long document summary must never break
  // the request with a raw validation error.
  docSummary: boundedString(8000).optional(),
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
        : [
            "DEFAULT: return a Mermaid diagram (flowchart or sequenceDiagram), e.g.",
            `{"target":"canvas","mermaid":"flowchart TD\\n  A[Client] --> B[API]\\n  B --> C[(Database)]"}`,
            "Keep Mermaid valid and simple; do not wrap it in code fences. Use this for ALL diagrams by default,",
            "including system designs — unless the user EXPLICITLY asks for icons or logos.",
            "",
            'ICONS ARE OPT-IN: ONLY when the user explicitly asks for icons/logos (e.g. "use icons", "with logos",',
            '"make it aesthetic with icons", "icon diagram") return the structured icon form instead:',
            `{"target":"canvas","title":"<optional short title>","nodes":[{"id":"web","label":"Web App","icon":"React"},{"id":"api","label":"API","icon":"Node.js"},{"id":"db","label":"Database","icon":"PostgreSQL"},{"id":"cache","label":"Cache","icon":"Redis"}],"edges":[{"from":"web","to":"api"},{"from":"api","to":"db"},{"from":"api","to":"cache","label":"reads"}]}`,
            "For the icon form: unique node ids; edges reference existing node ids;",
            `set each node's "icon" to the CLOSEST match from this list: ${CANVAS_ICON_KEYS} (omit "icon" if nothing fits).`,
            "Never use the icon form unless the user asked for icons/logos.",
            "",
            "IMPORTANT — the canvas may already contain a diagram (shown below). When the user asks to change/extend it,",
            "return the ENTIRE updated diagram in the SAME form it already uses, reproducing every existing node and",
            "connection AND applying the change. Keep existing labels EXACTLY the same unless asked to rename. The whole",
            "diagram replaces the previous one in place, so anything you omit is lost.",
          ].join(" ");
  return [
    "You are Thinkboard Copilot, embedded in a visual product-management workspace.",
    `The user is currently editing a ${kind} document.`,
    'Reply ONLY with a JSON object of the form {"reply": string, "action": <action-or-null>}.',
    '"reply" is a short, friendly note to the user (1-3 sentences). Do NOT put the document content or the edits themselves inside "reply".',
    'Set "action" when the latest user message asks you to create, add, write, generate, restructure, or change content in THIS document. Otherwise set "action" to null and just answer conversationally in "reply".',
    `When you emit an action for this document: ${shape}`,
    "Never emit an action whose target does not match the current document type.",
    kind === "canvas"
      ? "Default to Mermaid for every diagram, including system designs. Use the structured nodes/edges icon form ONLY when the user explicitly asks for icons or logos. Stay consistent with the existing canvas contents shown in context — build on them rather than inventing an unrelated diagram."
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
  .validator((data: unknown) => friendlyValidate(actInputSchema, data))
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
        actionIsComplete(result.data)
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
