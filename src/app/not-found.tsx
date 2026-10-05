import { AuthShell } from "@/components/auth/auth-shell";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <AuthShell title="Page not found" description="That link doesn't match any page. It may be mistyped or out of date.">
      <ButtonLink href="/" variant="primary">
        Go to dashboard
      </ButtonLink>
    </AuthShell>
  );
}
