import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { auth } from "@clerk/tanstack-react-start/server";
import { hasCompletedOnboarding } from "@/lib/onboarding";

const fetchClerkAuth = createServerFn({ method: "GET" }).handler(async () => {
  const { userId } = await auth();
  return { userId };
});

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { userId } = await fetchClerkAuth();
    if (!userId) {
      throw redirect({ to: "/sign-in/$", params: { _splat: "" } });
    }
    // Client-only onboarding gate (no DB yet — persisted in localStorage).
    if (!location.pathname.startsWith("/onboarding") && !hasCompletedOnboarding()) {
      throw redirect({ to: "/onboarding" });
    }
    return { userId };
  },
  component: () => <Outlet />,
});
