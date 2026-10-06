import type { Metadata } from "next";
import Link from "next/link";
import { StatusForm } from "@/components/catalog/sponsor-panels";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, ParticipationBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Stat } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Checkboxes, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { createJointActivity, setJointActivityStatus } from "@/lib/actions/joint";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import {
  listCenters,
  listEditionOptions,
  listJointActivities,
  listPapers,
  listParticipationRequests,
  listProfilesForPicking,
  personName,
} from "@/lib/data";
import { JOINT_KIND_LABELS, JOINT_STATUS_LABELS, options } from "@/lib/domain";
import { expertiseMatches, jointPlans, type JointSuggestion } from "@/lib/joint";

export const metadata: Metadata = { title: "Joint planning" };

const SUGGESTION_LABELS: Record<JointSuggestion, string> = {
  shared_travel: "Share travel and accommodation",
  joint_paper: "Joint paper or session",
  group_registration: "Ask for group registration",
};

// Joint planning between CAC and CDSA (SDS v3 4.15, FR-38).
export default async function JointPage({ searchParams }: PageProps<"/joint">) {
  const user = await requireUser();
  const params = await searchParams;
  const topic = typeof params.topic === "string" ? params.topic.trim() : "";
  const [requests, activities, papers, profiles, editions, centers] = await Promise.all([
    listParticipationRequests(),
    listJointActivities(),
    listPapers(),
    listProfilesForPicking(),
    listEditionOptions(),
    listCenters(),
  ]);
  const canManage = can(user.role, "joint:manage");

  const byEdition = new Map(requests.map((r) => [r.editionId, r]));
  const plans = jointPlans(
    requests.map((r) => ({
      editionId: r.editionId,
      personId: r.personId,
      name: r.person,
      center: r.center,
      status: r.status,
      sharesTravel: r.sharesTravel,
      sharesLodging: r.sharesLodging,
    })),
  )
    .filter((p) => p.suggestions.length > 0)
    .sort((a, b) => b.centers.length - a.centers.length || b.people.length - a.people.length);
  const shared = plans.filter((p) => p.centers.length >= 2);
  const jointPapers = papers.filter((p) => p.centers.length >= 2);
  const matches = topic
    ? expertiseMatches(
        topic,
        profiles.map((p) => ({ id: p.id, name: personName(p), center: p.centers?.code ?? null, interests: p.research_interests })),
      )
    : [];

  return (
    <>
      <PageHeader
        title="Joint planning"
        description="Where CAC and CDSA overlap: shared conferences, joint papers and sessions, and who knows what."
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Editions both centers attend" value={shared.length} icon="users" />
        <Stat label="Joint papers" value={jointPapers.length} icon="file" href="/papers" />
        <Stat label="Joint activities" value={activities.filter((a) => a.status !== "cancelled").length} icon="flag" />
        <Stat label="Researchers with interests" value={profiles.filter((p) => p.research_interests.length > 0).length} icon="search" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0 space-y-4">
          <Card title="Coordination suggestions" description="From who has asked to attend. Both centers going, or three or more people, triggers a suggestion.">
            {plans.length === 0 ? (
              <EmptyState icon="users" title="No overlaps yet" compact>
                Suggestions appear once people from both centers ask to attend the same edition.
              </EmptyState>
            ) : (
              <ul className="space-y-3">
                {plans.map((p) => {
                  const r = byEdition.get(p.editionId)!;
                  return (
                    <li key={p.editionId} className="rounded-lg border border-line p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link href={`/catalog/${r.conferenceId}`} className="font-medium text-blue-700 hover:underline">
                          {r.edition}
                        </Link>
                        <span className="flex gap-1">
                          {p.centers.map((c) => (
                            <Badge key={c} tone="blue">
                              {c}
                            </Badge>
                          ))}
                        </span>
                      </div>
                      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                        {p.people.map((x) => (
                          <li key={x.personId} className="flex items-center gap-1.5">
                            {x.name} <span className="text-xs text-muted">{x.center}</span>
                            <ParticipationBadge status={x.status} />
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 flex flex-wrap gap-1.5">
                        {p.suggestions.map((s) => (
                          <Badge key={s} tone="purple">
                            {SUGGESTION_LABELS[s]}
                          </Badge>
                        ))}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {canManage && (
            <Disclosure id="add" title="Record a joint activity" description="A shared paper, session, workshop, booth, trip or group registration.">
              <ActionForm action={createJointActivity} submitLabel="Save activity" className="grid gap-4 sm:grid-cols-2">
                <Field label="Kind" required>
                  <Select name="kind" required placeholder="Choose…" options={options(JOINT_KIND_LABELS)} />
                </Field>
                <Field label="Title" required>
                  <Input name="title" required />
                </Field>
                <Field label="Conference edition">
                  <Select name="edition_id" placeholder="Not tied to one" options={editions} />
                </Field>
                <Field label="Status">
                  <Select name="status" defaultValue="proposed" options={options(JOINT_STATUS_LABELS)} />
                </Field>
                <fieldset className="text-sm">
                  <legend className="font-medium text-zinc-800">
                    Centers involved <span className="text-red-600" aria-hidden>*</span>
                  </legend>
                  <Checkboxes name="centers" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                </fieldset>
                <Field label="Notes">
                  <Textarea name="notes" rows={2} />
                </Field>
              </ActionForm>
            </Disclosure>
          )}

          <Card title="Joint activities">
            {activities.length === 0 ? (
              <EmptyState icon="flag" title="No joint activities recorded" compact />
            ) : (
              <Table head={["Activity", "Conference", "Centers", "Status"]} minWidth={700}>
                {activities.map((a) => (
                  <tr key={a.id}>
                    <Td>
                      <span className="font-medium">{a.title}</span>
                      <span className="block text-xs text-muted">{JOINT_KIND_LABELS[a.kind]}</span>
                    </Td>
                    <Td>
                      {a.conferenceId ? (
                        <Link href={`/catalog/${a.conferenceId}`} className="text-blue-700 hover:underline">
                          {a.edition}
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </Td>
                    <Td>{a.centers.join(" + ")}</Td>
                    <Td>
                      {canManage ? (
                        <StatusForm action={setJointActivityStatus.bind(null, a.id)} value={a.status} choices={options(JOINT_STATUS_LABELS)} />
                      ) : (
                        JOINT_STATUS_LABELS[a.status]
                      )}
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card title="Find shared expertise" description="Match a topic against everyone's saved research interests.">
            <form action="/joint" className="flex gap-2">
              <Input name="topic" defaultValue={topic} placeholder="e.g. federated learning" aria-label="Topic" />
              <Button type="submit" variant="primary">
                <Icon name="search" />
                Find
              </Button>
            </form>
            <div className="mt-4">
              {!topic ? (
                <p className="text-sm text-muted">
                  People add interests on their <Link href="/account/profile" className="text-blue-700 hover:underline">profile</Link>.
                </p>
              ) : matches.length === 0 ? (
                <EmptyState icon="search" title="Nobody lists this topic yet" compact />
              ) : (
                <ul className="space-y-2 text-sm">
                  {matches.map(({ researcher: r, shared }) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                      <span>
                        <span className="font-medium">{r.name}</span>
                        {r.center && <span className="text-muted"> · {r.center}</span>}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        {shared.map((t) => (
                          <Badge key={t}>{t}</Badge>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card title="Joint papers" aside={<Link href="/papers" className="text-sm font-medium text-blue-700 hover:underline">All papers</Link>}>
            {jointPapers.length === 0 ? (
              <EmptyState icon="file" title="No joint papers yet" compact />
            ) : (
              <ul className="space-y-2 text-sm">
                {jointPapers.map((p) => (
                  <li key={p.id}>
                    <span className="font-medium">{p.title}</span>
                    <span className="block text-xs text-muted">
                      {p.edition} · {p.centers.join(" + ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
