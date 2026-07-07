DROP POLICY IF EXISTS "Members view workspace" ON public.workspaces;

CREATE POLICY "Members or creators view workspace"
ON public.workspaces
FOR SELECT
TO authenticated
USING (
  public.is_workspace_member(id, auth.uid())
  OR created_by = auth.uid()
);

CREATE OR REPLACE FUNCTION public.handle_new_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (NEW.id, NEW.created_by, 'owner')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$function$;