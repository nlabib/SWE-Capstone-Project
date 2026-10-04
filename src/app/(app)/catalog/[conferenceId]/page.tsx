import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, InfoStatusBadge, PlanningStatusBadge, VerificationBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, Notice } from "@/components/ui/card";
import { Table, Td } from "@/components/ui/table";
import { getConference } from "@/lib/data";
import { formatDate, formatMoney, type PlanningRecord } from "@/lib/domain";

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">{value ?? <span className="text-muted">Not recorded</span>}</dd>
    </div>
  );
}

function estimatedTotal(p: PlanningRecord) {
  const parts = [p.registration, p.travel, p.lodging, p.other];
  if (parts.every((v) => v == null)) return null;
  return parts.reduce<number>((sum, v) => sum + (v ?? 0), 0);
}

export default async function ConferencePage({ params }: PageProps<"/catalog/[conferenceId]">) {
  const { conferenceId } = await params;
  const data = await getConference(conferenceId);
  if (!data) notFound();
  const { conference: c, editions, deadlines, planning, followUps } = data;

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
            <ButtonLink href="/discover" variant="gold">
              Check for new edition
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Card title="Conference Profile">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Acronym" value={c.acronym} />
            <Detail label="Organizer" value={c.organizer} />
            <Detail
              label="Official website"
              value={
                c.officialWebsite && (
                  <a href={c.officialWebsite} className="text-blue-700 hover:underline" rel="noreferrer" target="_blank">
                    {c.officialWebsite}
                  </a>
                )
              }
            />
            <Detail label="Recurring" value={c.recurring ? "Recurring" : "One-time"} />
            <Detail label="Relevant centers" value={c.centers} />
            <Detail
              label="Themes"
              value={
                <span className="flex flex-wrap gap-1">
                  {c.themes.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </span>
              }
            />
          </dl>
          {c.description && <p className="mt-4 text-sm text-muted">{c.description}</p>}
          <div className="mt-4">
            <Notice>
              Center-specific relevance: the same conference can be high priority for one center and only potential
              interest for the other. Final criteria and weights are sponsor-defined.
            </Notice>
          </div>
        </Card>

        <Card title="Yearly Editions" aside={<span className="text-xs text-muted">Prior years are never overwritten</span>}>
          {editions.length === 0 ? (
            <p className="text-sm text-muted">No editions recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {editions.map((e) => (
                <li key={e.id} className="rounded-lg border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{e.year} Edition</h3>
                    <InfoStatusBadge status={e.informationStatus} />
                  </div>
                  <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Detail
                      label="Dates"
                      value={e.startDate ? `${formatDate(e.startDate)} – ${formatDate(e.endDate)}` : null}
                    />
                    <Detail label="Location" value={e.location} />
                    <Detail label="Format" value={e.format} />
                    <Detail label="Source" value={e.sourceUrl} />
                    <Detail label="Last verified" value={e.lastVerifiedAt && formatDate(e.lastVerifiedAt)} />
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Deadlines">
          {deadlines.length === 0 ? (
            <p className="text-sm text-muted">No deadlines recorded.</p>
          ) : (
            <Table head={["Type", "Date", "Center", "Verification"]}>
              {deadlines.map((d) => (
                <tr key={d.id}>
                  <Td>{d.type}</Td>
                  <Td>{formatDate(d.date)}</Td>
                  <Td>{d.center}</Td>
                  <Td>
                    <VerificationBadge status={d.verification} />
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
                  <Td>{editions.find((e) => e.id === p.editionId)?.year}</Td>
                  <Td>{p.center}</Td>
                  <Td>
                    <PlanningStatusBadge status={p.status} />
                  </Td>
                  <Td>{formatMoney(estimatedTotal(p))}</Td>
                </tr>
              ))}
            </Table>
          )}
          {followUps.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-semibold">Open follow-ups</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {followUps.map((f) => (
                  <li key={f.id}>
                    {f.action} <span className="text-muted">({f.owner}, due {formatDate(f.dueDate)})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
