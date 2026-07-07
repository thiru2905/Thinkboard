
-- =====================================================================
-- ENUMS
-- =====================================================================
CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TYPE public.workspace_role AS ENUM ('owner', 'admin', 'editor', 'commenter', 'viewer');
CREATE TYPE public.document_type AS ENUM ('canvas', 'roadmap', 'page', 'hybrid');
CREATE TYPE public.roadmap_node_type AS ENUM ('topic','skill','task','milestone','phase','checkpoint','resource','group');
CREATE TYPE public.roadmap_node_status AS ENUM ('not_started','in_progress','blocked','complete','skipped');
CREATE TYPE public.roadmap_edge_type AS ENUM ('prerequisite','next','parent_child','related','optional','alternative','blocks','supports');
CREATE TYPE public.ai_run_status AS ENUM ('pending','success','error');

-- =====================================================================
-- UTILITY: updated_at trigger fn
-- =====================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

-- =====================================================================
-- PROFILES
-- =====================================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profiles readable by signed-in users" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =====================================================================
-- USER_ROLES (global roles, kept separate for security)
-- =====================================================================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

-- =====================================================================
-- WORKSPACES
-- =====================================================================
CREATE TABLE public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspaces TO authenticated;
GRANT ALL ON public.workspaces TO service_role;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_workspaces_updated_at BEFORE UPDATE ON public.workspaces FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- WORKSPACE MEMBERS
-- =====================================================================
CREATE TABLE public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.workspace_role NOT NULL DEFAULT 'editor',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(workspace_id, user_id)
);
CREATE INDEX idx_workspace_members_user ON public.workspace_members(user_id);
CREATE INDEX idx_workspace_members_workspace ON public.workspace_members(workspace_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_members TO authenticated;
GRANT ALL ON public.workspace_members TO service_role;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;

-- Security-definer helpers (avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.is_workspace_member(_workspace_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS(SELECT 1 FROM public.workspace_members WHERE workspace_id = _workspace_id AND user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.workspace_role_of(_workspace_id UUID, _user_id UUID)
RETURNS public.workspace_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.workspace_members WHERE workspace_id = _workspace_id AND user_id = _user_id;
$$;

CREATE OR REPLACE FUNCTION public.can_edit_workspace(_workspace_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.workspace_role_of(_workspace_id, _user_id) IN ('owner','admin','editor');
$$;

CREATE OR REPLACE FUNCTION public.can_admin_workspace(_workspace_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.workspace_role_of(_workspace_id, _user_id) IN ('owner','admin');
$$;

-- Workspaces RLS
CREATE POLICY "Members view workspace" ON public.workspaces FOR SELECT TO authenticated
  USING (public.is_workspace_member(id, auth.uid()));
CREATE POLICY "Anyone can create a workspace" ON public.workspaces FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Admins update workspace" ON public.workspaces FOR UPDATE TO authenticated
  USING (public.can_admin_workspace(id, auth.uid()));
CREATE POLICY "Owners delete workspace" ON public.workspaces FOR DELETE TO authenticated
  USING (public.workspace_role_of(id, auth.uid()) = 'owner');

-- Auto-create owner member row when a workspace is inserted
CREATE OR REPLACE FUNCTION public.handle_new_workspace()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (NEW.id, NEW.created_by, 'owner')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_workspace_created AFTER INSERT ON public.workspaces FOR EACH ROW EXECUTE FUNCTION public.handle_new_workspace();

-- Workspace members RLS
CREATE POLICY "Members view members" ON public.workspace_members FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Admins add members" ON public.workspace_members FOR INSERT TO authenticated
  WITH CHECK (public.can_admin_workspace(workspace_id, auth.uid()) OR user_id = auth.uid());
CREATE POLICY "Admins update members" ON public.workspace_members FOR UPDATE TO authenticated
  USING (public.can_admin_workspace(workspace_id, auth.uid()));
CREATE POLICY "Admins remove members" ON public.workspace_members FOR DELETE TO authenticated
  USING (public.can_admin_workspace(workspace_id, auth.uid()) OR user_id = auth.uid());

-- =====================================================================
-- PROJECTS
-- =====================================================================
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_projects_workspace ON public.projects(workspace_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_projects_updated_at BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Members view projects" ON public.projects FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Editors create projects" ON public.projects FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_workspace(workspace_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "Editors update projects" ON public.projects FOR UPDATE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Admins delete projects" ON public.projects FOR DELETE TO authenticated
  USING (public.can_admin_workspace(workspace_id, auth.uid()));

-- =====================================================================
-- DOCUMENTS
-- =====================================================================
CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type public.document_type NOT NULL DEFAULT 'hybrid',
  icon TEXT,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_documents_project ON public.documents(project_id);
CREATE INDEX idx_documents_workspace ON public.documents(workspace_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_documents_updated_at BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Members view documents" ON public.documents FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Editors create documents" ON public.documents FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_workspace(workspace_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "Editors update documents" ON public.documents FOR UPDATE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Editors delete documents" ON public.documents FOR DELETE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));

-- =====================================================================
-- CANVAS SCENES (Excalidraw payload)
-- =====================================================================
CREATE TABLE public.canvas_scenes (
  document_id UUID PRIMARY KEY REFERENCES public.documents(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  scene_json JSONB NOT NULL DEFAULT '{"elements":[]}'::jsonb,
  app_state_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  files_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  version BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.canvas_scenes TO authenticated;
GRANT ALL ON public.canvas_scenes TO service_role;
ALTER TABLE public.canvas_scenes ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_canvas_scenes_updated_at BEFORE UPDATE ON public.canvas_scenes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Members view canvas" ON public.canvas_scenes FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Editors upsert canvas" ON public.canvas_scenes FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Editors update canvas" ON public.canvas_scenes FOR UPDATE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Editors delete canvas" ON public.canvas_scenes FOR DELETE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));

-- =====================================================================
-- ROADMAP NODES
-- =====================================================================
CREATE TABLE public.roadmap_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  parent_node_id UUID REFERENCES public.roadmap_nodes(id) ON DELETE SET NULL,
  canvas_element_id TEXT,
  type public.roadmap_node_type NOT NULL DEFAULT 'topic',
  title TEXT NOT NULL,
  summary TEXT,
  body JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.roadmap_node_status NOT NULL DEFAULT 'not_started',
  progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  difficulty SMALLINT,
  effort_value NUMERIC,
  effort_unit TEXT,
  priority SMALLINT,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  start_at TIMESTAMPTZ,
  due_at TIMESTAMPTZ,
  position_x NUMERIC NOT NULL DEFAULT 0,
  position_y NUMERIC NOT NULL DEFAULT 0,
  width NUMERIC,
  height NUMERIC,
  collapsed BOOLEAN NOT NULL DEFAULT false,
  locked BOOLEAN NOT NULL DEFAULT false,
  style JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_roadmap_nodes_document ON public.roadmap_nodes(document_id);
CREATE INDEX idx_roadmap_nodes_workspace ON public.roadmap_nodes(workspace_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roadmap_nodes TO authenticated;
GRANT ALL ON public.roadmap_nodes TO service_role;
ALTER TABLE public.roadmap_nodes ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_roadmap_nodes_updated_at BEFORE UPDATE ON public.roadmap_nodes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Members view nodes" ON public.roadmap_nodes FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Editors insert nodes" ON public.roadmap_nodes FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_workspace(workspace_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "Editors update nodes" ON public.roadmap_nodes FOR UPDATE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Editors delete nodes" ON public.roadmap_nodes FOR DELETE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));

-- =====================================================================
-- ROADMAP EDGES
-- =====================================================================
CREATE TABLE public.roadmap_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  source_node_id UUID NOT NULL REFERENCES public.roadmap_nodes(id) ON DELETE CASCADE,
  target_node_id UUID NOT NULL REFERENCES public.roadmap_nodes(id) ON DELETE CASCADE,
  type public.roadmap_edge_type NOT NULL DEFAULT 'next',
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(source_node_id, target_node_id, type)
);
CREATE INDEX idx_roadmap_edges_document ON public.roadmap_edges(document_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roadmap_edges TO authenticated;
GRANT ALL ON public.roadmap_edges TO service_role;
ALTER TABLE public.roadmap_edges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view edges" ON public.roadmap_edges FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Editors insert edges" ON public.roadmap_edges FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Editors update edges" ON public.roadmap_edges FOR UPDATE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));
CREATE POLICY "Editors delete edges" ON public.roadmap_edges FOR DELETE TO authenticated
  USING (public.can_edit_workspace(workspace_id, auth.uid()));

-- =====================================================================
-- AI RUNS (audit log)
-- =====================================================================
CREATE TABLE public.ai_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  document_id UUID REFERENCES public.documents(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT,
  input JSONB NOT NULL DEFAULT '{}'::jsonb,
  output JSONB,
  operations JSONB,
  tokens_input INTEGER,
  tokens_output INTEGER,
  latency_ms INTEGER,
  status public.ai_run_status NOT NULL DEFAULT 'pending',
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ai_runs_workspace ON public.ai_runs(workspace_id);
CREATE INDEX idx_ai_runs_user ON public.ai_runs(user_id);
GRANT SELECT, INSERT ON public.ai_runs TO authenticated;
GRANT ALL ON public.ai_runs TO service_role;
ALTER TABLE public.ai_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view ai runs" ON public.ai_runs FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "Members create ai runs" ON public.ai_runs FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()) AND user_id = auth.uid());
