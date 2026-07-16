import { z } from "zod";

/**
 * A string schema that TRUNCATES overly long input down to `max` characters
 * instead of rejecting it. Large documents, pasted content, or verbose context
 * then degrade gracefully rather than throwing a validation error that would
 * otherwise surface to the user as a raw Zod issue list.
 *
 * Pass `min` (default 0) to keep a minimum-length requirement (e.g. non-empty
 * chat messages) — that still errors, but the friendly wrapper below turns it
 * into a readable message.
 */
export function boundedString(max: number, min = 0) {
  const base = min > 0 ? z.string().min(min).max(max) : z.string().max(max);
  return z.preprocess(
    (v) => (typeof v === "string" && v.length > max ? v.slice(0, max) : v),
    base,
  );
}

/**
 * Parse `data` with `schema`, converting any Zod failure into a single friendly
 * Error. The detailed issues are logged server-side for debugging but are never
 * surfaced to the client (which previously showed the raw `[{ code: ... }]`).
 */
export function friendlyValidate<S extends z.ZodTypeAny>(
  schema: S,
  data: unknown,
  message = "Copilot couldn't process that request — it may be too long or malformed. Try a shorter message or a smaller selection.",
): z.infer<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  try {
    // eslint-disable-next-line no-console
    console.error("[ai-validate] invalid input:", JSON.stringify(result.error.issues).slice(0, 600));
  } catch {
    /* ignore logging failures */
  }
  throw new Error(message);
}
