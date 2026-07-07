import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  X,
  Link2,
  Copy,
  Trash2,
  RefreshCw,
  Lock,
  Globe,
  Mail,
  UserPlus,
  Loader2,
  Crown,
} from "lucide-react";
import {
  createDocumentShare,
  listDocumentShares,
  updateShare,
  deleteShare,
  inviteCollaborator,
  listCollaborators,
  updateCollaboratorRole,
  removeCollaborator,
  getSharingUsage,
} from "@/lib/sharing/server";
import {
  parseShareErrorCode,
  stripShareErrorCode,
  ShareError,
  PERMISSION_LABEL,
  ROLE_LABEL,
  PLAN_LABEL,
  type SharePermission,
  type CollaboratorRole,
} from "@/lib/sharing/types";

const origin = typeof window !== "undefined" ? window.location.origin : "";

function handleShareError(err: unknown) {
  const code = parseShareErrorCode(err);
  const msg = stripShareErrorCode(err);
  if (
    code === ShareError.SHARED_PROJECT_LIMIT_REACHED ||
    code === ShareError.COLLABORATOR_LIMIT_REACHED
  ) {
    toast.error(msg, { description: "Upgrade your plan to share more.", duration: 6000 });
  } else {
    toast.error(msg);
  }
}

export function SharePanel({
  documentId,
  workspaceId,
  projectId,
  name,
  onClose,
}: {
  documentId: string;
  workspaceId: string;
  projectId: string;
  name: string;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"document" | "project">("document");
  const qc = useQueryClient();
  const usageQ = useQuery({
    queryKey: ["sharing-usage", workspaceId, projectId],
    queryFn: () => getSharingUsage({ data: { workspaceId, projectId } }),
  });
  const invalidateUsage = () =>
    qc.invalidateQueries({ queryKey: ["sharing-usage", workspaceId, projectId] });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-md flex-col bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
          <Link2 className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium">Share “{name}”</span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--surface-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex shrink-0 gap-0.5 border-b border-border px-3 pt-2">
          {(["document", "project"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-t-md px-3 py-2 text-[13px] font-medium ${
                tab === t
                  ? "border-b-2 border-primary text-foreground"
                  : "text-[var(--text-tertiary)] hover:text-foreground"
              }`}
            >
              {t === "document" ? "This document" : "Project"}
            </button>
          ))}
          {usageQ.data && (
            <span className="ml-auto self-center pr-1 text-[10px] uppercase tracking-wide text-[var(--text-tertiary)]">
              <Crown className="mr-1 inline h-3 w-3" />
              {PLAN_LABEL[usageQ.data.plan]}
            </span>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === "document" ? (
            <DocumentTab
              documentId={documentId}
              publicAllowed={usageQ.data?.limits.publicLinksAllowed ?? false}
              onChanged={invalidateUsage}
            />
          ) : (
            <ProjectTab projectId={projectId} usage={usageQ.data} onChanged={invalidateUsage} />
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Document tab ------------------------------ */

function DocumentTab({
  documentId,
  publicAllowed,
  onChanged,
}: {
  documentId: string;
  publicAllowed: boolean;
  onChanged: () => void;
}) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<SharePermission>("view");
  const key = ["doc-shares", documentId];
  const sharesQ = useQuery({
    queryKey: key,
    queryFn: () => listDocumentShares({ data: { documentId } }),
  });
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: key });
    onChanged();
  };

  const invite = useMutation({
    mutationFn: () =>
      createDocumentShare({
        data: { documentId, visibility: "invite_only", permission, invitedEmail: email },
      }),
    onSuccess: () => {
      setEmail("");
      invalidate();
      toast.success("Invitation created.");
    },
    onError: handleShareError,
  });

  const createPublic = useMutation({
    mutationFn: () =>
      createDocumentShare({ data: { documentId, visibility: "public", permission: "view" } }),
    onSuccess: () => {
      invalidate();
      toast.success("Public link created.");
    },
    onError: handleShareError,
  });

  const patch = useMutation({
    mutationFn: (vars: {
      shareId: string;
      permission?: SharePermission;
      expiresAt?: string | null;
      regenerateSlug?: boolean;
      setPassword?: string;
      clearPassword?: boolean;
    }) => updateShare({ data: vars }),
    onSuccess: invalidate,
    onError: handleShareError,
  });
  const remove = useMutation({
    mutationFn: (shareId: string) => deleteShare({ data: { shareId } }),
    onSuccess: invalidate,
    onError: handleShareError,
  });

  const shares = sharesQ.data ?? [];
  const publicShare = shares.find((s) => s.visibility === "public");
  const invites = shares.filter((s) => s.visibility === "invite_only");

  return (
    <div className="space-y-5">
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
          <Mail className="h-3.5 w-3.5" /> Invite by email
        </h3>
        <div className="flex gap-2">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="friend@example.com"
            className="h-8 flex-1 rounded-md border border-input bg-surface px-2.5 text-[13px] outline-none focus:border-ring"
          />
          <select
            value={permission}
            onChange={(e) => setPermission(e.target.value as SharePermission)}
            className="h-8 rounded-md border border-input bg-surface px-1.5 text-[12px]"
          >
            {(["view", "comment", "edit"] as SharePermission[]).map((p) => (
              <option key={p} value={p}>
                {PERMISSION_LABEL[p]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!email || invite.isPending}
            onClick={() => invite.mutate()}
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-[12px] font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
          >
            Invite
          </button>
        </div>
        <div className="mt-2 space-y-1">
          {invites.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-[13px]"
            >
              <span className="truncate">{s.invited_email}</span>
              <select
                value={s.permission}
                onChange={(e) =>
                  patch.mutate({ shareId: s.id, permission: e.target.value as SharePermission })
                }
                className="ml-auto rounded border border-transparent bg-transparent px-1 py-0.5 text-[12px] hover:border-border"
              >
                {(["view", "comment", "edit"] as SharePermission[]).map((p) => (
                  <option key={p} value={p}>
                    {PERMISSION_LABEL[p]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => remove.mutate(s.id)}
                className="rounded p-1 text-[var(--text-tertiary)] hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
          <Globe className="h-3.5 w-3.5" /> Public link
        </h3>
        {!publicAllowed ? (
          <p className="rounded-md border border-dashed border-border px-3 py-2 text-[12px] text-[var(--text-tertiary)]">
            Public links aren't available on your plan. Upgrade to enable them.
          </p>
        ) : !publicShare ? (
          <button
            type="button"
            onClick={() => createPublic.mutate()}
            disabled={createPublic.isPending}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-[13px] font-medium hover:bg-[var(--surface-hover)] disabled:opacity-50"
          >
            {createPublic.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Link2 className="h-3.5 w-3.5" />
            )}
            Create public link
          </button>
        ) : (
          <PublicLinkCard
            slug={publicShare.public_slug ?? ""}
            permission={publicShare.permission}
            hasPassword={publicShare.hasPassword}
            expiresAt={publicShare.expires_at}
            onPatch={(p) => patch.mutate({ shareId: publicShare.id, ...p })}
            onRemove={() => remove.mutate(publicShare.id)}
          />
        )}
        <p className="mt-2 text-[11px] text-[var(--text-tertiary)]">
          Anyone with the link can open this document — no login required — at the permission you
          choose.
        </p>
      </section>
    </div>
  );
}

function PublicLinkCard({
  slug,
  permission,
  hasPassword,
  expiresAt,
  onPatch,
  onRemove,
}: {
  slug: string;
  permission: SharePermission;
  hasPassword: boolean;
  expiresAt: string | null;
  onPatch: (p: {
    permission?: SharePermission;
    expiresAt?: string | null;
    regenerateSlug?: boolean;
    setPassword?: string;
    clearPassword?: boolean;
  }) => void;
  onRemove: () => void;
}) {
  const url = `${origin}/share/${slug}`;
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState("");
  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-center gap-1.5">
        <input
          readOnly
          value={url}
          className="h-8 flex-1 rounded-md border border-input bg-[var(--surface-subtle)] px-2 text-[12px]"
        />
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(url);
            toast.success("Link copied.");
          }}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-[12px] hover:bg-[var(--surface-hover)]"
        >
          <Copy className="h-3.5 w-3.5" /> Copy
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <select
          value={permission}
          onChange={(e) => onPatch({ permission: e.target.value as SharePermission })}
          className="rounded border border-input bg-surface px-1.5 py-1"
        >
          {(["view", "comment", "edit"] as SharePermission[]).map((p) => (
            <option key={p} value={p}>
              {PERMISSION_LABEL[p]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1">
          Expires
          <input
            type="date"
            value={expiresAt ? expiresAt.slice(0, 10) : ""}
            onChange={(e) =>
              onPatch({ expiresAt: e.target.value ? new Date(e.target.value).toISOString() : null })
            }
            className="rounded border border-input bg-surface px-1.5 py-1"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setPw("");
            setPwOpen(true);
          }}
          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[12px] hover:bg-[var(--surface-hover)]"
        >
          <Lock className="h-3.5 w-3.5" /> {hasPassword ? "Password set" : "Add password"}
        </button>
        <button
          type="button"
          onClick={() => onPatch({ regenerateSlug: true })}
          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[12px] hover:bg-[var(--surface-hover)]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Regenerate
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="ml-auto inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[12px] hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" /> Remove
        </button>
      </div>

      {pwOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
          onClick={() => setPwOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-xl border border-border bg-surface p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="mb-3 flex items-center gap-2">
              <Lock className="h-4 w-4 text-[var(--text-secondary)]" />
              <span className="text-sm font-medium">
                {hasPassword ? "Change password" : "Add password"}
              </span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onPatch(pw.trim() ? { setPassword: pw.trim() } : { clearPassword: true });
                setPwOpen(false);
              }}
            >
              <input
                autoFocus
                type="password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                placeholder={hasPassword ? "New password (blank to remove)" : "Password"}
                className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm outline-none focus:border-ring"
              />
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPwOpen(false)}
                  className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-3 py-1.5 text-[13px] font-medium text-primary-foreground hover:bg-primary-hover"
                >
                  {hasPassword && !pw.trim() ? "Remove" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Project tab ------------------------------ */

function ProjectTab({
  projectId,
  usage,
  onChanged,
}: {
  projectId: string;
  usage: Awaited<ReturnType<typeof getSharingUsage>> | undefined;
  onChanged: () => void;
}) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<CollaboratorRole>("viewer");
  const key = ["collaborators", projectId];
  const collabQ = useQuery({
    queryKey: key,
    queryFn: () => listCollaborators({ data: { projectId } }),
  });
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: key });
    onChanged();
  };

  const invite = useMutation({
    mutationFn: () => inviteCollaborator({ data: { projectId, email, role } }),
    onSuccess: () => {
      setEmail("");
      invalidate();
      toast.success("Collaborator invited.");
    },
    onError: handleShareError,
  });
  const setRoleM = useMutation({
    mutationFn: (vars: { collaboratorId: string; role: CollaboratorRole }) =>
      updateCollaboratorRole({ data: vars }),
    onSuccess: invalidate,
    onError: handleShareError,
  });
  const removeM = useMutation({
    mutationFn: (collaboratorId: string) => removeCollaborator({ data: { collaboratorId } }),
    onSuccess: invalidate,
    onError: handleShareError,
  });

  const collabs = collabQ.data ?? [];
  const max = usage?.limits.maxCollaboratorsPerProject ?? null;
  const used = usage?.thisProject?.collaboratorCount ?? collabs.length;
  const atLimit = max != null && used >= max;

  return (
    <div className="space-y-4">
      {usage && (
        <div
          className={`rounded-md border px-3 py-2 text-[12px] ${atLimit ? "border-[color:var(--warning)] bg-[color:var(--warning)]/10" : "border-border"}`}
        >
          {max == null ? (
            <>Unlimited collaborators on your {PLAN_LABEL[usage.plan]} plan.</>
          ) : (
            <>
              {used} of {max} collaborator{max === 1 ? "" : "s"} used on your{" "}
              {PLAN_LABEL[usage.plan]} plan.
              {atLimit && <span className="font-medium"> — Upgrade to add more.</span>}
            </>
          )}
        </div>
      )}

      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
          <UserPlus className="h-3.5 w-3.5" /> Invite a collaborator
        </h3>
        <div className="flex gap-2">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@example.com"
            className="h-8 flex-1 rounded-md border border-input bg-surface px-2.5 text-[13px] outline-none focus:border-ring"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as CollaboratorRole)}
            className="h-8 rounded-md border border-input bg-surface px-1.5 text-[12px]"
          >
            {(["viewer", "commenter", "editor"] as CollaboratorRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!email || invite.isPending || atLimit}
            onClick={() => invite.mutate()}
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-[12px] font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
          >
            {invite.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Invite"}
          </button>
        </div>
      </section>

      <section className="space-y-1">
        {collabs.length === 0 ? (
          <p className="text-[12px] text-[var(--text-tertiary)]">No collaborators yet.</p>
        ) : (
          collabs.map((c) => (
            <div
              key={c.id}
              className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-[13px]"
            >
              <span className="truncate">{c.invited_email ?? c.user_id ?? "Unknown"}</span>
              {!c.accepted_at && (
                <span className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-tertiary)]">
                  Pending
                </span>
              )}
              <select
                value={c.role}
                onChange={(e) =>
                  setRoleM.mutate({
                    collaboratorId: c.id,
                    role: e.target.value as CollaboratorRole,
                  })
                }
                className="ml-auto rounded border border-transparent bg-transparent px-1 py-0.5 text-[12px] hover:border-border"
              >
                {(["viewer", "commenter", "editor"] as CollaboratorRole[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => removeM.mutate(c.id)}
                className="rounded p-1 text-[var(--text-tertiary)] hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
