import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Notice } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { queueSearchResult, rejectSubmission, submitConferenceUrl, submitRecommendation } from "@/lib/actions/intake";
import { can } from "@/lib/auth/roles";
import { aiConfigured } from "@/lib/intake/ai";
import { requireUser } from "@/lib/auth/session";
import { getDiscoveryContext, listCenters, listPendingSubmissions, listThemes } from "@/lib/data";
import {
  buildDiscoveryQuery,
  cachedSearch,
  criteriaFromParams,
  getSearchProvider,
  hasSearchTerms,
  manualSearchLinks,
  markHits,
  MAX_RESULTS,
  type DiscoveryCriteria,
  type MarkedHit,
  type SearchResult,
} from "@/lib/discovery/search";
import { LISTING_SOURCES } from "@/lib/discovery/sources";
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

/** Run the theme search for this page view, if one was asked for. */
async function runThemeSearch(criteria: DiscoveryCriteria): Promise<{ result: SearchResult; hits: MarkedHit[] } | null> {
  if (!hasSearchTerms(criteria)) return null;
  const result = await cachedSearch(getSearchProvider(), buildDiscoveryQuery(criteria));
  if (result.status !== "ok") return { result, hits: [] };
  const { catalog, queuedUrls } = await getDiscoveryContext(result.hits.map((h) => h.url));
  return { result, hits: markHits(result.hits, catalog, queuedUrls) };
}

