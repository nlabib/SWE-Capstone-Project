import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { ParticipationBadge } from "@/components/ui/badge";
import { Card, EmptyState, Notice } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/confirm-button";
import { Disclosure } from "@/components/ui/disclosure";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";
import { moveParticipation, requestParticipation } from "@/lib/actions/participation";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import {
  getMyProfile,
  listCenters,
  listEditionOptions,
  listPapers,
  listParticipationRequests,
  listProfilesForPicking,
  personName,
} from "@/lib/data";
import { EVENT_ROLE_LABELS, formatDate, formatMoney, MEMBER_TYPE_LABELS, options } from "@/lib/domain";

export const metadata: Metadata = { title: "Participation" };

type Request = Awaited<ReturnType<typeof listParticipationRequests>>[number];
type Step = Parameters<typeof moveParticipation>[1];

const SUPERVISOR_ROLES = ["supervisor", "coordinator", "admin", "research_office"];

/** Optional note plus one button per allowed move, all in one form. */
function Decide({ id, steps }: { id: string; steps: [Step, string, "primary" | "secondary" | "danger"][] }) {
  return (
    <form className="flex flex-wrap items-center gap-2">
      {steps.length > 1 && <Input name="note" controlSize="sm" placeholder="Note (optional)" aria-label="Note" className="w-44" />}
      {steps.map(([step, label, variant]) => (
        <SubmitButton key={step} size="sm" variant={variant} formAction={moveParticipation.bind(null, id, step)}>
          {label}
        </SubmitButton>
      ))}
    </form>
  );
}

function Who({ r }: { r: Request }) {
  return (
    <>
      <span className="font-medium">{r.person}</span>
      <span className="block text-xs text-muted">
        {r.center} · {MEMBER_TYPE_LABELS[r.memberType]} · {EVENT_ROLE_LABELS[r.eventRole]}
        {r.paper && ` · “${r.paper}”`}
      </span>
    </>
  );
}

function Edition({ r }: { r: Request }) {
  return (
    <>
      <Link href={`/catalog/${r.conferenceId}`} className="text-blue-700 hover:underline">
        {r.edition}
      </Link>
      {r.startDate && <span className="block text-xs text-muted">{formatDate(r.startDate)}</span>}
    </>
  );
}

