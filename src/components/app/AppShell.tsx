import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/tanstack-react-start";
import { supabase } from "@/integrations/supabase/client";
import { slugify } from "@/lib/workspace";
import { ThemePalette } from "@/components/ThemePalette";
import { toast } from "sonner";
import {
  Boxes,
  Plus,
  ChevronDown,
  ChevronRight,
  LogOut,
  FileText,
  Map as MapIcon,
  Layers,
  MoreHorizontal,
  Pencil,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

type Workspace = { id: string; name: string; slug: string };
type Project = { id: string; name: string; workspace_id: string };
type Doc = {
  id: string;
  name: string;
  type: "canvas" | "roadmap" | "page" | "hybrid";
  project_id: string;
};

type Dialog =
  | { kind: "workspace" }
  | { kind: "project" }
  | { kind: "document"; projectId: string; type: Doc["type"] }
  | { kind: "rename-project"; id: string; current: string }
  | { kind: "rename-document"; id: string; current: string };

type Confirm =
  { kind: "project"; id: string; name: string } | { kind: "document"; id: string; name: string };

export function AppShell({
  workspaceSlug,
  activeDocumentId,
  children,
}: {
  workspaceSlug?: string;
  activeDocumentId?: string;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { userId, signOut: clerkSignOut } = useAuth();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("tb-sidebar-collapsed") === "1";
  });

  useEffect(() => {
    try {
      localStorage.setItem("tb-sidebar-collapsed", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  const workspacesQuery = useQuery({
    queryKey: ["workspaces"],
    queryFn: async (): Promise<Workspace[]> => {
      const { data, error } = await supabase
        .from("workspaces")
        .select("id, name, slug")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const workspaces = workspacesQuery.data ?? [];
  const currentWs = workspaces.find((w) => w.slug === workspaceSlug) ?? workspaces[0] ?? null;

  const projectsQuery = useQuery({
    queryKey: ["projects", currentWs?.id],
    enabled: !!currentWs,
    queryFn: async (): Promise<Project[]> => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, name, workspace_id")
        .eq("workspace_id", currentWs!.id)
        .eq("archived", false)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const docsQuery = useQuery({
    queryKey: ["documents", currentWs?.id],
    enabled: !!currentWs,
    queryFn: async (): Promise<Doc[]> => {
      const { data, error } = await supabase
        .from("documents")
        .select("id, name, type, project_id")
        .eq("workspace_id", currentWs!.id)
        .eq("archived", false)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Doc[];
    },
  });

  const createWorkspace = useMutation({
    mutationFn: async (name: string) => {
      if (!userId) throw new Error("Not signed in");
      const { data, error } = await supabase
        .from("workspaces")
        .insert({ name, slug: slugify(name), created_by: userId })
        .select("id, name, slug")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (ws) => {
      qc.invalidateQueries({ queryKey: ["workspaces"] });
      navigate({ to: "/app/w/$workspaceSlug", params: { workspaceSlug: ws.slug } });
      toast.success("Workspace created");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const createProject = useMutation({
    mutationFn: async (name: string) => {
      if (!currentWs) throw new Error("No workspace");
      if (!userId) throw new Error("Not signed in");
      const { data, error } = await supabase
        .from("projects")
        .insert({ workspace_id: currentWs.id, name, created_by: userId })
        .select("id, name, workspace_id")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", currentWs?.id] });
      toast.success("Project created");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const createDocument = useMutation({
    mutationFn: async (opts: { projectId: string; name: string; type: Doc["type"] }) => {
      if (!currentWs) throw new Error("No workspace");
      if (!userId) throw new Error("Not signed in");
      const { data, error } = await supabase
        .from("documents")
        .insert({
          workspace_id: currentWs.id,
          project_id: opts.projectId,
          name: opts.name,
          type: opts.type,
          created_by: userId,
        })
        .select("id, name, type, project_id")
        .single();
      if (error) throw error;
      return data as Doc;
    },
    onSuccess: (doc) => {
      qc.invalidateQueries({ queryKey: ["documents", currentWs?.id] });
      navigate({ to: "/app/d/$documentId", params: { documentId: doc.id } });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const renameProject = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.from("projects").update({ name }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", currentWs?.id] });
      toast.success("Project renamed");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't rename project"),
  });

  const deleteProject = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("projects").update({ archived: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", currentWs?.id] });
      qc.invalidateQueries({ queryKey: ["documents", currentWs?.id] });
      toast.success("Project deleted");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't delete project"),
  });

  const renameDocument = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.from("documents").update({ name }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_r, { id }) => {
      qc.invalidateQueries({ queryKey: ["documents", currentWs?.id] });
      qc.invalidateQueries({ queryKey: ["document", id] });
      toast.success("Renamed");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't rename"),
  });

  const deleteDocument = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("documents").update({ archived: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_r, id) => {
      qc.invalidateQueries({ queryKey: ["documents", currentWs?.id] });
      toast.success("Deleted");
      // If the deleted doc is the one being viewed, step back to the workspace.
      if (activeDocumentId === id) {
        navigate({ to: "/app/w/$workspaceSlug", params: { workspaceSlug: currentWs!.slug } });
      }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't delete"),
  });

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await clerkSignOut();
    navigate({ to: "/", replace: true });
  };

  // No workspace yet — show onboarding
  if (workspacesQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-sm text-[var(--text-tertiary)]">Loading…</div>
      </div>
    );
  }

  if (!currentWs) {
    return <FirstWorkspace onCreate={(name) => createWorkspace.mutate(name)} />;
  }

  return (
    <div className="app-bg flex h-screen bg-background text-foreground">
      {collapsed ? (
        <aside className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-border bg-[var(--sidebar)] py-2">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-foreground"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          <span
            className="mt-1 inline-flex h-7 w-7 items-center justify-center rounded bg-primary text-primary-foreground"
            title={currentWs.name}
          >
            <Boxes className="h-3.5 w-3.5" />
          </span>
          <button
            type="button"
            onClick={() => setDialog({ kind: "project" })}
            aria-label="New project"
            title="New project"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-foreground"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="mt-auto flex flex-col items-center gap-1">
            <ThemePalette align="start" />
            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>
      ) : (
        <aside className="flex w-[260px] shrink-0 flex-col border-r border-border bg-[var(--sidebar)]">
          <WorkspaceSwitcher
          workspaces={workspaces}
          current={currentWs}
          onNewWorkspace={() => setDialog({ kind: "workspace" })}
          onSelect={(slug) =>
            navigate({ to: "/app/w/$workspaceSlug", params: { workspaceSlug: slug } })
          }
        />
        <div className="flex-1 overflow-y-auto px-2 py-2">
          <div className="mb-1 flex items-center justify-between px-2 py-1.5 text-xs font-medium text-[var(--text-tertiary)]">
            <span>PROJECTS</span>
            <button
              type="button"
              onClick={() => setDialog({ kind: "project" })}
              className="rounded p-0.5 hover:bg-[var(--surface-hover)]"
              aria-label="New project"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {projectsQuery.isLoading ? (
            <div className="px-2 py-4 text-xs text-[var(--text-tertiary)]">Loading…</div>
          ) : (projectsQuery.data ?? []).length === 0 ? (
            <div className="px-2 py-6 text-center text-xs text-[var(--text-tertiary)]">
              No projects yet.
              <br />
              Create one to start.
            </div>
          ) : (
            (projectsQuery.data ?? []).map((p) => (
              <ProjectNode
                key={p.id}
                project={p}
                documents={(docsQuery.data ?? []).filter((d) => d.project_id === p.id)}
                activeDocumentId={activeDocumentId}
                onNewDoc={(type) => setDialog({ kind: "document", projectId: p.id, type })}
                onRename={() => setDialog({ kind: "rename-project", id: p.id, current: p.name })}
                onDelete={() => setConfirm({ kind: "project", id: p.id, name: p.name })}
                onRenameDoc={(doc) =>
                  setDialog({ kind: "rename-document", id: doc.id, current: doc.name })
                }
                onDeleteDoc={(doc) => setConfirm({ kind: "document", id: doc.id, name: doc.name })}
              />
            ))
          )}
        </div>

          <div className="flex items-center gap-2 border-t border-border p-2">
            <button
              type="button"
              onClick={signOut}
              className="flex flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-foreground"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
            <ThemePalette align="start" />
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-foreground"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>
        </aside>
      )}

      <main className="flex min-w-0 flex-1 flex-col">{children}</main>

      {dialog && (
        <NameDialog
          config={dialog}
          pending={
            createWorkspace.isPending ||
            createProject.isPending ||
            createDocument.isPending ||
            renameProject.isPending ||
            renameDocument.isPending
          }
          onClose={() => setDialog(null)}
          onSubmit={(name) => {
            switch (dialog.kind) {
              case "workspace":
                createWorkspace.mutate(name);
                break;
              case "project":
                createProject.mutate(name);
                break;
              case "document":
                createDocument.mutate({ projectId: dialog.projectId, name, type: dialog.type });
                break;
              case "rename-project":
                renameProject.mutate({ id: dialog.id, name });
                break;
              case "rename-document":
                renameDocument.mutate({ id: dialog.id, name });
                break;
            }
            setDialog(null);
          }}
        />
      )}

      {confirm && (
        <ConfirmDialog
          confirm={confirm}
          pending={deleteProject.isPending || deleteDocument.isPending}
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm.kind === "project") deleteProject.mutate(confirm.id);
            else deleteDocument.mutate(confirm.id);
            setConfirm(null);
          }}
        />
      )}
    </div>
  );
}

function NameDialog({
  config,
  pending,
  onSubmit,
  onClose,
}: {
  config: Dialog;
  pending: boolean;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const meta = ((): {
    title: string;
    label: string;
    placeholder: string;
    initial: string;
    submit: string;
    rename: boolean;
  } => {
    switch (config.kind) {
      case "workspace":
        return {
          title: "Create workspace",
          label: "Workspace name",
          placeholder: "e.g. Acme Product",
          initial: "",
          submit: "Create",
          rename: false,
        };
      case "project":
        return {
          title: "New project",
          label: "Project name",
          placeholder: "e.g. Marketing site",
          initial: "",
          submit: "Create",
          rename: false,
        };
      case "document":
        return {
          title: `New ${config.type}`,
          label: "Name",
          placeholder: `Untitled ${config.type}`,
          initial: `Untitled ${config.type}`,
          submit: "Create",
          rename: false,
        };
      case "rename-project":
        return {
          title: "Rename project",
          label: "Project name",
          placeholder: "Project name",
          initial: config.current,
          submit: "Save",
          rename: true,
        };
      case "rename-document":
        return {
          title: "Rename",
          label: "Name",
          placeholder: "Name",
          initial: config.current,
          submit: "Save",
          rename: true,
        };
    }
  })();
  const [value, setValue] = useState(meta.initial);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={meta.title}
      >
        <div className="mb-4 inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          {meta.rename ? <Pencil className="h-4 w-4" /> : <Boxes className="h-4 w-4" />}
        </div>
        <h2 className="text-lg font-semibold tracking-tight">{meta.title}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = value.trim();
            if (name && !pending) onSubmit(name);
          }}
          className="mt-4 space-y-3"
        >
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
              {meta.label}
            </span>
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onFocus={(e) => e.target.select()}
              placeholder={meta.placeholder}
              className="w-full rounded-lg border border-input bg-surface px-3 py-2.5 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
            />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!value.trim() || pending}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              {meta.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function WorkspaceSwitcher({
  workspaces,
  current,
  onNewWorkspace,
  onSelect,
}: {
  workspaces: Workspace[];
  current: Workspace;
  onNewWorkspace: () => void;
  onSelect: (slug: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative border-b border-border p-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-[var(--surface-hover)]"
      >
        <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-primary text-primary-foreground">
          <Boxes className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{current.name}</span>
        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
      </button>
      {open && (
        <div className="absolute left-2 right-2 top-full z-30 mt-1 rounded-lg border border-border bg-popover p-1 shadow-lg">
          {workspaces.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => {
                onSelect(w.slug);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[var(--surface-hover)]"
            >
              <Boxes className="h-3.5 w-3.5 text-primary" /> {w.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onNewWorkspace();
              setOpen(false);
            }}
            className="mt-1 flex w-full items-center gap-2 rounded border-t border-border px-2 py-1.5 pt-2 text-left text-sm text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> New workspace
          </button>
        </div>
      )}
    </div>
  );
}

function ProjectNode({
  project,
  documents,
  activeDocumentId,
  onNewDoc,
  onRename,
  onDelete,
  onRenameDoc,
  onDeleteDoc,
}: {
  project: Project;
  documents: Doc[];
  activeDocumentId?: string;
  onNewDoc: (type: Doc["type"]) => void;
  onRename: () => void;
  onDelete: () => void;
  onRenameDoc: (doc: Doc) => void;
  onDeleteDoc: (doc: Doc) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [addMenu, setAddMenu] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!addMenu) return;
    const onDoc = (e: MouseEvent) => {
      if (addRef.current && !addRef.current.contains(e.target as Node)) setAddMenu(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [addMenu]);

  return (
    <div className="mb-1">
      <div className="group flex items-center gap-1 rounded-md px-1 py-1 hover:bg-[var(--surface-hover)]">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="rounded p-0.5 text-[var(--text-tertiary)]"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
        <span className="flex-1 truncate text-sm font-medium">{project.name}</span>
        <div className="flex items-center opacity-0 group-hover:opacity-100">
          <div className="relative" ref={addRef}>
            <button
              type="button"
              onClick={() => setAddMenu((v) => !v)}
              className="rounded p-0.5 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)]"
              aria-label="Add document"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            {addMenu && (
              <div className="absolute right-0 top-full z-20 mt-1 w-40 rounded-md border border-border bg-popover p-1 shadow-lg">
                {(
                  [
                    ["hybrid", "Hybrid", Layers],
                    ["canvas", "Canvas", Boxes],
                    ["roadmap", "Roadmap", MapIcon],
                    ["page", "Page", FileText],
                  ] as const
                ).map(([t, label, Icon]) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setAddMenu(false);
                      onNewDoc(t);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[var(--surface-hover)]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[var(--text-tertiary)]" /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <RowMenu
            label={`Project options for ${project.name}`}
            onRename={onRename}
            onDelete={onDelete}
          />
        </div>
      </div>
      {expanded && (
        <div className="ml-5 space-y-0.5">
          {documents.length === 0 ? (
            <div className="px-2 py-1 text-xs text-[var(--text-tertiary)]">Empty</div>
          ) : (
            documents.map((d) => (
              <div
                key={d.id}
                className={`group/doc flex items-center gap-1 rounded-md pr-1 ${
                  activeDocumentId === d.id
                    ? "bg-[var(--surface-hover)]"
                    : "hover:bg-[var(--surface-hover)]"
                }`}
              >
                <Link
                  to="/app/d/$documentId"
                  params={{ documentId: d.id }}
                  className={`flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-sm ${
                    activeDocumentId === d.id ? "font-medium" : ""
                  }`}
                >
                  <DocIcon type={d.type} />
                  <span className="truncate">{d.name}</span>
                </Link>
                <div className="opacity-0 group-hover/doc:opacity-100">
                  <RowMenu
                    label={`Options for ${d.name}`}
                    onRename={() => onRenameDoc(d)}
                    onDelete={() => onDeleteDoc(d)}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** Hover kebab menu with Rename / Delete for a sidebar row. */
function RowMenu({
  label,
  onRename,
  onDelete,
}: {
  label: string;
  onRename: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="rounded p-0.5 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)]"
        aria-label={label}
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-36 rounded-md border border-border bg-popover p-1 shadow-lg">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              onRename();
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-[var(--surface-hover)]"
          >
            <Pencil className="h-3.5 w-3.5 text-[var(--text-tertiary)]" /> Rename
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setOpen(false);
              onDelete();
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

function ConfirmDialog({
  confirm,
  pending,
  onConfirm,
  onClose,
}: {
  confirm: Confirm;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const isProject = confirm.kind === "project";
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Confirm delete"
      >
        <div className="mb-4 inline-flex h-8 w-8 items-center justify-center rounded-md bg-destructive/15 text-destructive">
          <Trash2 className="h-4 w-4" />
        </div>
        <h2 className="text-lg font-semibold tracking-tight">
          Delete {isProject ? "project" : "document"}?
        </h2>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          <span className="font-medium text-foreground">{confirm.name}</span>
          {isProject
            ? " and its documents will be removed from the sidebar. This can be restored from the database if needed."
            : " will be removed from the sidebar. This can be restored from the database if needed."}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:opacity-90 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

function DocIcon({ type }: { type: Doc["type"] }) {
  const cls = "h-3.5 w-3.5 text-[var(--text-tertiary)]";
  if (type === "canvas") return <Boxes className={cls} />;
  if (type === "roadmap") return <MapIcon className={cls} />;
  if (type === "page") return <FileText className={cls} />;
  return <Layers className={cls} />;
}

function FirstWorkspace({ onCreate }: { onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--surface-subtle)] px-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 shadow-sm">
        <div className="mb-4 inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Boxes className="h-4 w-4" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Create your first workspace</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          A workspace is where your team's projects, canvases, and roadmaps live.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onCreate(name.trim());
          }}
          className="mt-6 space-y-3"
        >
          <input
            autoFocus
            required
            placeholder="e.g. Acme Product"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-input bg-surface px-3 py-2.5 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-[var(--primary-hover)]"
          >
            Create workspace
          </button>
        </form>
      </div>
    </div>
  );
}
