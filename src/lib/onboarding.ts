// Bumping the version suffix will re-trigger onboarding for all users.
export const ONBOARDING_STORAGE_KEY = "thinkboard.onboarding.v1";

export function hasCompletedOnboarding(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return Boolean(localStorage.getItem(ONBOARDING_STORAGE_KEY));
  } catch {
    return true;
  }
}
