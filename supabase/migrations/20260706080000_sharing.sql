-- Sharing & collaboration limits module.
-- Adds document/project sharing, public links, and plan-based limits.

-- Plan tier on the workspace (billing enforces payment; this drives limits).
CREATE TYPE public.billing_plan AS ENUM ('free', 'pro', 'team');
ALTER TABLE public.workspaces ADD COLUMN IF NOT EXISTS plan public.billing_plan NOT NULL DEFAULT 'free';

CREATE TYPE public.collaborator_role AS ENUM ('editor', 'commenter', 'viewer');
CREATE TYPE public.share_resource_type AS ENUM ('project', 'document', 'frame', 'node');
CREATE TYPE public.share_visibility AS ENUM ('private', 'invite_only', 'public');
CREATE TYPE public.share_permission AS ENUM ('view', 'comment', 'edit');

-- Config table, one row per plan tier (§5). Read server-side to enforce limits.
CREATE TABLE public.plan_limits (
  plan public.billing_plan PRIMARY KEY,
  max_shared_projects INTEGER,               -- null = unlimited
  max_collaborators_per_project INTEGER,     -- null = unlimited
  public_links_allowed BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.plan_limits TO authenticated;
GRANT ALL ON public.plan_limits TO service_role;
ALTER TABLE public.plan_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone authenticated reads plan limits" ON public.plan_limits FOR SELECT TO authenticated USING (true);

INSERT INTO public.plan_limits (plan, max_shared_projects, max_collaborators_per_project, public_links_allowed) VALUES
  ('free', 1, 2, true),
  ('pro', 5, 10, true),
  ('team', NULL, NULL, true);

-- Whole-project access (sharing level B).
CREATE TABLE public.project_collaborators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  invited_email TEXT,
  role public.collaborator_role NOT NULL DEFAULT 'viewer',
  invited_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  invited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_project_collab_user ON public.project_collaborators(project_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX uq_project_collab_email ON public.project_collaborators(project_id, invited_email) WHERE invited_email IS NOT NULL;
CREATE INDEX idx_project_collab_project ON public.project_collaborators(project_id);
CREATE INDEX idx_project_collab_user ON public.project_collaborators(user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_collaborators TO authenticated;
GRANT ALL ON public.project_collaborators TO service_role;
ALTER TABLE public.project_collaborators ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view collaborators" ON public.project_collaborators FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()) OR user_id = auth.uid());
CREATE POLICY "Admins manage collaborators" ON public.project_collaborators FOR ALL TO authenticated
  USING (public.can_admin_workspace(workspace_id, auth.uid()))
  WITH CHECK (public.can_admin_workspace(workspace_id, auth.uid()));

-- Single-resource grants + public links (sharing level A).
CREATE TABLE public.shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  resource_type public.share_resource_type NOT NULL,
  resource_id UUID NOT NULL,
  visibility public.share_visibility NOT NULL DEFAULT 'invite_only',
  permission public.share_permission NOT NULL DEFAULT 'view',
  public_slug TEXT UNIQUE,
  password_hash TEXT,
  invited_email TEXT,
  invited_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_shares_resource ON public.shares(resource_type, resource_id);
CREATE INDEX idx_shares_workspace ON public.shares(workspace_id);
CREATE UNIQUE INDEX uq_shares_slug ON public.shares(public_slug) WHERE public_slug IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shares TO authenticated;
GRANT ALL ON public.shares TO service_role;
ALTER TABLE public.shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view shares" ON public.shares FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()) OR invited_user_id = auth.uid());
CREATE POLICY "Admins manage shares" ON public.shares FOR ALL TO authenticated
  USING (public.can_admin_workspace(workspace_id, auth.uid()))
  WITH CHECK (public.can_admin_workspace(workspace_id, auth.uid()));