// Participation requests and approvals (SDS v3 4.14, FR-37): a member asks,
// their supervisor recommends, a coordinator approves, attendance is recorded.
export default async function ParticipationPage({ searchParams }: PageProps<"/participation">) {
  const user = await requireUser();
  const params = await searchParams;
  const preselect = typeof params.edition === "string" ? params.edition : undefined;
  const [requests, editions, centers, profile, people, papers] = await Promise.all([
    listParticipationRequests(),
    listEditionOptions(),
    listCenters(),
    getMyProfile(user.id),
    listProfilesForPicking(),
    listPapers(),
  ]);
  const canRequest = can(user.role, "participation:request");
  const canApprove = can(user.role, "participation:approve");

  const mine = requests.filter((r) => r.personId === user.id);
  const toRecommend = requests.filter((r) => r.supervisorId === user.id && r.status === "requested" && r.personId !== user.id);
  // Coordinators don't decide their own trips (the database refuses it); admins can.
  const decidable = canApprove ? requests.filter((r) => r.personId !== user.id || user.role === "admin") : [];
  const toDecide = decidable.filter((r) => r.status === "requested" || r.status === "recommended");
  const toConfirm = decidable.filter((r) => r.status === "approved");
  const myCenter = centers.find((c) => c.code === profile?.centers?.code)?.id ?? "";
  const myPapers = papers.filter((p) => p.editorIds.includes(user.id));
  const supervisors = people
    .filter((p) => SUPERVISOR_ROLES.includes(p.role) && p.id !== user.id)
    .map((p) => ({ value: p.id, label: `${personName(p)}${p.centers ? ` (${p.centers.code})` : ""}` }));

  return (
    <>
      <PageHeader
        title="Participation"
        description="Ask to attend a conference, get your supervisor's recommendation, and track the coordinator's decision."
      />

      <div className="space-y-4">
        {canRequest && (
          <Disclosure
            id="request"
            icon="flag"
            title="Request to attend"
            description="Say which edition, what you'd do there, and whether you can share travel."
            defaultOpen={!!preselect}
          >
            {editions.length === 0 ? (
              <EmptyState icon="calendar" title="No editions yet" compact>
                Conferences need an edition in the catalog before anyone can ask to attend.
              </EmptyState>
            ) : (
              <ActionForm action={requestParticipation} submitLabel="Send request" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Conference edition" required>
                  <Select name="edition_id" required defaultValue={preselect ?? ""} placeholder="Choose…" options={editions} />
                </Field>
                <Field label="Your center" required>
                  <Select name="center_id" required defaultValue={myCenter} placeholder="Choose…" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                </Field>
                <Field label="You are" required>
                  <Select name="member_type" required defaultValue={profile?.member_type ?? ""} placeholder="Choose…" options={options(MEMBER_TYPE_LABELS)} />
                </Field>
                <Field label="Role at the event">
                  <Select name="event_role" defaultValue="attendee" options={options(EVENT_ROLE_LABELS)} />
                </Field>
                <Field label="Paper" hint={myPapers.length === 0 ? "Add papers on the Papers page." : undefined}>
                  <Select name="paper_id" placeholder="None" options={myPapers.map((p) => ({ value: p.id, label: `${p.title} (${p.edition})` }))} />
                </Field>
                <Field label="Supervisor" hint="They recommend before a coordinator decides.">
                  <Select name="supervisor_id" placeholder="None" options={supervisors} />
                </Field>
                <Field label="Estimated cost (USD)">
                  <Input name="estimated_cost" type="number" min={0} step="0.01" />
                </Field>
                <div className="flex flex-col justify-end gap-2 pb-2">
                  <Checkbox name="shares_travel" label="Can share travel" />
                  <Checkbox name="shares_lodging" label="Can share accommodation" />
                </div>
                <Field label="Notes" className="sm:col-span-2 lg:col-span-1">
                  <Textarea name="notes" rows={2} />
                </Field>
              </ActionForm>
            )}
          </Disclosure>
        )}

        {toRecommend.length > 0 && (
          <Card title="Waiting for your recommendation" description="Requests that name you as supervisor.">
            <Table head={["Who", "Conference", "Cost", ""]} minWidth={760} stack>
              {toRecommend.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <Who r={r} />
                  </Td>
                  <Td>
                    <Edition r={r} />
                  </Td>
                  <Td className="tabular-nums">{formatMoney(r.estimatedCost)}</Td>
                  <Td>
                    <Decide
                      id={r.id}
                      steps={[
                        ["recommend", "Recommend", "primary"],
                        ["decline_recommendation", "Don't recommend", "secondary"],
                      ]}
                    />
                  </Td>
                </tr>
              ))}
            </Table>
          </Card>
        )}

        {canApprove && (
          <Card title="Decisions" description="Approve or decline. A supervisor's recommendation shows when there is one.">
            {toDecide.length === 0 ? (
              <EmptyState icon="checkCircle" title="Nothing waiting for a decision" compact />
            ) : (
              <Table head={["Who", "Conference", "Status", "Cost", ""]} minWidth={900} stack>
                {toDecide.map((r) => (
                  <tr key={r.id}>
                    <Td>
                      <Who r={r} />
                    </Td>
                    <Td>
                      <Edition r={r} />
                    </Td>
                    <Td>
                      <ParticipationBadge status={r.status} />
                      {r.supervisor && (
                        <span className="block text-xs text-muted">
                          Supervisor: {r.supervisor}
                          {r.supervisorNote && ` (“${r.supervisorNote}”)`}
                        </span>
                      )}
                    </Td>
                    <Td className="tabular-nums">{formatMoney(r.estimatedCost)}</Td>
                    <Td>
                      <Decide
                        id={r.id}
                        steps={[
                          ["approve", "Approve", "primary"],
                          ["decline", "Decline", "danger"],
                        ]}
                      />
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
            {toConfirm.length > 0 && (
              <div className="mt-4">
                <h3 className="mb-2 text-sm font-semibold">Approved: confirm attendance afterwards</h3>
                <ul className="space-y-2 text-sm">
                  {toConfirm.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                      <span>
                        {r.person} · {r.edition}
                      </span>
                      <Decide id={r.id} steps={[["attended", "Mark attended", "secondary"]]} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        )}

        <Card title="My requests">
          {mine.length === 0 ? (
            <EmptyState icon="flag" title="You haven't asked to attend anything yet" compact />
          ) : (
            <Table head={["Conference", "Role", "Status", "Notes", ""]} minWidth={760} stack>
              {mine.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <Edition r={r} />
                  </Td>
                  <Td>{EVENT_ROLE_LABELS[r.eventRole]}</Td>
                  <Td>
                    <ParticipationBadge status={r.status} />
                  </Td>
                  <Td className="text-xs text-muted">{[r.supervisorNote, r.decisionNote].filter(Boolean).join(" · ") || "—"}</Td>
                  <Td>
                    {(r.status === "requested" || r.status === "recommended" || r.status === "approved") && (
                      <Decide id={r.id} steps={[["cancel", "Cancel", "secondary"]]} />
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="Everyone going" description="Approved and attended requests across both centers.">
          {requests.filter((r) => r.status === "approved" || r.status === "attended").length === 0 ? (
            <EmptyState icon="users" title="No approved participation yet" compact />
          ) : (
            <Table head={["Who", "Conference", "Status", "Shares"]} minWidth={700} stack>
              {requests
                .filter((r) => r.status === "approved" || r.status === "attended")
                .map((r) => (
                  <tr key={r.id}>
                    <Td>
                      <Who r={r} />
                    </Td>
                    <Td>
                      <Edition r={r} />
                    </Td>
                    <Td>
                      <ParticipationBadge status={r.status} />
                    </Td>
                    <Td className="text-xs">{[r.sharesTravel && "Travel", r.sharesLodging && "Lodging"].filter(Boolean).join(", ") || "—"}</Td>
                  </tr>
                ))}
            </Table>
          )}
          <div className="mt-3">
            <Notice>
              See <Link href="/joint" className="font-medium underline">Joint planning</Link> for editions both centers attend.
            </Notice>
          </div>
        </Card>
      </div>
    </>
  );
}
