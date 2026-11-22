import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, PaperStatusBadge } from "@/components/ui/badge";
import { Card, EmptyState, Stat } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/confirm-button";
import { Disclosure } from "@/components/ui/disclosure";
import { Checkboxes, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Table, Td } from "@/components/ui/table";
import { createPaper, updatePaperStatus } from "@/lib/actions/papers";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listEditionOptions, listPapers, listThemes } from "@/lib/data";
import { formatDate, INDEXING_LABELS, options, PAPER_STATUS_LABELS, type PaperStatus } from "@/lib/domain";
import { ACCEPTED_STATUSES, wasSubmitted } from "@/lib/metrics";

export const metadata: Metadata = { title: "Papers" };

/** Status select plus, for indexed papers, where it is indexed. */
function PaperStatusForm({ id, status, indexedIn }: { id: string; status: PaperStatus; indexedIn: string[] }) {
  return (
    <form action={updatePaperStatus.bind(null, id)} className="space-y-2">
      <div className="flex items-center gap-2">
        <Select name="status" defaultValue={status} aria-label="Status" controlSize="sm" className="w-36" options={options(PAPER_STATUS_LABELS)} />
        <SubmitButton size="sm">Update</SubmitButton>
      </div>
      <details open={status === "indexed" && indexedIn.length === 0}>
        <summary className="cursor-pointer text-xs text-blue-700 hover:underline">Indexed in</summary>
        <Checkboxes name="indexed_in" options={options(INDEXING_LABELS)} defaultValues={indexedIn} />
      </details>
    </form>
  );
}

// Paper and publication tracking (SDS v3 4.14, FR-36): planned through
// submitted, accepted, presented, published and indexed.
export default async function PapersPage({ searchParams }: PageProps<"/papers">) {
  const user = await requireUser();
  const params = await searchParams;
  const preselect = typeof params.edition === "string" ? params.edition : undefined;
  const [papers, editions, centers, themes] = await Promise.all([listPapers(), listEditionOptions(), listCenters(), listThemes()]);
  const canAdd = can(user.role, "papers:submit");
  const canManage = can(user.role, "papers:manage");

  const submitted = papers.filter((p) => wasSubmitted({ status: p.status, submittedOn: p.milestones.submitted })).length;
  const accepted = papers.filter((p) => ACCEPTED_STATUSES.includes(p.status)).length;
  const indexed = papers.filter((p) => p.status === "indexed").length;
  const joint = papers.filter((p) => p.centers.length >= 2).length;

  return (
    <>
      <PageHeader
        title="Papers & publications"
        description="Track each paper from plan to indexed publication. These numbers feed the metrics dashboard."
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Submitted" value={submitted} icon="upload" />
        <Stat label="Accepted" value={accepted} icon="checkCircle" />
        <Stat label="Indexed" value={indexed} icon="list" />
        <Stat label="Joint (both centers)" value={joint} icon="users" />
      </div>

      <div className="space-y-4">
        {canAdd && (
          <Disclosure
            id="add"
            icon="file"
            title="Add a paper"
            description="Planned or already submitted. Dates are recorded as the status moves on."
            defaultOpen={!!preselect || papers.length === 0}
          >
            {editions.length === 0 ? (
              <EmptyState icon="calendar" title="No editions yet" compact>
                Add a conference edition in the catalog first.
              </EmptyState>
            ) : (
              <ActionForm action={createPaper} submitLabel="Add paper" className="grid gap-4 sm:grid-cols-2">
                <Field label="Conference edition" required>
                  <Select name="edition_id" required defaultValue={preselect ?? ""} placeholder="Choose…" options={editions} />
                </Field>
                <Field label="Title" required>
                  <Input name="title" required />
                </Field>
                <Field label="Authors" hint="As they appear on the paper.">
                  <Input name="authors" />
                </Field>
                <Field label="Research area">
                  <Select name="theme_id" placeholder="Not set" options={themes.map((t) => ({ value: t.id, label: t.name }))} />
                </Field>
                <Field label="Status">
                  <Select name="status" defaultValue="planned" options={options(PAPER_STATUS_LABELS)} />
                </Field>
                <fieldset className="text-sm">
                  <legend className="font-medium text-zinc-800">
                    Centers <span className="text-red-600" aria-hidden>*</span>
                  </legend>
                  <Checkboxes name="centers" options={centers.map((c) => ({ value: c.id, label: c.code }))} />
                  <span className="mt-1 block text-xs text-muted">Tick more than one center for a joint paper.</span>
                </fieldset>
                <Field label="Abstract" className="sm:col-span-2">
                  <Textarea name="abstract" rows={3} />
                </Field>
              </ActionForm>
            )}
          </Disclosure>
        )}

        <Card title="All papers">
          {papers.length === 0 ? (
            <EmptyState icon="file" title="No papers tracked yet">
              {canAdd ? "Add a paper above when you plan a submission." : "Papers appear here once members add them."}
            </EmptyState>
          ) : (
            <Table head={["Paper", "Conference", "Centers", "Milestones", "Status"]} minWidth={900} stack>
              {papers.map((p) => {
                const mayEdit = canManage || p.editorIds.includes(user.id);
                return (
                  <tr key={p.id}>
                    <Td>
                      <span className="font-medium">{p.title}</span>
                      <span className="block text-xs text-muted">
                        {[p.authors ?? p.leadAuthor, p.area].filter(Boolean).join(" · ")}
                      </span>
                    </Td>
                    <Td>
                      <Link href={`/catalog/${p.conferenceId}`} className="text-blue-700 hover:underline">
                        {p.edition}
                      </Link>
                    </Td>
                    <Td>
                      <span className="flex flex-wrap gap-1">
                        {p.centers.map((c) => (
                          <Badge key={c} tone="blue">
                            {c}
                          </Badge>
                        ))}
                        {p.centers.length >= 2 && <Badge tone="purple">Joint</Badge>}
                      </span>
                    </Td>
                    <Td className="text-xs whitespace-nowrap text-muted">
                      {(
                        [
                          ["Submitted", p.milestones.submitted],
                          ["Decision", p.milestones.decision],
                          ["Presented", p.milestones.presented],
                          ["Published", p.milestones.published],
                          ["Indexed", p.milestones.indexed],
                        ] as const
                      )
                        .filter(([, d]) => d)
                        .map(([label, d]) => (
                          <span key={label} className="block">
                            {label} {formatDate(d)}
                          </span>
                        ))}
                      {p.indexedIn.length > 0 && (
                        <span className="block">
                          In {p.indexedIn.map((i) => INDEXING_LABELS[i as keyof typeof INDEXING_LABELS] ?? i).join(", ")}
                        </span>
                      )}
                    </Td>
                    <Td>
                      {mayEdit ? (
                        <PaperStatusForm id={p.id} status={p.status} indexedIn={p.indexedIn} />
                      ) : (
                        <PaperStatusBadge status={p.status} />
                      )}
                    </Td>
                  </tr>
                );
              })}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
