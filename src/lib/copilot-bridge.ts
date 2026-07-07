import { useSyncExternalStore } from "react";
import type { CopilotAction } from "@/lib/copilot";

/**
 * Lightweight singleton bridge that lets the right-hand Copilot chat act on
 * whichever document is currently open. The active editor (page / roadmap /
 * canvas) registers a handler on mount; the Copilot reads it to (a) summarize
 * current content for the model and (b) apply a confirmed action.
 *
 * Only one document is open at a time, so a module-level singleton is simpler
 * and cheaper than threading refs through the route tree.
 */

export type CopilotDocKind = "page" | "roadmap" | "canvas";

export interface CopilotDocApi {
  kind: CopilotDocKind;
  /** Short plain-text summary of the current content, for model context. */
  summarize: () => Promise<string> | string;
  /** Apply a user-confirmed action. Returns a human summary of what changed. */
  apply: (action: CopilotAction) => Promise<string>;
}

let current: CopilotDocApi | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

/**
 * Register the active document handler. Returns an unregister function that
 * only clears the slot if it still points at this handler — so a slow unmount
 * can't wipe a handler that a freshly-mounted document already installed.
 */
export function registerCopilotDoc(api: CopilotDocApi): () => void {
  current = api;
  emit();
  return () => {
    if (current === api) {
      current = null;
      emit();
    }
  };
}

export function getCopilotDoc(): CopilotDocApi | null {
  return current;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useCopilotDoc(): CopilotDocApi | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
