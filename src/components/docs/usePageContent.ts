import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/tanstack-react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { SaveStatus } from "@/lib/canvas/types";

const SAVE_DEBOUNCE_MS = 900;

/** Persistence for a page's block tree (page_documents), mirroring useCanvasScene. */
export function usePageContent({
  documentId,
  workspaceId,
}: {
  documentId: string;
  workspaceId: string;
}) {
  const { userId } = useAuth();
  const [status, setStatus] = useState<SaveStatus>("idle");

  const baseVersionRef = useRef(0);
  const pendingRef = useRef(false);
  const latestRef = useRef<unknown[] | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const query = useQuery({
    queryKey: ["page-doc", documentId],
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("page_documents")
        .select("content_json, version")
        .eq("document_id", documentId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (query.data) baseVersionRef.current = query.data.version ?? 0;
  }, [query.data]);

  const doSave = useCallback(async () => {
    const blocks = latestRef.current;
    if (!blocks) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      pendingRef.current = true;
      setStatus("offline");
      return;
    }
    setStatus("saving");
    try {
      const { data: current } = await supabase
        .from("page_documents")
        .select("version")
        .eq("document_id", documentId)
        .maybeSingle();
      const serverVersion = current?.version ?? 0;
      if (serverVersion > baseVersionRef.current) {
        toast.warning("This page changed elsewhere — your latest edits were saved on top.");
      }
      const nextVersion = Math.max(serverVersion, baseVersionRef.current) + 1;
      const { error } = await supabase.from("page_documents").upsert(
        {
          document_id: documentId,
          workspace_id: workspaceId,
          content_json: blocks as unknown as Json,
          version: nextVersion,
          updated_by: userId ?? null,
        },
        { onConflict: "document_id" },
      );
      if (error) throw error;
      baseVersionRef.current = nextVersion;
      pendingRef.current = false;
      setStatus("saved");
    } catch {
      pendingRef.current = true;
      setStatus(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error");
    }
  }, [documentId, workspaceId, userId]);

  const flush = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    void doSave();
  }, [doSave]);

  const onChange = useCallback(
    (blocks: unknown[]) => {
      latestRef.current = blocks;
      pendingRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void doSave();
      }, SAVE_DEBOUNCE_MS);
    },
    [doSave],
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && pendingRef.current) flush();
    };
    const onBeforeUnload = () => {
      if (pendingRef.current) flush();
    };
    const onOnline = () => {
      if (pendingRef.current) flush();
    };
    const onOffline = () => setStatus("offline");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if (pendingRef.current) flush();
    };
  }, [flush]);

  return {
    status,
    isLoading: query.isLoading,
    error: query.error as Error | null,
    initialContent: (query.data?.content_json ?? []) as unknown[],
    onChange,
    flush,
  };
}
