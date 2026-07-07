import { createServerFn } from "@tanstack/react-start";
import { auth } from "@clerk/tanstack-react-start/server";
import { z } from "zod";
import {
  generatedPlanSchema,
  expandOutputSchema,
  explainOutputSchema,
  gapOutputSchema,
  validateGeneratedPlan,
  PROMPT_VERSION,
  MAX_GENERATED_NODES,
  type GeneratedPlan,
  type ExpandOutput,
  type ExplainOutput,
  type GapOutput,
} from "./ai-schema";

const MODEL = "deepseek-chat";

type ChatMessage = { role: "system" | "user"; content: string };

/**
 * Best-effort JSON extraction from an LLM response. Handles markdown code
 * fences and leading/trailing prose by falling back to the first `{`…`}` span.
 * Throws if nothing parseable is found.
 */
function parseJsonLoose(content: string): unknown {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // Fall back to the outermost object braces.
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new SyntaxError("no-json");
  }
}

/**
 * Calls DeepSeek in JSON mode and records the run in `ai_runs` (best-effort,
 * via the service-role client). Runs only inside server-fn handlers.
 */
async function runDeepSeekJson<T>(opts: {
  action: string;
  messages: ChatMessage[];
  parse: (raw: unknown) => T;
  maxTokens?: number;
  meta: { userId: string; workspaceId: string; documentId?: string; input: unknown };
}): Promise<T> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("AI is not configured on the server (missing DEEPSEEK_API_KEY).");

  const started = Date.now();
  let status: "success" | "error" = "success";
  let errorText: string | null = null;
  let output: unknown = null;
  let tokensIn: number | null = null;
  let tokensOut: number | null = null;

  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        messages: opts.messages,
        temperature: 0.4,
        max_tokens: opts.maxTokens ?? 3000,
        response_format: { type: "json_object" },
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
      choices?: { message?: { content?: string }; finish_reason?: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    tokensIn = json.usage?.prompt_tokens ?? null;
    tokensOut = json.usage?.completion_tokens ?? null;
    const content = json.choices?.[0]?.message?.content ?? "";
    const finishReason = json.choices?.[0]?.finish_reason;
    let raw: unknown;
    try {
      raw = parseJsonLoose(content);
    } catch {
      // A "length" finish means the JSON was cut off before it closed.
      throw new Error(
        finishReason === "length"
          ? "The roadmap was too large and got cut off. Try a narrower goal or fewer hours/week, then generate again."
          : "AI returned malformed JSON. Please try again.",
      );
    }
    output = opts.parse(raw);
    return output as T;
  } catch (err) {
    status = "error";
    errorText = err instanceof Error ? err.message : "Unknown AI error";
    throw err;
  } finally {
    // Best-effort audit log — never blocks or fails the request.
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
        output: (output ?? null) as never,
        tokens_input: tokensIn,
        tokens_output: tokensOut,
        latency_ms: Date.now() - started,
        status,
        error: errorText,
      });
    } catch {
      // swallow logging errors
    }
  }
}

async function requireUser() {
  const { userId } = await auth();
  if (!userId) throw new Error("You must be signed in to use AI.");
  return userId;
}

/* -------------------------------- Generate -------------------------------- */

const generateInput = z.object({
  goal: z.string().min(3).max(1000),
  level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  hoursPerWeek: z.number().min(0).max(168).default(5),
  deadline: z.string().max(40).nullish(),
  workspaceId: z.string().uuid(),
  documentId: z.string().uuid(),
});

export const generateRoadmap = createServerFn({ method: "POST" })
  .validator((d: unknown) => generateInput.parse(d))
  .handler(async ({ data }): Promise<GeneratedPlan> => {
    const userId = await requireUser();
    const system = [
      "You are a senior curriculum and project planner. Produce a structured, dependency-aware roadmap.",
      `Return ONLY JSON matching this shape:`,
      `{"title":string,"summary":string,"assumptions":string[],"phases":[{"title":string,"summary":string,`,
      `"nodes":[{"temporaryId":string,"title":string,"type":"topic|skill|task|milestone|checkpoint",`,
      `"summary":string,"difficulty":"beginner|intermediate|advanced","estimatedHours":number,`,
      `"prerequisiteTemporaryIds":string[],"completionCriteria":string[],"resourceSearchQueries":string[]}]}]}`,
      `Rules: temporaryId values are unique short slugs. prerequisiteTemporaryIds may only reference other temporaryIds in this plan and MUST NOT be circular.`,
      `Keep the whole plan under ${MAX_GENERATED_NODES} nodes. Order phases from foundational to advanced.`,
      `Keep every "summary" to one short sentence and each array to at most 3 items so the JSON stays compact and complete.`,
    ].join(" ");
    const user = [
      `Goal: ${data.goal}`,
      `Learner/team level: ${data.level}`,
      `Time available: ${data.hoursPerWeek} hours/week`,
      data.deadline ? `Target deadline: ${data.deadline}` : "",
      "Tailor scope and estimates to the time available.",
    ]
      .filter(Boolean)
      .join("\n");

    return runDeepSeekJson({
      action: "generate-roadmap",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      parse: (raw) => validateGeneratedPlan(generatedPlanSchema.parse(raw)).plan,
      maxTokens: 8000,
      meta: { userId, workspaceId: data.workspaceId, documentId: data.documentId, input: data },
    });
  });

