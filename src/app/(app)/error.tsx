"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-lg rounded-xl border border-red-200 bg-white p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-red-50 text-red-700">
          <Icon name="alert" className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-lg font-semibold text-ink">Something went wrong loading this page</h1>
          <p className="mt-1 text-sm text-muted">
            The data couldn&apos;t be loaded. Try again; if it keeps happening, share this reference with the team:{" "}
            <code className="rounded bg-zinc-100 px-1">{error.digest ?? "no reference"}</code>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={reset}>
              Try again
            </Button>
            <ButtonLink href="/">Go to dashboard</ButtonLink>
          </div>
        </div>
      </div>
    </div>
  );
}
