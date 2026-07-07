import { createServerFn } from "@tanstack/react-start";
import { auth } from "@clerk/tanstack-react-start/server";
import { z } from "zod";
import { ShareError, makeShareError, type SharingUsage } from "./types";
import type { Database, Json } from "@/integrations/supabase/types";

type ShareRow = Database["public"]["Tables"]["shares"]["Row"];
type ShareUpdate = Database["public"]["Tables"]["shares"]["Update"];
export type SanitizedShare = Omit<ShareRow, "password_hash"> & { hasPassword: boolean };

/* ------------------------------- server utils ---------------------------- */

async function getAdmin() {
  const m = await import("@/integrations/supabase/client.server");
  return m.supabaseAdmin;
}

async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw makeShareError(ShareError.NOT_AUTHORIZED, "You must be signed in.");
  return userId;
}

type Admin = Awaited<ReturnType<typeof getAdmin>>;

async function workspaceRole(
  admin: Admin,
  workspaceId: string,
  userId: string,
): Promise<string | null> {
  const { data: member } = await admin
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (member?.role) return member.role;
  const { data: ws } = await admin
    .from("workspaces")
    .select("created_by")
    .eq("id", workspaceId)
    .maybeSingle();
  return ws?.created_by === userId ? "owner" : null;
}

const isAdminRole = (role: string | null) => role === "owner" || role === "admin";

async function projectContext(admin: Admin, projectId: string) {
  const { data } = await admin
    .from("projects")
    .select("id, workspace_id")
    .eq("id", projectId)
    .maybeSingle();
  if (!data) throw makeShareError(ShareError.NOT_FOUND, "Project not found.");
  return data;
}

async function documentContext(admin: Admin, documentId: string) {
  const { data } = await admin
    .from("documents")
    .select("id, name, type, project_id, workspace_id")
    .eq("id", documentId)
    .maybeSingle();
  if (!data) throw makeShareError(ShareError.NOT_FOUND, "Document not found.");
  return data;
}

async function assertAdmin(admin: Admin, workspaceId: string, userId: string) {
  const role = await workspaceRole(admin, workspaceId, userId);
  if (!isAdminRole(role))
    throw makeShareError(
      ShareError.NOT_AUTHORIZED,
      "Only workspace owners/admins can manage sharing.",
    );
}

async function assertMember(admin: Admin, workspaceId: string, userId: string) {
  const role = await workspaceRole(admin, workspaceId, userId);
  if (!role)
    throw makeShareError(ShareError.NOT_AUTHORIZED, "You don't have access to this workspace.");
}

function genSlug(bytes: Uint8Array): string {
  let s = "";
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return s;
}

async function hashPassword(pw: string): Promise<string> {
  const crypto = await import("node:crypto");
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const crypto = await import("node:crypto");
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const computed = crypto.scryptSync(pw, salt, 64).toString("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(computed, "hex"));
  } catch {
    return false;
  }
}

async function randomSlug(): Promise<string> {
  const crypto = await import("node:crypto");
  return genSlug(crypto.randomBytes(24));
}

async function planLimitsFor(admin: Admin, workspaceId: string) {
  const { data: ws } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .maybeSingle();
  const plan = (ws?.plan ?? "free") as SharingUsage["plan"];
  const { data: limits } = await admin
    .from("plan_limits")
    .select("*")
    .eq("plan", plan)
    .maybeSingle();
  return {
    plan,
    maxSharedProjects: limits?.max_shared_projects ?? null,
    maxCollaboratorsPerProject: limits?.max_collaborators_per_project ?? null,
    publicLinksAllowed: limits?.public_links_allowed ?? false,
  };
}

/** Set of project ids in the workspace that currently have sharing enabled (§5.1). */
async function sharedProjectIds(admin: Admin, workspaceId: string): Promise<Set<string>> {
  const nowIso = new Date().toISOString();
  const [collabs, shares, docs] = await Promise.all([
    admin.from("project_collaborators").select("project_id").eq("workspace_id", workspaceId),
    admin
      .from("shares")
      .select("resource_type, resource_id, expires_at")
      .eq("workspace_id", workspaceId),
    admin.from("documents").select("id, project_id").eq("workspace_id", workspaceId),
  ]);
  const docToProject = new Map((docs.data ?? []).map((d) => [d.id, d.project_id]));
  const shared = new Set<string>();
  for (const c of collabs.data ?? []) shared.add(c.project_id);
  for (const s of shares.data ?? []) {
    if (s.expires_at && s.expires_at < nowIso) continue;
    if (s.resource_type === "project") shared.add(s.resource_id);
    else if (s.resource_type === "document") {
      const p = docToProject.get(s.resource_id);
      if (p) shared.add(p);
    }
  }
  return shared;
}

