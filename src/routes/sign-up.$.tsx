import { SignUp } from "@clerk/tanstack-react-start";
import { createFileRoute } from "@tanstack/react-router";
import { AuthLayout, clerkAppearance } from "@/components/auth/AuthLayout";

export const Route = createFileRoute("/sign-up/$")({
  component: Page,
});

function Page() {
  return (
    <AuthLayout
      eyebrow="Get started"
      title="Create your account"
      subtitle="Free forever for small teams — no credit card."
    >
      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/app"
        forceRedirectUrl="/app"
        appearance={clerkAppearance}
      />
    </AuthLayout>
  );
}
