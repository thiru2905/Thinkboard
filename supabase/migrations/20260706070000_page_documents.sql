-- Docs module storage: block-tree JSON per page document + version snapshots.
-- Mirrors the canvas_scenes storage + RLS pattern (one row per document).

CREATE TABLE public.page_documents (
  document_id UUID PRIMARY KEY REFERENCES public.documents(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  content_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 0,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_page_documents_workspace ON public.page_documents(workspace_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_documents TO authenticated;
GRANT ALL ON public.page_documents TO service_role;
ALTER TABLE public.page_documents ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_page_documents_updated_at BEFORE UPDATE ON public.page_documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Members view pages" ON public.page_documents FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Editors upsert pages" ON public.page_documents FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Editors update pages" ON public.page_documents FOR UPDATE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Editors delete pages" ON public.page_documents FOR DELETE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));

CREATE TABLE public.page_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  content_json JSONB NOT NULL,
  label TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_page_snapshots_document ON public.page_snapshots(document_id, created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.page_snapshots TO authenticated;
GRANT ALL ON public.page_snapshots TO service_role;
ALTER TABLE public.page_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view snapshots" ON public.page_snapshots FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Editors create snapshots" ON public.page_snapshots FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_workspace(workspace_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "Editors delete snapshots" ON public.page_snapshots FOR DELETE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));