/* --------------------------------- Expand --------------------------------- */

const expandInput = z.object({
  nodeTitle: z.string().min(1).max(300),
  nodeSummary: z.string().max(2000).nullish(),
  depth: z.enum(["quick", "standard", "deep"]).default("standard"),
  workspaceId: z.string().uuid(),
  documentId: z.string().uuid(),
});

export const expandNode = createServerFn({ method: "POST" })
  .validator((d: unknown) => expandInput.parse(d))
  .handler(async ({ data }): Promise<ExpandOutput> => {
    const userId = await requireUser();
    const count = data.depth === "quick" ? "3-4" : data.depth === "deep" ? "8-12" : "5-7";
    const system = [
      "You break a roadmap node into concrete child steps.",
      `Return ONLY JSON: {"children":[{"temporaryId":string,"title":string,`,
      `"type":"topic|skill|task|milestone|checkpoint","summary":string,`,
      `"difficulty":"beginner|intermediate|advanced","estimatedHours":number,"prerequisiteTemporaryIds":[],`,
      `"completionCriteria":string[],"resourceSearchQueries":string[]}]}`,
      `Produce ${count} children, ordered logically.`,
    ].join(" ");
    const user = `Parent node: ${data.nodeTitle}\n${data.nodeSummary ?? ""}`;
    return runDeepSeekJson({
      action: "expand-node",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      parse: (raw) => expandOutputSchema.parse(raw),
      maxTokens: 2000,
      meta: { userId, workspaceId: data.workspaceId, documentId: data.documentId, input: data },
    });
  });

/* --------------------------------- Explain -------------------------------- */

const explainInput = z.object({
  nodeTitle: z.string().min(1).max(300),
  nodeSummary: z.string().max(2000).nullish(),
  workspaceId: z.string().uuid(),
  documentId: z.string().uuid(),
});

export const explainNode = createServerFn({ method: "POST" })
  .validator((d: unknown) => explainInput.parse(d))
  .handler(async ({ data }): Promise<ExplainOutput> => {
    const userId = await requireUser();
    const system = [
      "Explain a roadmap topic in plain language.",
      `Return ONLY JSON: {"explanation":string,"whyItMatters":string,"prerequisites":string[],`,
      `"examples":string[],"commonMistakes":string[],"completionCheck":string}`,
    ].join(" ");
    const user = `Topic: ${data.nodeTitle}\n${data.nodeSummary ?? ""}`;
    return runDeepSeekJson({
      action: "explain-node",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      parse: (raw) => explainOutputSchema.parse(raw),
      maxTokens: 1500,
      meta: { userId, workspaceId: data.workspaceId, documentId: data.documentId, input: data },
    });
  });

/* ------------------------------ Gap analysis ------------------------------ */

const gapInput = z.object({
  nodes: z
    .array(
      z.object({
        title: z.string(),
        type: z.string(),
        summary: z.string().nullish(),
        prerequisites: z.array(z.string()).default([]),
      }),
    )
    .min(1)
    .max(300),
  workspaceId: z.string().uuid(),
  documentId: z.string().uuid(),
});

export const gapAnalysis = createServerFn({ method: "POST" })
  .validator((d: unknown) => gapInput.parse(d))
  .handler(async ({ data }): Promise<GapOutput> => {
    const userId = await requireUser();
    const system = [
      "You review a roadmap for quality problems.",
      `Return ONLY JSON: {"summary":string,"missingPrerequisites":string[],"duplicateTopics":string[],`,
      `"circularDependencies":string[],"overlyBroadNodes":string[],"unbalancedPhases":string[],`,
      `"unrealisticEstimates":string[]}. Each array item is a short, actionable sentence.`,
    ].join(" ");
    const user =
      "Roadmap nodes (title — type — prerequisites):\n" +
      data.nodes
        .map((n) => `- ${n.title} — ${n.type} — [${n.prerequisites.join(", ")}]`)
        .join("\n");
    return runDeepSeekJson({
      action: "gap-analysis",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      parse: (raw) => gapOutputSchema.parse(raw),
      maxTokens: 1800,
      meta: { userId, workspaceId: data.workspaceId, documentId: data.documentId, input: data },
    });
  });
