import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EditionForm } from "@/components/catalog/edition-form";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, FollowUpBadge, InfoStatusBadge, PlanningStatusBadge, VerificationBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, Notice } from "@/components/ui/card";
import { Table, Td } from "@/components/ui/table";
import { createEdition } from "@/lib/actions/catalog";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { getConference } from "@/lib/data";
import { ATTEND_AGAIN_LABELS, formatDate, formatMoney, FORMAT_LABELS, RELEVANCE_LABELS } from "@/lib/domain";

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm break-words">{value || <span className="text-muted">Not recorded</span>}</dd>
    </div>
  );
}

function ExternalLink({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <a href={href} className="text-blue-700 hover:underline" rel="noreferrer" target="_blank">
      {href}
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

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm text-muted">
        <Link href="/catalog" className="hover:underline">
          Conference Catalog
        </Link>{" "}
        / {c.acronym ?? c.name}
      </nav>
      <PageHeader
        title={c.name}
        description="Decision-support view: identity, yearly editions, sources and prior outcomes."
        actions={
          <>
            <ButtonLink href="/plan">Evaluate &amp; Plan</ButtonLink>
            {canEdit && (
              <ButtonLink href={`/catalog/${c.id}/edit`} variant="primary">
                Edit conference
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Card title="Conference Profile" aside={!c.is_active && <Badge>Inactive</Badge>}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Acronym" value={c.acronym} />
            <Detail label="Organizer" value={c.organizer} />
            <Detail label="Official website" value={<ExternalLink href={c.official_website} />} />
            <Detail label="Recurring" value={c.is_recurring ? "Recurring" : "One-time"} />
            <Detail label="Audience" value={c.audience} />
            <Detail label="Orientation" value={c.orientation} />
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

        <Card title="Yearly Editions" aside={<span className="text-xs text-muted">Prior years are never overwritten</span>}>
          {editions.length === 0 ? (
            <p className="text-sm text-muted">No editions recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {editions.map((e) => (
                <li key={e.id} className="rounded-lg border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{e.edition_label ?? `${e.year} Edition`}</h3>
                    <span className="flex items-center gap-3">
                      <InfoStatusBadge status={e.information_status} />
                      {canEdit && (
                        <Link href={`/catalog/${c.id}/editions/${e.id}`} className="text-sm text-blue-700 hover:underline">
                          Edit
                        </Link>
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
                  </dl>
                  {e.source_evidence.length > 0 && (
                    <div className="mt-3 border-t border-line pt-3">
                      <p className="text-xs text-muted">Sources</p>
                      <ul className="mt-1 space-y-1 text-sm">
                        {e.source_evidence.map((s) => (
                          <li key={s.id} className="flex flex-wrap items-center gap-2">
                            <ExternalLink href={s.url} />
                            <VerificationBadge status={s.verification_status} />
                            {s.last_checked_at && <span className="text-xs text-muted">checked {formatDate(s.last_checked_at)}</span>}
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
          <Card title="Add an Edition" className="xl:col-span-2">
            <div className="mb-4">
              <Notice>
                Each year gets its own edition. Leave unknown fields blank and set the Information Status, rather than
                guessing values.
              </Notice>
            </div>
            <EditionForm action={createEdition.bind(null, c.id)} submitLabel="Add Edition" />
          </Card>
        )}

        <Card title="Deadlines" aside={<Link href="/deadlines" className="text-sm text-blue-700 hover:underline">All deadlines</Link>}>
          {deadlines.length === 0 ? (
            <p className="text-sm text-muted">No deadlines recorded.</p>
          ) : (
            <Table head={["Edition", "Type", "Date", "Center", "Verification"]}>
              {deadlines.map((d) => (
                <tr key={d.id}>
                  <Td>{yearOf.get(d.edition_id)}</Td>
                  <Td>{d.deadline_types?.label}</Td>
                  <Td>{formatDate(d.due_date)}</Td>
                  <Td>{d.centers?.code ?? "All"}</Td>
                  <Td>
                    <VerificationBadge status={d.verification_status} />
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="Planning & Prior Outcomes">
          {planning.length === 0 ? (
            <p className="text-sm text-muted">No planning records yet.</p>
          ) : (
            <Table head={["Edition", "Center", "Status", "Estimated total"]}>
              {planning.map((p) => (
                <tr key={p.id}>
                  <Td>{yearOf.get(p.edition_id)}</Td>
                  <Td>{p.centers?.code}</Td>
                  <Td>{p.planning_statuses && <PlanningStatusBadge code={p.planning_statuses.code} label={p.planning_statuses.label} />}</Td>
                  <Td>{formatMoney(p.estimated_total)}</Td>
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
