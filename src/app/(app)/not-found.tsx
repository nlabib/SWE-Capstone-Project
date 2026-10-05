import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-line bg-white p-6 shadow-sm">
      <EmptyState
        icon="search"
        title="We couldn't find that page"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <ButtonLink href="/" variant="primary">
              Go to dashboard
            </ButtonLink>
            <ButtonLink href="/catalog">Browse the catalog</ButtonLink>
          </div>
        }
      >
        It may have been removed, or the link may be wrong.
      </EmptyState>
    </div>
  );
}
