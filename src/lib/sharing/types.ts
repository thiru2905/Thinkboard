import type { Tables, Enums } from "@/integrations/supabase/types";

export type Share = Tables<"shares">;
export type ProjectCollaborator = Tables<"project_collaborators">;
export type PlanLimits = Tables<"plan_limits">;

export type BillingPlan = Enums<"billing_plan">;
export type CollaboratorRole = Enums<"collaborator_role">;
export type SharePermission = Enums<"share_permission">;
export type ShareVisibility = Enums<"share_visibility">;
export type ShareResourceType = Enums<"share_resource_type">;

/** Machine-readable errors so the client can show the right upgrade prompt (§7). */
export const ShareError = {
  SHARED_PROJECT_LIMIT_REACHED: "SHARED_PROJECT_LIMIT_REACHED",
  COLLABORATOR_LIMIT_REACHED: "COLLABORATOR_LIMIT_REACHED",
  PUBLIC_LINKS_NOT_ALLOWED: "PUBLIC_LINKS_NOT_ALLOWED",
  NOT_AUTHORIZED: "NOT_AUTHORIZED",
  NOT_FOUND: "NOT_FOUND",
  PASSWORD_REQUIRED: "PASSWORD_REQUIRED",
  PASSWORD_INCORRECT: "PASSWORD_INCORRECT",
  LINK_EXPIRED: "LINK_EXPIRED",
} as const;
export type ShareErrorCode = (typeof ShareError)[keyof typeof ShareError];

/** Server throws `Error(message)` with a `[CODE] ` prefix; client parses it back. */
export function makeShareError(code: ShareErrorCode, message: string): Error {
  return new Error(`[${code}] ${message}`);
}
export function parseShareErrorCode(err: unknown): ShareErrorCode | null {
  const msg = err instanceof Error ? err.message : String(err);
  const m = msg.match(/^\[([A-Z_]+)\]/);
  return (m?.[1] as ShareErrorCode) ?? null;
}
export function stripShareErrorCode(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/^\[[A-Z_]+\]\s*/, "");
}

export const ROLE_LABEL: Record<CollaboratorRole, string> = {
  editor: "Editor",
  commenter: "Commenter",
  viewer: "Viewer",
};

export const PERMISSION_LABEL: Record<SharePermission, string> = {
  view: "Can view",
  comment: "Can comment",
  edit: "Can edit",
};

export const PLAN_LABEL: Record<BillingPlan, string> = {
  free: "Free",
  pro: "Pro",
  team: "Team",
};

export type SharingUsage = {
  plan: BillingPlan;
  limits: {
    maxSharedProjects: number | null;
    maxCollaboratorsPerProject: number | null;
    publicLinksAllowed: boolean;
  };
  sharedProjectCount: number;
  thisProject: {
    projectId: string;
    isShared: boolean;
    collaboratorCount: number;
  } | null;
};
