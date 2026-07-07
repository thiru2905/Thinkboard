-- =====================================================================
-- DEV MODE: adapt schema for Clerk auth without Supabase-native auth.
--
-- Clerk user IDs are opaque text ("user_xxx"), not UUIDs, and Supabase does
-- not validate Clerk tokens unless Clerk is registered as a third-party auth
-- provider in the dashboard. Until that is configured, this migration:
--   1. Drops all RLS policies and disables RLS on public tables.
--   2. Drops every FK that references auth.users.
--   3. Converts user-id columns from uuid -> text so Clerk IDs fit.
--   4. Grants table access to the anon role (the publishable key's role).
--
-- SECURITY: this makes the database open to anyone holding the publishable
-- key. It is intended for local/dev use. To harden for production, register
-- Clerk as a Supabase third-party auth provider and re-introduce RLS keyed on
-- auth.jwt()->>'sub'.
-- =====================================================================

-- 1. Drop all policies on public tables.
DO $$
DECLARE pol record;
BEGIN
  FOR pol IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
  END LOOP;
END $$;

-- 2. Disable RLS on all public tables.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- 3. Drop all foreign keys that reference auth.users.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT rel.relname AS tbl, con.conname AS name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = rel.relnamespace
    WHERE con.contype = 'f'
      AND n.nspname = 'public'
      AND con.confrelid = 'auth.users'::regclass
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', c.tbl, c.name);
  END LOOP;
END $$;

-- Drop helper functions that reference the columns being retyped.
DROP FUNCTION IF EXISTS public.is_workspace_member(uuid, uuid);
DROP FUNCTION IF EXISTS public.workspace_role_of(uuid, uuid);
DROP FUNCTION IF EXISTS public.can_edit_workspace(uuid, uuid);
DROP FUNCTION IF EXISTS public.can_admin_workspace(uuid, uuid);
DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role);

-- 4. Convert user-id columns to text.
ALTER TABLE public.profiles ALTER COLUMN id TYPE text USING id::text;
ALTER TABLE public.user_roles ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.workspaces ALTER COLUMN created_by TYPE text USING created_by::text;
ALTER TABLE public.workspace_members ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.projects ALTER COLUMN created_by TYPE text USING created_by::text;
ALTER TABLE public.documents ALTER COLUMN created_by TYPE text USING created_by::text;
ALTER TABLE public.canvas_scenes ALTER COLUMN updated_by TYPE text USING updated_by::text;
ALTER TABLE public.roadmap_nodes ALTER COLUMN created_by TYPE text USING created_by::text;
ALTER TABLE public.roadmap_nodes ALTER COLUMN owner_id TYPE text USING owner_id::text;
ALTER TABLE public.ai_runs ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.page_documents ALTER COLUMN updated_by TYPE text USING updated_by::text;
ALTER TABLE public.page_snapshots ALTER COLUMN created_by TYPE text USING created_by::text;
ALTER TABLE public.project_collaborators ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.project_collaborators ALTER COLUMN invited_by TYPE text USING invited_by::text;
ALTER TABLE public.shares ALTER COLUMN created_by TYPE text USING created_by::text;
ALTER TABLE public.shares ALTER COLUMN invited_user_id TYPE text USING invited_user_id::text;

-- Recreate helper functions with text user ids (kept for future re-enable of RLS).
CREATE OR REPLACE FUNCTION public.is_workspace_member(_workspace_id uuid, _user_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS(SELECT 1 FROM public.workspace_members WHERE workspace_id = _workspace_id AND user_id = _user_id);
$$;
CREATE OR REPLACE FUNCTION public.workspace_role_of(_workspace_id uuid, _user_id text)
RETURNS public.workspace_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.workspace_members WHERE workspace_id = _workspace_id AND user_id = _user_id;
$$;
CREATE OR REPLACE FUNCTION public.can_edit_workspace(_workspace_id uuid, _user_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.workspace_role_of(_workspace_id, _user_id) IN ('owner','admin','editor');
$$;
CREATE OR REPLACE FUNCTION public.can_admin_workspace(_workspace_id uuid, _user_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.workspace_role_of(_workspace_id, _user_id) IN ('owner','admin');
$$;

-- 5. Grant the anon role (publishable key) access to all public tables.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO anon', t.tablename);
  END LOOP;
END $$;
GRANT USAGE ON SCHEMA public TO anon;
