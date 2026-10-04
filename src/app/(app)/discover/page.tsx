import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card, Notice } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";
import { rejectSubmission, submitConferenceUrl, submitRecommendation } from "@/lib/actions/intake";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listPendingSubmissions, listThemes } from "@/lib/data";
import { formatDate } from "@/lib/domain";

const KIND_LABELS = {
  known_conference: "URL check",
  theme_search: "Theme search",
  manual_recommendation: "Recommendation",
} as const;

export default async function DiscoverPage() {
  const user = await requireUser();
  const canSubmit = can(user.role, "conference:recommend");
  const canReview = can(user.role, "extraction:review");
  const [submissions, themes, centers] = await Promise.all([listPendingSubmissions(), listThemes(), listCenters()]);

  return (
    <>
      <PageHeader
        title="Discover & Monitor"
        description="Check a known conference, search by theme, or recommend one. Everything found here is a candidate until a person approves it."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        {canSubmit && (
          <Card title="Check a Known Conference or Import a New One" className="xl:col-span-2">
            <p className="mb-4 text-sm text-muted">
              Paste the official conference URL. It goes to the review queue; nothing in the catalog changes until an
              authorized user reviews and approves it.
            </p>
            <ActionForm action={submitConferenceUrl} submitLabel="Check / Pull Information" variant="gold" className="space-y-3">
              <Field label="Official conference URL">
                <Input name="url" type="url" required placeholder="https://conference.example.org" />
              </Field>
            </ActionForm>
          </Card>
        )}

        <Card id="review" title="Review Queue" aside={<span className="text-xs text-muted">Human verification required</span>}>
          {submissions.length === 0 ? (
            <p className="text-sm text-muted">Nothing is waiting for review.</p>
          ) : (
            <Table head={["Submission", "Type", "Submitted", ""]}>
              {submissions.map((s) => (
                <tr key={s.id}>
                  <Td>
                    <span className="block font-medium">{s.conference_name ?? (s.submitted_url && new URL(s.submitted_url).host)}</span>
                    {s.submitted_url && (
                      <a href={s.submitted_url} target="_blank" rel="noreferrer" className="block break-all text-xs text-blue-700 hover:underline">
                        {s.submitted_url}
                      </a>
                    )}
                    {s.notes && <span className="block text-xs text-muted">{s.notes}</span>}
                  </Td>
                  <Td>
                    <Badge>{KIND_LABELS[s.kind]}</Badge>
                  </Td>
                  <Td>{formatDate(s.created_at)}</Td>
                  <Td>
                    {canReview ? (
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/catalog/new?submission=${s.id}`} className="text-sm font-medium text-blue-700 hover:underline">
                          Create conference
                        </Link>
                        <form action={rejectSubmission.bind(null, s.id)}>
                          <button type="submit" className="text-sm text-red-700 hover:underline">
                            Reject
                          </button>
                        </form>
                      </div>
                    ) : (
                      <span className="text-xs text-muted">Awaiting review</span>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="AI-Assisted Extraction" aside={<span className="text-xs font-semibold text-amber-800">Needs API key</span>}>
          <Notice tone="warn">
            Pulling dates, deadlines and locations from a conference page automatically isn&apos;t turned on yet: AI
            extraction needs an AI provider API key. Until then a reviewer fills in the details. AI suggestions, when
            enabled, will always be reviewable candidates and never update verified records on their own.
          </Notice>
        </Card>

        {canSubmit && (
          <Card title="Manual Recommendation" aside={<span className="text-xs text-muted">Faculty / Contributor</span>}>
            <ActionForm action={submitRecommendation} submitLabel="Submit Recommendation">
              <Field label="Conference URL">
                <Input name="url" type="url" placeholder="https://" />
              </Field>
              <Field label="Conference name">
                <Input name="name" />
              </Field>
              <Field label="Why might this be relevant?">
                <Textarea name="reason" />
              </Field>
            </ActionForm>
          </Card>
        )}

        <Card title="Theme-Based Discovery" aside={<span className="text-xs text-muted">Bounded search</span>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Theme / topic">
              <Select name="theme" disabled options={themes.map((t) => ({ value: t.id, label: t.name }))} />
            </Field>
            <Field label="Relevant center">
              <Select name="center" disabled placeholder="Either / Both" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
            </Field>
            <Field label="Year / date range">
              <Input name="year" disabled placeholder="2027" />
            </Field>
            <Field label="Geography">
              <Input name="geography" disabled placeholder="e.g. Southeast US" />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button disabled>Search for Candidate Conferences</Button>
            <span className="text-xs text-muted">Theme search is planned for a later sprint.</span>
          </div>
        </Card>
      </div>
    </>
  );
}
