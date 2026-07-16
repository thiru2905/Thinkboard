import { createServerFn } from "@tanstack/react-start";
import { auth } from "@clerk/tanstack-react-start/server";
import { z } from "zod";
import { boundedString, friendlyValidate } from "@/lib/ai-validate";

const AI_INPUT_MESSAGE =
  "That document is a bit too large or the request was malformed. Try again with a smaller selection.";

const MODEL = "deepseek-chat";
const PROMPT_VERSION = "docs-v1";

/**
 * Doc AI returns Markdown, which the client parses into typed blocks and
 * inserts (undoable via the editor) — never mutating the doc with freeform text
 * directly (spec §6). Logs to ai_runs best-effort.
 */
async function deepseekText(opts: {
  action: string;
  system: string;
  user: string;
  maxTokens?: number;
  meta: { userId: string; workspaceId: string; documentId?: string; input: unknown };
}): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("AI is not configured on the server (missing DEEPSEEK_API_KEY).");

  const started = Date.now();
  let status: "success" | "error" = "success";
  let errorText: string | null = null;
  let output = "";
  let tokensIn: number | null = null;
  let tokensOut: number | null = null;

  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
        temperature: 0.5,
        max_tokens: opts.maxTokens ?? 1500,
        stream: false,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        res.status === 401 || res.status === 403
          ? "AI credentials were rejected (check DEEPSEEK_API_KEY)."
          : `AI request failed (${res.status}).${body ? ` ${body.slice(0, 160)}` : ""}`,
      );
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    tokensIn = json.usage?.prompt_tokens ?? null;
    tokensOut = json.usage?.completion_tokens ?? null;
    output = json.choices?.[0]?.message?.content?.trim() ?? "";
    if (!output) throw new Error("AI returned an empty response.");
    return output;
  } catch (err) {
    status = "error";
    errorText = err instanceof Error ? err.message : "Unknown AI error";
    throw err;
  } finally {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("ai_runs").insert({
        workspace_id: opts.meta.workspaceId,
        document_id: opts.meta.documentId ?? null,
        user_id: opts.meta.userId,
        action: opts.action,
        model: MODEL,
        prompt_version: PROMPT_VERSION,
        input: opts.meta.input as never,
        output: { markdown: output } as never,
        tokens_input: tokensIn,
        tokens_output: tokensOut,
        latency_ms: Date.now() - started,
        status,
        error: errorText,
      });
    } catch {
      /* swallow */
    }
  }
}

async function requireUser() {
  const { userId } = await auth();
  if (!userId) throw new Error("You must be signed in to use AI.");
  return userId;
}

const summarizeInput = z.object({
  markdown: boundedString(30000, 1),
  workspaceId: z.string().uuid(),
  documentId: z.string().uuid(),
});

export const summarizeDocument = createServerFn({ method: "POST" })
  .validator((d: unknown) => friendlyValidate(summarizeInput, d, AI_INPUT_MESSAGE))
  .handler(async ({ data }): Promise<{ markdown: string }> => {
    const userId = await requireUser();
    const markdown = await deepseekText({
      action: "summarize-document",
      system:
        "You summarize product/spec documents. Respond in concise Markdown: a one-line TL;DR, then 3-6 key bullet points, then any open questions. Use Markdown headings and lists.",
      user: `Summarize this document:\n\n${data.markdown}`,
      maxTokens: 900,
      meta: {
        userId,
        workspaceId: data.workspaceId,
        documentId: data.documentId,
        input: { len: data.markdown.length },
      },
    });
    return { markdown };
  });

const writeInput = z.object({
  instruction: boundedString(2000, 1),
  contextMarkdown: boundedString(20000).nullish(),
  workspaceId: z.string().uuid(),
  documentId: z.string().uuid(),
});

export const docWrite = createServerFn({ method: "POST" })
  .validator((d: unknown) => friendlyValidate(writeInput, d, AI_INPUT_MESSAGE))
  .handler(async ({ data }): Promise<{ markdown: string }> => {
    const userId = await requireUser();
    const markdown = await deepseekText({
      action: "doc-write",
      system:
        "You are a writing assistant inside a block editor. Follow the user's instruction and respond ONLY with well-structured Markdown that can be inserted directly into the document (headings, lists, tables, code fences as appropriate). Do not add commentary before or after.",
      user: [
        data.contextMarkdown ? `Current document context:\n${data.contextMarkdown}\n\n---\n` : "",
        `Instruction: ${data.instruction}`,
      ].join(""),
      maxTokens: 1600,
      meta: {
        userId,
        workspaceId: data.workspaceId,
        documentId: data.documentId,
        input: { instruction: data.instruction },
      },
    });
    return { markdown };
  });