/* --------------------------------- Shares --------------------------------- */

const createShareInput = z.object({
  documentId: z.string().uuid(),
  visibility: z.enum(["invite_only", "public"]).default("invite_only"),
  permission: z.enum(["view", "comment", "edit"]).default("view"),
  invitedEmail: z.string().email().max(200).nullish(),
  expiresAt: z.string().nullish(),
  password: z.string().min(1).max(200).nullish(),
});

export const createDocumentShare = createServerFn({ method: "POST" })
  .validator((d: unknown) => createShareInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const doc = await documentContext(admin, data.documentId);
    await assertAdmin(admin, doc.workspace_id, userId);

    if (data.visibility === "public") {
      const limits = await planLimitsFor(admin, doc.workspace_id);
      if (!limits.publicLinksAllowed)
        throw makeShareError(
          ShareError.PUBLIC_LINKS_NOT_ALLOWED,
          "Public links aren't available on your plan.",
        );
    }

    const row = {
      workspace_id: doc.workspace_id,
      resource_type: "document" as const,
      resource_id: doc.id,
      visibility: data.visibility,
      permission: data.permission,
      invited_email: data.invitedEmail ?? null,
      expires_at: data.expiresAt ?? null,
      created_by: userId,
      public_slug: data.visibility === "public" ? await randomSlug() : null,
      password_hash: data.password ? await hashPassword(data.password) : null,
    };
    const { data: created, error } = await admin.from("shares").insert(row).select("*").single();
    if (error) throw new Error(error.message);
    return sanitizeShare(created);
  });

const listSharesInput = z.object({ documentId: z.string().uuid() });
export const listDocumentShares = createServerFn({ method: "POST" })
  .validator((d: unknown) => listSharesInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const doc = await documentContext(admin, data.documentId);
    await assertMember(admin, doc.workspace_id, userId);
    const { data: shares, error } = await admin
      .from("shares")
      .select("*")
      .eq("resource_type", "document")
      .eq("resource_id", doc.id)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (shares ?? []).map(sanitizeShare);
  });

const updateShareInput = z.object({
  shareId: z.string().uuid(),
  permission: z.enum(["view", "comment", "edit"]).nullish(),
  expiresAt: z.string().nullish(),
  regenerateSlug: z.boolean().optional(),
  setPassword: z.string().min(1).max(200).nullish(),
  clearPassword: z.boolean().optional(),
});
export const updateShare = createServerFn({ method: "POST" })
  .validator((d: unknown) => updateShareInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const { data: share } = await admin
      .from("shares")
      .select("*")
      .eq("id", data.shareId)
      .maybeSingle();
    if (!share) throw makeShareError(ShareError.NOT_FOUND, "Share not found.");
    await assertAdmin(admin, share.workspace_id, userId);

    const patch: ShareUpdate = {};
    if (data.permission) patch.permission = data.permission;
    if (data.expiresAt !== undefined) patch.expires_at = data.expiresAt;
    if (data.regenerateSlug && share.public_slug) patch.public_slug = await randomSlug();
    if (data.clearPassword) patch.password_hash = null;
    else if (data.setPassword) patch.password_hash = await hashPassword(data.setPassword);

    const { data: updated, error } = await admin
      .from("shares")
      .update(patch)
      .eq("id", data.shareId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return sanitizeShare(updated);
  });