export default async function DiscoverPage({ searchParams }: PageProps<"/discover">) {
  const user = await requireUser();
  const canSubmit = can(user.role, "conference:recommend");
  const canReview = can(user.role, "extraction:review");
  const criteria = criteriaFromParams(await searchParams);
  const searchConfigured = getSearchProvider().configured;
  const aiOn = aiConfigured();
  const [submissions, themes, centers, search] = await Promise.all([
    listPendingSubmissions(),
    listThemes(),
    listCenters(),
    canSubmit ? runThemeSearch(criteria) : null,
  ]);
  const query = buildDiscoveryQuery(criteria);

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
                <label className="min-w-0 flex-1 sm:min-w-[16rem]">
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

      {canSubmit && (
        <Card
          id="theme-search"
          className="mb-4"
          title={
            <span className="flex flex-wrap items-center gap-2">
              Search by theme
              {!searchConfigured && <Badge tone="amber">Needs API key</Badge>}
            </span>
          }
          description={`Find candidate conferences by topic, year, place and industry. One search, up to ${MAX_RESULTS} results; send the good ones to the review queue.`}
        >
          <form method="get" action="/discover#theme-search" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_6rem_1fr_1fr_8rem_auto]">
            <Field label="Theme">
              <Select name="theme" defaultValue={criteria.theme ?? ""} placeholder="Any theme" options={themes.map((t) => ({ value: t.name, label: t.name }))} />
            </Field>
            <Field label="Topic words">
              <Input name="q" defaultValue={criteria.keywords ?? ""} placeholder="e.g. software testing" />
            </Field>
            <Field label="Year">
              <Input name="year" type="number" min={2000} max={2100} defaultValue={criteria.year ?? ""} placeholder={String(new Date().getFullYear() + 1)} />
            </Field>
            <Field label="Place">
              <Input name="where" defaultValue={criteria.location ?? ""} placeholder="e.g. USA, Europe, online" />
            </Field>
            <Field label="Industry">
              <Input name="industry" defaultValue={criteria.industry ?? ""} placeholder="e.g. healthcare" />
            </Field>
            <Field label="For center">
              <Select name="center" defaultValue={criteria.center ?? ""} placeholder="Any" options={centers.map((c) => ({ value: c.code, label: c.code }))} />
            </Field>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink sm:col-span-2 lg:col-span-full lg:row-start-2">
              <input
                type="checkbox"
                name="src"
                value="listings"
                defaultChecked={criteria.listingsOnly}
                className="h-4 w-4 shrink-0 rounded border-zinc-300 accent-ink"
              />
              Only search the recommended listing sites below
            </label>
            <div className="pb-0.5">
              <Button type="submit" variant="primary">
                <Icon name="search" className="h-4 w-4" />
                Search
              </Button>
            </div>
          </form>

          {search == null ? (
            criteria.center || criteria.year || criteria.location ? (
              <p className="mt-4 text-sm text-muted">Pick a theme, or enter topic words or an industry, to search.</p>
            ) : null
          ) : (
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-sm text-muted">
                Searched for <span className="font-medium text-ink">{query}</span>
              </p>
              {search.result.status === "ok" ? (
                search.hits.length === 0 ? (
                  <EmptyState icon="search" title="No results" compact>
                    Try fewer words or a broader place.
                  </EmptyState>
                ) : (
                  <ul className="mt-2 divide-y divide-line">
                    {search.hits.map((h) => (
                      <li key={h.url} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                        <div className="min-w-0 flex-1 text-sm">
                          <a href={h.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline">
                            {h.title}
                            <Icon name="external" className="h-3.5 w-3.5" />
                            <span className="sr-only">(opens in a new tab)</span>
                          </a>
                          <span className="block text-xs break-all text-muted">{hostOf(h.url)}</span>
                          {h.snippet && <p className="mt-1 text-muted">{h.snippet}</p>}
                          {h.listingSite && (
                            <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted">
                              <Badge tone="purple">Listing page</Badge>
                              Open it, find the conference&apos;s own website, and paste that into &ldquo;Check a conference by its website&rdquo; above.
                            </p>
                          )}
                          {h.matches.length > 0 && (
                            <p className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                              <Badge tone="blue">In catalog</Badge>
                              Same website as{" "}
                              {h.matches.map((m, i) => (
                                <span key={m.id}>
                                  {i > 0 && ", "}
                                  <a href={`/catalog/${m.id}`} className="text-blue-700 hover:underline">
                                    {m.name}
                                  </a>
                                </span>
                              ))}
                            </p>
                          )}
                        </div>
                        {h.listingSite ? null : h.queued ? (
                          <Badge tone="amber">In review queue</Badge>
                        ) : (
                          <ActionForm action={queueSearchResult} submitLabel="Send to review" pendingLabel="Sending…" variant="secondary" className="shrink-0 sm:max-w-48">
                            <input type="hidden" name="url" value={h.url} />
                            <input type="hidden" name="title" value={h.title} />
                            <input type="hidden" name="query" value={query} />
                            <input type="hidden" name="criteria" value={JSON.stringify(criteria)} />
                          </ActionForm>
                        )}
                      </li>
                    ))}
                  </ul>
                )
              ) : (
                <div className="mt-3">
                  <Notice tone={search.result.status === "failed" ? "danger" : "warn"}>
                    {search.result.status === "failed" ? `The search didn't work: ${search.result.error}` : search.result.reason}{" "}
                    Run the same search by hand instead:{" "}
                    {manualSearchLinks(criteria).map((l, i) => (
                      <span key={l.label}>
                        {i > 0 && " or "}
                        <a href={l.href} target="_blank" rel="noreferrer" className="font-medium underline">
                          {l.label}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </span>
                    ))}
                    , then paste a conference&apos;s website into &ldquo;Check a conference by its website&rdquo; above.
                  </Notice>
                </div>
              )}
            </div>
          )}

          <div className="mt-5 border-t border-line pt-4">
            <h3 className="text-sm font-semibold text-ink">Recommended listing sites</h3>
            <p className="mt-1 text-sm text-muted">
              Conference lists our sponsor recommends browsing. A listing is a lead, not proof: open the event, follow it to the
              conference&apos;s own website, and submit that address so a reviewer can check it.
            </p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-3">
              {LISTING_SOURCES.map((src) => (
                <li key={src.host} className="rounded-lg border border-line p-3 text-sm">
                  <p className="font-medium text-ink">{src.name}</p>
                  <p className="mt-0.5 text-xs text-muted">{src.note}</p>
                  <ul className="mt-2 space-y-1">
                    {src.pages.map((pg) => (
                      <li key={pg.href}>
                        <a href={pg.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                          {pg.label}
                          <Icon name="external" className="h-3.5 w-3.5" />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        </Card>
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

      <section aria-labelledby="ai-extraction" className="mt-6">
        <div className="flex gap-3 rounded-xl border border-dashed border-zinc-300 p-4">
          <Icon name="sparkles" className="mt-0.5 h-5 w-5 text-zinc-400" />
          <div className="text-sm">
            <p id="ai-extraction" className="flex flex-wrap items-center gap-2 font-medium text-ink">
              AI-assisted extraction {aiOn ? <Badge tone="green">On</Badge> : <Badge tone="amber">Needs API key</Badge>}
            </p>
            <p className="mt-1 text-muted">
              {aiOn
                ? "When you pull a page, AI reads the fields the rules couldn't find. Each AI value quotes the page and arrives unticked in the same review, so nothing changes the catalog until a reviewer approves it."
                : "Pages are read with simple rules today. With an NVIDIA_API_KEY set, AI also reads the fields the rules miss; its values quote the page and go through the same review, never changing records on their own."}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
