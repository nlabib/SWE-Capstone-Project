import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EditionForm } from "@/components/catalog/edition-form";
import {
  EditionPublication,
  FeeTable,
  QualityChecklist,
  WarningList,
  WhoIsGoing,
  type EditionPerson,
} from "@/components/catalog/sponsor-panels";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, ConferenceStatusBadge, FollowUpBadge, InfoStatusBadge, PlanningStatusBadge, VerificationBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardLink, EmptyState, Notice } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { createEdition, setSourceVerification } from "@/lib/actions/catalog";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { getConference, getConferenceExtras, personName } from "@/lib/data";
import { bestCost, fitOf, focusEdition, latestEvaluations, priorAttendance } from "@/lib/decision";
import {
  ATTEND_AGAIN_LABELS,
  daysUntil,
  formatDate,
  formatMoney,
  FORMAT_LABELS,
  QUALITY_TIER_LABELS,
  RATING_LABELS,
  RELEVANCE_LABELS,
  todayIso,
} from "@/lib/domain";
import { jointPlans, type Participant } from "@/lib/joint";
import { qualityWarnings } from "@/lib/quality";

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm break-words">{value || <span className="text-muted">Not recorded</span>}</dd>
    </div>
  );
}

/** One row per address: the most recently checked record of it. */
function latestPerUrl<T extends { url: string; last_checked_at: string | null }>(sources: T[]): T[] {
  const byUrl = new Map<string, T>();
  for (const s of sources) {
    const key = s.url.replace(/\/+$/, "");
    const seen = byUrl.get(key);
    if (!seen || (s.last_checked_at ?? "") > (seen.last_checked_at ?? "")) byUrl.set(key, s);
  }
  return [...byUrl.values()];
}