const deleteShareInput = z.object({ shareId: z.string().uuid() });
export const deleteShare = createServerFn({ method: "POST" })
  .validator((d: unknown) => deleteShareInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const { data: share } = await admin
      .from("shares")
      .select("workspace_id")
      .eq("id", data.shareId)
      .maybeSingle();
    if (!share) throw makeShareError(ShareError.NOT_FOUND, "Share not found.");
    await assertAdmin(admin, share.workspace_id, userId);
    const { error } = await admin.from("shares").delete().eq("id", data.shareId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

function sanitizeShare(s: ShareRow): SanitizedShare {
  const { password_hash, ...rest } = s;
  return { ...rest, hasPassword: !!password_hash };
}

/* ----------------------------- Collaborators ------------------------------ */

const inviteInput = z.object({
  projectId: z.string().uuid(),
  email: z.string().email().max(200),
  role: z.enum(["editor", "commenter", "viewer"]).default("viewer"),
});
export const inviteCollaborator = createServerFn({ method: "POST" })
  .validator((d: unknown) => inviteInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const project = await projectContext(admin, data.projectId);
    await assertAdmin(admin, project.workspace_id, userId);

    const limits = await planLimitsFor(admin, project.workspace_id);

    // §5.2 — shared-projects cap
    if (limits.maxSharedProjects != null) {
      const shared = await sharedProjectIds(admin, project.workspace_id);
      if (!shared.has(project.id) && shared.size >= limits.maxSharedProjects) {
        throw makeShareError(
          ShareError.SHARED_PROJECT_LIMIT_REACHED,
          `Your plan allows sharing ${limits.maxSharedProjects} project(s). Upgrade to share more.`,
        );
      }
    }
    // §5.3 — per-project collaborator cap
    if (limits.maxCollaboratorsPerProject != null) {
      const { count } = await admin
        .from("project_collaborators")
        .select("id", { count: "exact", head: true })
        .eq("project_id", project.id);
      if ((count ?? 0) >= limits.maxCollaboratorsPerProject) {
        throw makeShareError(
          ShareError.COLLABORATOR_LIMIT_REACHED,
          `Your plan allows ${limits.maxCollaboratorsPerProject} collaborator(s) per project. Upgrade for more.`,
        );
      }
    }

    const { data: created, error } = await admin
      .from("project_collaborators")
      .insert({
        project_id: project.id,
        workspace_id: project.workspace_id,
        invited_email: data.email,
        role: data.role,
        invited_by: userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return created;
  });

const listCollabInput = z.object({ projectId: z.string().uuid() });
export const listCollaborators = createServerFn({ method: "POST" })
  .validator((d: unknown) => listCollabInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const project = await projectContext(admin, data.projectId);
    await assertMember(admin, project.workspace_id, userId);
    const { data: rows, error } = await admin
      .from("project_collaborators")
      .select("*")
      .eq("project_id", project.id)
      .order("invited_at", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const updateRoleInput = z.object({
  collaboratorId: z.string().uuid(),
  role: z.enum(["editor", "commenter", "viewer"]),
});
export const updateCollaboratorRole = createServerFn({ method: "POST" })
  .validator((d: unknown) => updateRoleInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const { data: row } = await admin
      .from("project_collaborators")
      .select("workspace_id")
      .eq("id", data.collaboratorId)
      .maybeSingle();
    if (!row) throw makeShareError(ShareError.NOT_FOUND, "Collaborator not found.");
    await assertAdmin(admin, row.workspace_id, userId);
    const { error } = await admin
      .from("project_collaborators")
      .update({ role: data.role })
      .eq("id", data.collaboratorId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const removeCollabInput = z.object({ collaboratorId: z.string().uuid() });
export const removeCollaborator = createServerFn({ method: "POST" })
  .validator((d: unknown) => removeCollabInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const { data: row } = await admin
      .from("project_collaborators")
      .select("workspace_id")
      .eq("id", data.collaboratorId)
      .maybeSingle();
    if (!row) throw makeShareError(ShareError.NOT_FOUND, "Collaborator not found.");
    await assertAdmin(admin, row.workspace_id, userId);
    const { error } = await admin
      .from("project_collaborators")
      .delete()
      .eq("id", data.collaboratorId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const inviteActionInput = z.object({ collaboratorId: z.string().uuid() });
export const acceptInvite = createServerFn({ method: "POST" })
  .validator((d: unknown) => inviteActionInput.parse(d))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    const { error } = await admin
      .from("project_collaborators")
      .update({ user_id: userId, accepted_at: new Date().toISOString() })
      .eq("id", data.collaboratorId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const declineInvite = createServerFn({ method: "POST" })
  .validator((d: unknown) => inviteActionInput.parse(d))
  .handler(async ({ data }) => {
    await requireUserId();
    const admin = await getAdmin();
    const { error } = await admin
      .from("project_collaborators")
      .delete()
      .eq("id", data.collaboratorId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ------------------------------ Sharing usage ----------------------------- */

const usageInput = z.object({
  workspaceId: z.string().uuid(),
  projectId: z.string().uuid().nullish(),
});
export const getSharingUsage = createServerFn({ method: "POST" })
  .validator((d: unknown) => usageInput.parse(d))
  .handler(async ({ data }): Promise<SharingUsage> => {
    const userId = await requireUserId();
    const admin = await getAdmin();
    await assertMember(admin, data.workspaceId, userId);
    const limits = await planLimitsFor(admin, data.workspaceId);
    const shared = await sharedProjectIds(admin, data.workspaceId);

    let thisProject: SharingUsage["thisProject"] = null;
    if (data.projectId) {
      const { count } = await admin
        .from("project_collaborators")
        .select("id", { count: "exact", head: true })
        .eq("project_id", data.projectId);
      thisProject = {
        projectId: data.projectId,
        isShared: shared.has(data.projectId),
        collaboratorCount: count ?? 0,
      };
    }
    return {
      plan: limits.plan,
      limits: {
        maxSharedProjects: limits.maxSharedProjects,
        maxCollaboratorsPerProject: limits.maxCollaboratorsPerProject,
        publicLinksAllowed: limits.publicLinksAllowed,
      },
      sharedProjectCount: shared.size,
      thisProject,
    };
  });

/* ---------------------------- Public resolution --------------------------- */

const resolveInput = z.object({
  slug: z.string().min(4).max(64),
  password: z.string().max(200).nullish(),
});

type RoadmapReadNode = {
  id: string;
  title: string;
  status: string;
  progress_percent: number;
  parent_node_id: string | null;
  position_y: number;
};

/** Flattened (non-union) payload so the server-fn serializer validates it. */
type ReadOnlyPayload = {
  kind: "page" | "roadmap" | "canvas" | "project" | "unknown";
  blocks?: Json[];
  nodes?: RoadmapReadNode[];
  elementCount?: number;
  documents?: { id: string; name: string; type: string }[];
};

type PublicShareResult = {
  resource: { type: "document" | "project"; name: string; docType: string | null };
  permission: Database["public"]["Enums"]["share_permission"];
  payload: ReadOnlyPayload;
};

export const resolvePublicShare = createServerFn({ method: "POST" })
  .validator((d: unknown) => resolveInput.parse(d))
  .handler(async ({ data }): Promise<PublicShareResult> => {
    const admin = await getAdmin();
    const { data: share } = await admin
      .from("shares")
      .select("*")
      .eq("public_slug", data.slug)
      .eq("visibility", "public")
      .maybeSingle();
    if (!share) throw makeShareError(ShareError.NOT_FOUND, "This link is invalid or was revoked.");
    if (share.expires_at && share.expires_at < new Date().toISOString())
      throw makeShareError(ShareError.LINK_EXPIRED, "This link has expired.");
    if (share.password_hash) {
      if (!data.password)
        throw makeShareError(ShareError.PASSWORD_REQUIRED, "This link requires a password.");
      if (!(await verifyPassword(data.password, share.password_hash)))
        throw makeShareError(ShareError.PASSWORD_INCORRECT, "Incorrect password.");
    }

    if (share.resource_type === "document") {
      const doc = await documentContext(admin, share.resource_id);
      const payload = await loadReadOnlyDocument(admin, doc.id, doc.type);
      return {
        resource: { type: "document" as const, name: doc.name, docType: doc.type },
        permission: share.permission,
        payload,
      };
    }
    if (share.resource_type === "project") {
      const { data: project } = await admin
        .from("projects")
        .select("id, name")
        .eq("id", share.resource_id)
        .maybeSingle();
      const { data: docs } = await admin
        .from("documents")
        .select("id, name, type")
        .eq("project_id", share.resource_id)
        .eq("archived", false);
      return {
        resource: { type: "project" as const, name: project?.name ?? "Project", docType: null },
        permission: share.permission,
        payload: { kind: "project", documents: docs ?? [] },
      };
    }
    throw makeShareError(ShareError.NOT_FOUND, "Unsupported share type.");
  });

async function loadReadOnlyDocument(
  admin: Admin,
  documentId: string,
  type: string,
): Promise<ReadOnlyPayload> {
  if (type === "page") {
    const { data } = await admin
      .from("page_documents")
      .select("content_json")
      .eq("document_id", documentId)
      .maybeSingle();
    const raw = data?.content_json;
    return { kind: "page", blocks: Array.isArray(raw) ? (raw as Json[]) : [] };
  }
  if (type === "roadmap") {
    const { data } = await admin
      .from("roadmap_nodes")
      .select("id, title, status, progress_percent, parent_node_id, type, position_y")
      .eq("document_id", documentId);
    return { kind: "roadmap", nodes: (data ?? []) as RoadmapReadNode[] };
  }
  if (type === "canvas" || type === "hybrid") {
    const { data } = await admin
      .from("canvas_scenes")
      .select("scene_json")
      .eq("document_id", documentId)
      .maybeSingle();
    const els = (data?.scene_json ?? []) as unknown[];
    return { kind: "canvas", elementCount: els.length };
  }
  return { kind: "unknown" };
}
