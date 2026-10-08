import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { rejectSubmission, submitConferenceUrl, submitRecommendation } from "@/lib/actions/intake";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listPendingSubmissions } from "@/lib/data";
import { formatDate } from "@/lib/domain";

export const metadata: Metadata = { title: "Discover" };

const KIND_LABELS = {
  known_conference: "URL check",
  theme_search: "Theme search",
  manual_recommendation: "Recommendation",
} as const;

function hostOf(url: string | null) {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export default async function DiscoverPage() {
  const user = await requireUser();
  const canSubmit = can(user.role, "conference:recommend");
  const canReview = can(user.role, "extraction:review");
  const submissions = await listPendingSubmissions();

  return (
    <>
      <PageHeader
        title="Discover"
        description="Suggest a conference for the catalog. Everything submitted here waits for a person to review it before it's added."
      />

      {canSubmit && (
        <div className="mb-4 grid items-start gap-4 xl:grid-cols-[1.2fr_1fr]">
          <section className="relative overflow-hidden rounded-xl bg-ink p-6 text-white shadow-sm">
            <div aria-hidden className="absolute -top-16 -right-16 h-48 w-48 rounded-full bg-gold/10" />
            <div className="relative">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Icon name="globe" className="h-5 w-5 text-gold" />
                Check a conference by its website
              </h2>
              <p className="mt-1 max-w-xl text-sm text-zinc-300">
                Paste the official URL. The page is read for dates, place and deadlines, and those values wait for a
                reviewer; nothing in the catalog changes until someone approves them.
              </p>
              <ActionForm
                action={submitConferenceUrl}
                submitLabel="Submit URL"
                pendingLabel="Submitting…"
                variant="gold"
                className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start [&>div:last-child]:pt-0 [&_[role=alert]]:text-red-300 [&_[role=status]]:text-emerald-300"
              >
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Official conference URL</span>
                  <Input
                    name="url"
                    type="url"
                    required
                    placeholder="https://conference.example.org"
                    skin="dark"
                    controlSize="lg"
                  />
                </label>
              </ActionForm>
            </div>
          </section>

          <Card title="Recommend a conference" description="Know one that should be considered? Tell us why.">
            <ActionForm action={submitRecommendation} submitLabel="Send recommendation" pendingLabel="Sending…" className="grid gap-3 sm:grid-cols-2">
              <Field label="Conference name">
                <Input name="name" placeholder="e.g. Grace Hopper Celebration" />
              </Field>
              <Field label="Website">
                <Input name="url" type="url" placeholder="https://" />
              </Field>
              <Field label="Why might it be relevant?" className="sm:col-span-2">
                <Textarea name="reason" rows={2} placeholder="Audience, themes, which center it fits…" />
              </Field>
            </ActionForm>
          </Card>
        </div>
      )}

      <Card
        id="review"
        title={
          <span className="flex items-center gap-2">
            Review queue
            {submissions.length > 0 && <Badge tone="amber">{submissions.length} waiting</Badge>}
          </span>
        }
        description={
          canReview
            ? "Review what was found on each page and approve the correct values, add one by hand, or reject it."
            : "Submissions waiting for an admin to review."
        }
      >
        {submissions.length === 0 ? (
          <EmptyState icon="checkCircle" title="Nothing waiting for review">
            New URL checks and recommendations will appear here.
          </EmptyState>
        ) : (
          <ul className="-my-1 divide-y divide-line">
            {submissions.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{s.conference_name ?? hostOf(s.submitted_url) ?? "Untitled suggestion"}</span>
                    <Badge>{KIND_LABELS[s.kind]}</Badge>
                    <span className="text-xs text-muted">Submitted {formatDate(s.created_at)}</span>
                  </div>
                  {s.submitted_url && (
                    <a
                      href={s.submitted_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex max-w-full items-center gap-1 text-sm break-all text-blue-700 hover:underline"
                    >
                      {s.submitted_url}
                      <Icon name="external" className="h-3.5 w-3.5" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}
                  {s.notes && <p className="mt-1 text-sm text-muted">{s.notes}</p>}
                </div>
                {canReview ? (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {(() => {
                      const found = s.extraction_suggestions[0]?.count ?? 0;
                      return (
                        <ButtonLink href={`/discover/review/${s.id}`} variant="primary" size="sm">
                          <Icon name="sparkles" className="h-3.5 w-3.5" />
                          {found > 0 ? `Review ${found} value${found === 1 ? "" : "s"}` : "Review"}
                        </ButtonLink>
                      );
                    })()}
                    <ButtonLink href={`/catalog/new?submission=${s.id}`} size="sm">
                      <Icon name="plus" className="h-3.5 w-3.5" />
                      Add by hand
                    </ButtonLink>
                    <form action={rejectSubmission.bind(null, s.id)}>
                      <ConfirmButton size="sm" confirm="Reject this submission? It will leave the review queue.">
                        Reject
                      </ConfirmButton>
                    </form>
                  </div>
                ) : (
                  <Badge tone="amber">Awaiting review</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section aria-labelledby="coming-soon" className="mt-6">
        <h2 id="coming-soon" className="mb-3 text-sm font-semibold text-muted">
          Coming later
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex gap-3 rounded-xl border border-dashed border-zinc-300 p-4">
            <Icon name="sparkles" className="mt-0.5 h-5 w-5 text-zinc-400" />
            <div className="text-sm">
              <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                AI-assisted extraction <Badge tone="amber">Needs API key</Badge>
              </p>
              <p className="mt-1 text-muted">
                Pages without event data are read with simple rules today. AI could read the rest of the page; its
                suggestions would go through the same review and never change verified records on their own.
              </p>
            </div>
          </div>
          <div className="flex gap-3 rounded-xl border border-dashed border-zinc-300 p-4">
            <Icon name="search" className="mt-0.5 h-5 w-5 text-zinc-400" />
            <div className="text-sm">
              <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                Search by theme <Badge>Planned</Badge>
              </p>
              <p className="mt-1 text-muted">
                Find candidate conferences by topic, center, year and region, then send the good ones to the review queue.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
