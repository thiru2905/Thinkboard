import { SignIn } from "@clerk/tanstack-react-start";
import { createFileRoute } from "@tanstack/react-router";
import { AuthLayout, clerkAppearance } from "@/components/auth/AuthLayout";

export const Route = createFileRoute("/sign-in/$")({
  component: Page,
});

function Page() {
  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Sign in to Thinkboard"
      subtitle="Pick up right where you left off."
    >
      <SignIn
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/app"
        forceRedirectUrl="/app"
        appearance={clerkAppearance}
      />
    </AuthLayout>
  );
}