function ExternalLink({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <a href={href} className="inline-flex max-w-full items-center gap-1 break-all text-blue-700 hover:underline" rel="noreferrer" target="_blank">
      {href.replace(/^https?:\/\//, "").replace(/\/$/, "")}
      <Icon name="external" className="h-3.5 w-3.5" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export default async function ConferencePage({ params }: PageProps<"/catalog/[conferenceId]">) {
  const user = await requireUser();
  const { conferenceId } = await params;
  const data = await getConference(conferenceId);
  if (!data) notFound();
  const { conference: c, editions, deadlines, planning, outcomes } = data;
  const canEdit = can(user.role, "catalog:edit");
  const yearOf = new Map(editions.map((e) => [e.id, e.year]));
  const extras = await getConferenceExtras(
    c.id,
    editions.map((e) => e.id),
  );

  // Quality warnings look at the latest edition and the latest outcome report.
  const latest = editions[0];
  const latestOutcome = [...outcomes].sort((a, b) => (yearOf.get(b.edition_id) ?? 0) - (yearOf.get(a.edition_id) ?? 0))[0];
  const warnings = qualityWarnings({
    status: c.status,
    organizer: c.organizer,
    checks: extras.check,
    edition: latest && {
      indexing: latest.indexing,
      indexingVerified: latest.indexing_verified,
      publicationCharge: latest.publication_charge,
      scheduleChangeCount: latest.schedule_change_count,
      deadlines: Object.fromEntries(
        deadlines.filter((d) => d.edition_id === latest.id).map((d) => [d.deadline_type, d.due_date]),
      ),
    },
    latestAttendAgain: latestOutcome?.attend_again ?? null,
  });
  const reviewer = extras.check?.profiles ? personName(extras.check.profiles) : null;

  const people: (EditionPerson & Participant)[] =
    extras.participation.map((p) => ({
      id: p.id,
      editionId: p.edition_id,
      personId: p.person_id,
      name: personName(p.profiles),
      center: p.centers?.code ?? "—",
      status: p.status,
      memberType: p.member_type,
      eventRole: p.event_role,
      sharesTravel: p.shares_travel,
      sharesLodging: p.shares_lodging,
    }));
  const plans = new Map(jointPlans(people).map((j) => [j.editionId, j]));
  const canRequest = can(user.role, "participation:request");

  // Decision summary (FR-11): the edition being decided on, on one card.
  const today = todayIso();
  const focus = focusEdition(editions, today);
  const focusPlanning = focus ? planning.filter((p) => p.edition_id === focus.id) : [];
  const focusDeadlines = focus ? deadlines.filter((d) => d.edition_id === focus.id && d.due_date >= today) : [];
  const nextDeadline = focusDeadlines[0];
  const cost = focus
    ? bestCost(
        focus,
        focusPlanning.map((p) => p.estimated_total_usd),
        extras.fees.filter((f) => f.edition_id === focus.id),
      )
    : null;
  const fits = focus
    ? latestEvaluations(
        extras.evaluations.filter((e) => e.edition_id === focus.id).map((e) => ({ ...e, center: e.centers?.code ?? null })),
      ).map((e) => ({ ...e, fit: fitOf(e.criteria_snapshot) }))
    : [];
  const attended = focus
    ? priorAttendance(
        editions,
        focus,
        planning.map((p) => ({ edition_id: p.edition_id, status: p.planning_statuses?.code ?? null, center: p.centers?.code ?? null })),
        outcomes.map((o) => ({ edition_id: o.edition_id, center: o.centers?.code ?? null })),
      )
    : [];
  const lastOutcome = focus
    ? outcomes
        .filter((o) => (yearOf.get(o.edition_id) ?? 0) < focus.year)
        .sort((a, b) => (yearOf.get(b.edition_id) ?? 0) - (yearOf.get(a.edition_id) ?? 0))[0]
    : undefined;
  const COST_SOURCE = { planning: "from a planning estimate", edition: "edition estimate", fee: "registration fee only" } as const;

  return (
    <>
      <PageHeader
        title={c.name}
        breadcrumbs={[{ label: "Catalog", href: "/catalog" }]}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {c.acronym && <span className="font-medium text-ink">{c.acronym}</span>}
            {c.organizer && <span>by {c.organizer}</span>}
            <ConferenceStatusBadge status={c.status} />
            {c.quality_tier && <Badge tone="blue">{QUALITY_TIER_LABELS[c.quality_tier]}</Badge>}
            {!c.is_active && <Badge>Inactive</Badge>}
          </span>
        }
        actions={
          <>
            {(can(user.role, "planning:edit") || can(user.role, "evaluation:edit")) && (
              <ButtonLink href="/plan">
                <Icon name="plan" />
                Evaluate &amp; plan
              </ButtonLink>
            )}
            {can(user.role, "admin:manage") && (
              <ButtonLink href={`/admin/audit?record=${c.id}`}>
                <Icon name="history" />
                History
              </ButtonLink>
            )}
            {canEdit && (
              <ButtonLink href={`/catalog/${c.id}/edit`} variant="primary">
                <Icon name="edit" />
                Edit profile
              </ButtonLink>
            )}
          </>
        }
      />

      {focus && (
        <Card
          id="decision"
          className="mb-4"
          title={`Decision summary: ${c.acronym || c.name} ${focus.year}`}
          description="What a center needs to decide on this edition, in one place."
          aside={can(user.role, "planning:edit") || can(user.role, "evaluation:edit") ? <CardLink href="/plan">Evaluate & plan</CardLink> : undefined}
        >
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Detail
              label="When and where"
              value={
                (focus.start_date || focus.city || focus.country) && (
                  <>
                    {focus.start_date
                      ? `${formatDate(focus.start_date)}${focus.end_date ? ` – ${formatDate(focus.end_date)}` : ""}`
                      : "Dates not announced"}
                    {(focus.city || focus.country) && (
                      <span className="block text-muted">
                        {[focus.city, focus.country].filter(Boolean).join(", ")}
                        {focus.format && ` · ${FORMAT_LABELS[focus.format]}`}
                      </span>
                    )}
                  </>
                )
              }
            />
            <Detail
              label="Centers"
              value={
                c.conference_center_interests.length > 0 &&
                c.conference_center_interests.map((i) => `${i.centers?.code} (${RELEVANCE_LABELS[i.relevance].toLowerCase()})`).join(", ")
              }
            />
            <Detail
              label="Themes and audience"
              value={
                (c.conference_themes.length > 0 || c.audience) && (
                  <>
                    {c.conference_themes.map((t) => t.themes?.name).filter(Boolean).join(", ")}
                    {c.audience && <span className="block text-muted">For {c.audience}</span>}
                  </>
                )
              }
            />
            <Detail
              label="Strategic fit"
              value={
                fits.length > 0 && (
                  <ul className="space-y-0.5">
                    {fits.map((e) => (
                      <li key={e.id}>
                        <span className="font-medium">{e.center ?? "CCSE"}:</span>{" "}
                        {e.fit.level ? RATING_LABELS[e.fit.level] : "Not rated"}
                        <span className="text-muted">
                          {e.fit.weighted != null ? ` · ${e.fit.weighted}% weighted` : ""} · {e.fit.rated} of {e.fit.total} criteria rated
                        </span>
                        {e.assessment && <span className="block text-xs text-muted">{e.assessment}</span>}
                      </li>
                    ))}
                  </ul>
                )
              }
            />
            <Detail
              label="Cost per attendee"
              value={
                cost && (
                  <>
                    {formatMoney(cost.amount)}
                    <span className="block text-xs text-muted">{COST_SOURCE[cost.source]}</span>
                  </>
                )
              }
            />
            <Detail
              label="Next deadline"
              value={
                nextDeadline && (
                  <>
                    {nextDeadline.deadline_types?.label ?? nextDeadline.deadline_type}: {formatDate(nextDeadline.due_date)}
                    <span className="block text-xs text-muted">
                      in {daysUntil(nextDeadline.due_date)} days
                      {focusDeadlines.length > 1 ? ` · ${focusDeadlines.length - 1} more after it` : ""}
                    </span>
                  </>
                )
              }
            />
            <Detail
              label="Planning status"
              value={
                focusPlanning.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {focusPlanning.map((p) => (
                      <span key={p.id} className="inline-flex items-center gap-1">
                        <span className="text-xs font-medium">{p.centers?.code}</span>
                        {p.planning_statuses && <PlanningStatusBadge code={p.planning_statuses.code} label={p.planning_statuses.label} />}
                      </span>
                    ))}
                  </span>
                )
              }
            />
            <Detail
              label="Attended before"
              value={attended.length > 0 && attended.map((a) => `${a.year} (${a.centers.join(", ")})`).join(", ")}
            />
            <Detail
              label="Last outcome"
              value={
                lastOutcome && (
                  <>
                    {yearOf.get(lastOutcome.edition_id)} · {lastOutcome.centers?.code ?? "CCSE"} · Attend again:{" "}
                    {lastOutcome.attend_again ? ATTEND_AGAIN_LABELS[lastOutcome.attend_again] : "Not recorded"}
                    {lastOutcome.overall_assessment && (
                      <span className="block text-xs text-muted">{lastOutcome.overall_assessment}</span>
                    )}
                  </>
                )
              }
            />
          </dl>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Card title="Profile">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Acronym" value={c.acronym} />
            <Detail label="Organizer" value={c.organizer} />
            <Detail
              label="Official website"
              value={
                c.official_website && (
                  <>
                    <ExternalLink href={c.official_website} />
                    {extras.lastSiteCheck && (
                      <span className="mt-0.5 block text-xs text-muted">
                        Last checked {formatDate(extras.lastSiteCheck.created_at)}
                        {extras.lastSiteCheck.status === "pending" ? (
                          <>
                            {" "}
                            ·{" "}
                            <a href={`/discover/review/${extras.lastSiteCheck.id}`} className="text-blue-700 hover:underline">
                              new details waiting for review
                            </a>
                          </>
                        ) : extras.lastSiteCheck.review_notes?.startsWith("Checked automatically") ? (
                          " · matched the catalog"
                        ) : extras.lastSiteCheck.review_notes?.startsWith("Automatic recheck couldn't") ? (
                          " · the site couldn't be loaded"
                        ) : null}
                      </span>
                    )}
                  </>
                )
              }
            />
            <Detail label="Recurring" value={c.is_recurring ? "Recurring" : "One-time"} />
            <Detail label="Audience" value={c.audience} />
            <Detail label="Orientation" value={c.orientation} />
            <Detail
              label="Ranking"
              value={c.quality_tier && `${QUALITY_TIER_LABELS[c.quality_tier]}${c.ranking_source ? ` (${c.ranking_source})` : ""}`}
            />
            <Detail
              label="Contact"
              value={
                (c.contact_name || c.contact_email) && (
                  <>
                    {c.contact_name}
                    {c.contact_email && (
                      <a href={`mailto:${c.contact_email}`} className="block text-blue-700 hover:underline">
                        {c.contact_email}
                      </a>
                    )}
                  </>
                )
              }
            />
            <Detail
              label="Keywords"
              value={
                c.keywords.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {c.keywords.map((k) => (
                      <Badge key={k}>{k}</Badge>
                    ))}
                  </span>
                )
              }
            />
            <Detail
              label="Themes"
              value={
                c.conference_themes.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {c.conference_themes.map((t) => (
                      <Badge key={t.theme_id}>{t.themes?.name}</Badge>
                    ))}
                  </span>
                )
              }
            />
            <Detail
              label="Center relevance"
              value={
                c.conference_center_interests.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {c.conference_center_interests.map((i) => (
                      <Badge key={i.center_id} tone="blue">
                        {i.centers?.code}: {RELEVANCE_LABELS[i.relevance]}
                      </Badge>
                    ))}
                  </span>
                )
              }
            />
          </dl>
          {c.description && <p className="mt-4 text-sm text-muted">{c.description}</p>}
          {c.notes && <p className="mt-2 text-sm text-muted">Notes: {c.notes}</p>}
        </Card>

        <Card
          title="Quality and verification"
          description="Warnings are automatic. The research office records the verification checklist."
          className="xl:col-span-2"
        >
          <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
            <WarningList warnings={warnings} />
            <QualityChecklist
              conferenceId={c.id}
              status={c.status}
              check={extras.check && { ...extras.check, reviewer }}
              canVerify={can(user.role, "quality:verify")}
            />
          </div>
        </Card>

        <Card
          title="Yearly editions"
          description="Each year is kept separately, so prior years are never overwritten."
          aside={
            canEdit && (
              <a href="#add-edition" className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
                <Icon name="plus" className="h-3.5 w-3.5" />
                Add edition
              </a>
            )
          }
        >
          {editions.length === 0 ? (
            <EmptyState icon="calendar" title="No editions yet">
              {canEdit ? "Add this year's edition below with its dates and location." : "No yearly editions have been recorded."}
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {editions.map((e) => (
                <li key={e.id} className="rounded-lg border border-line p-4 transition-colors hover:border-zinc-300">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{e.edition_label ?? `${e.year} Edition`}</h3>
                    <span className="flex items-center gap-3">
                      <InfoStatusBadge status={e.information_status} />
                      {canEdit && (
                        <ButtonLink href={`/catalog/${c.id}/editions/${e.id}`} size="sm">
                          <Icon name="edit" className="h-3.5 w-3.5" />
                          Edit
                        </ButtonLink>
                      )}
                    </span>
                  </div>
                  <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Detail
                      label="Dates"
                      value={e.start_date && `${formatDate(e.start_date)}${e.end_date ? ` – ${formatDate(e.end_date)}` : ""}`}
                    />
                    <Detail label="Location" value={[e.venue, e.city, e.region, e.country].filter(Boolean).join(", ")} />
                    <Detail label="Format" value={e.format && FORMAT_LABELS[e.format]} />
                    <Detail label="Edition website" value={<ExternalLink href={e.edition_url} />} />
                    <Detail label="Last verified" value={e.last_verified_at && formatDate(e.last_verified_at)} />
                    {e.schedule_change_count > 0 && (
                      <Detail label="Schedule changes" value={`${e.schedule_change_count} since first recorded`} />
                    )}
                  </dl>
                  <div className="mt-3 space-y-3 border-t border-line pt-3">
                    <EditionPublication e={e} />
                    <FeeTable editionId={e.id} fees={extras.fees.filter((f) => f.edition_id === e.id)} canEdit={canEdit} />
                    <WhoIsGoing
                      editionId={e.id}
                      people={people.filter((p) => p.editionId === e.id)}
                      suggestions={plans.get(e.id)?.suggestions ?? []}
                      papers={extras.papers
                        .filter((p) => p.edition_id === e.id)
                        .map((p) => ({
                          id: p.id,
                          title: p.title,
                          status: p.status,
                          centers: p.paper_centers.map((x) => x.centers?.code).filter((x): x is string => !!x),
                        }))}
                      canRequest={canRequest}
                    />
                  </div>
                  {e.source_evidence.length > 0 && (
                    <div className="mt-3 border-t border-line pt-3">
                      <p className="text-xs text-muted">Sources</p>
                      <ul className="mt-1 space-y-1 text-sm">
                        {latestPerUrl(e.source_evidence).map((s) => (
                          <li key={s.id} className="flex flex-wrap items-center gap-2">
                            <ExternalLink href={s.url} />
                            <VerificationBadge status={s.verification_status} />
                            {s.last_checked_at && <span className="text-xs text-muted">checked {formatDate(s.last_checked_at)}</span>}
                            {s.verified_at && s.verification_status === "verified" && (
                              <span className="text-xs text-muted">
                                verified {formatDate(s.verified_at)}
                                {s.profiles && ` by ${personName(s.profiles)}`}
                              </span>
                            )}
                            {canEdit && (
                              <span className="flex gap-1">
                                {s.verification_status !== "verified" && (
                                  <form action={setSourceVerification.bind(null, s.id, "verified")}>
                                    <Button type="submit" size="sm" variant="ghost">
                                      Mark verified
                                    </Button>
                                  </form>
                                )}
                                {s.verification_status !== "stale" && (
                                  <form action={setSourceVerification.bind(null, s.id, "stale")}>
                                    <Button type="submit" size="sm" variant="ghost">
                                      Mark out of date
                                    </Button>
                                  </form>
                                )}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {canEdit && (
          <Disclosure
            id="add-edition"
            title="Add an edition"
            description="Record a new year of this conference."
            defaultOpen={editions.length === 0}
            className="xl:col-span-2"
          >
            <div className="mb-4">
              <Notice>
                Leave anything you don&apos;t know blank and set the information status, rather than guessing values.
              </Notice>
            </div>
            <EditionForm action={createEdition.bind(null, c.id)} submitLabel="Add edition" />
          </Disclosure>
        )}

        <Card title="Deadlines" aside={<CardLink href="/deadlines">{canEdit ? "Add or view all" : "All deadlines"}</CardLink>}>
          {deadlines.length === 0 ? (
            <EmptyState icon="clock" title="No deadlines recorded" compact />
          ) : (
            <Table head={["Edition", "Type", "Date", "Center", "Verification"]} minWidth={600}>
              {deadlines.map((d) => (
                <tr key={d.id}>
                  <Td>{yearOf.get(d.edition_id)}</Td>
                  <Td>{d.deadline_types?.label}</Td>
                  <Td className="whitespace-nowrap">{formatDate(d.due_date)}</Td>
                  <Td>{d.centers?.code ?? "All"}</Td>
                  <Td>
                    <VerificationBadge status={d.verification_status} />
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="Planning & past outcomes" aside={<CardLink href="/plan">Planning</CardLink>}>
          {planning.length === 0 ? (
            <EmptyState icon="plan" title="No planning records yet" compact />
          ) : (
            <Table head={["Edition", "Center", "Status", "Estimated total"]}>
              {planning.map((p) => (
                <tr key={p.id}>
                  <Td>{yearOf.get(p.edition_id)}</Td>
                  <Td>{p.centers?.code}</Td>
                  <Td>{p.planning_statuses && <PlanningStatusBadge code={p.planning_statuses.code} label={p.planning_statuses.label} />}</Td>
                  <Td>{formatMoney(p.estimated_total_usd)}</Td>
                </tr>
              ))}
            </Table>
          )}
          {outcomes.length > 0 && (
            <div className="mt-4 space-y-3">
              <h3 className="text-sm font-semibold">Outcome reports</h3>
              {outcomes.map((o) => (
                <div key={o.id} className="rounded-lg border border-line p-3 text-sm">
                  <p className="font-medium">
                    {yearOf.get(o.edition_id)} · {o.centers?.code ?? "CCSE"} · Attend again:{" "}
                    {o.attend_again ? ATTEND_AGAIN_LABELS[o.attend_again] : "Not recorded"}
                  </p>
                  {o.overall_assessment && <p className="mt-1 text-muted">{o.overall_assessment}</p>}
                  {o.follow_up_actions.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {o.follow_up_actions.map((f) => (
                        <li key={f.id} className="flex flex-wrap items-center gap-2">
                          <FollowUpBadge status={f.status} /> {f.action}
                          <span className="text-muted">
                            {f.owner_name ?? "Unassigned"}
                            {f.due_date && `, due ${formatDate(f.due_date)}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
