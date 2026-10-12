import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, VerificationBadge } from "@/components/ui/badge";
import { ActionForm } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Notice } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { approveSubmission, closeSubmissionUnchanged, pullSubmission, rejectSubmission } from "@/lib/actions/intake";
import { requirePermission } from "@/lib/auth/session";
import { getSubmissionReview, listDeadlineTypes } from "@/lib/data";
import { formatDate, FORMAT_LABELS, INFORMATION_STATUS_LABELS, options } from "@/lib/domain";
import { acceptByDefault, displayValue, fieldDef, type FieldDef } from "@/lib/intake/review";

export const metadata: Metadata = { title: "Review candidate" };

const GROUPS = [
  { table: "conferences", title: "Conference", description: "Stable details shared by every year." },
  { table: "conference_editions", title: "Edition", description: "This year's dates, place and website." },
  { table: "deadlines", title: "Deadlines", description: "Each one becomes a deadline on the edition." },
] as const;

function ValueInput({ id, def, value }: { id: string; def: FieldDef; value: string }) {
  const name = `value:${id}`;
  const label = `${def.label} to save`;
  if (def.kind === "format") {
    return <Select name={name} aria-label={label} defaultValue={value} placeholder="Unknown" options={options(FORMAT_LABELS)} />;
  }
  if (def.kind === "longtext") return <Textarea name={name} aria-label={label} defaultValue={value} rows={3} />;
  const type = def.kind === "date" ? "date" : def.kind === "year" ? "number" : def.kind === "url" ? "url" : "text";
  return <Input name={name} aria-label={label} type={type} defaultValue={value} />;
}

function shown(def: FieldDef, v: unknown) {
  const text = displayValue(v);
  if (!text) return <span className="text-muted">Not recorded</span>;
  if (def.kind === "date") return formatDate(text);
  if (def.kind === "format") return FORMAT_LABELS[text as keyof typeof FORMAT_LABELS] ?? text;
  return text;
}

export default async function ReviewSubmissionPage({ params, searchParams }: PageProps<"/discover/review/[submissionId]">) {
  await requirePermission("extraction:review");
  const { submissionId } = await params;
  const { problem } = await searchParams;
  const [data, deadlineTypes] = await Promise.all([getSubmissionReview(submissionId), listDeadlineTypes()]);
  if (!data) notFound();
  const { submission, suggestions, source } = data;
  const typeLabels = new Map(deadlineTypes.map((t) => [t.code, t.label]));
  const evidence = ((source?.metadata as { evidence?: Record<string, string> } | null)?.evidence ?? {}) as Record<string, string>;
  const meta = (source?.metadata ?? {}) as {
    redirects?: string[];
    truncated?: boolean;
    json_ld_types?: string[];
    ai?: { status: "used"; found: number } | { status: "failed"; message: string } | null;
  };
  const aiCount = suggestions.filter((s) => s.method === "ai").length;
  const conference = submission.conferences;
  const edition = submission.conference_editions;
  const pending = submission.status === "pending";
  const title = submission.conference_name ?? conference?.name ?? submission.submitted_url ?? "Submission";

  return (
    <>
      <PageHeader
        title="Review extracted details"
        breadcrumbs={[
          { label: "Discover", href: "/discover" },
          { label: "Review queue", href: "/discover#review" },
        ]}
        description="Values pulled from the conference's own page. Nothing changes in the catalog until you approve, and recorded values are only replaced when you tick them."
      />

      <div className="grid items-start gap-4 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          {!pending && <Notice tone="success">This submission was already reviewed.</Notice>}
          {pending && typeof problem === "string" && suggestions.length === 0 && (
            <Notice tone="warn">The page couldn&apos;t be read: {problem.slice(0, 300)}</Notice>
          )}
          {pending && meta.ai?.status === "failed" && (
            <Notice tone="warn">
              AI-assisted extraction didn&apos;t run on this check: {meta.ai.message} Only the rule-based results are shown; check
              the page again to retry.
            </Notice>
          )}

          {pending && suggestions.length === 0 && source && submission.conference_id ? (
            <Card title={title}>
              {meta.ai?.status === "failed" ? (
                <EmptyState icon="alert" title="The rules found nothing new">
                  AI-assisted extraction didn&apos;t run, so fields the rules can&apos;t read weren&apos;t checked. Check the page
                  again, or mark it checked if you&apos;ve confirmed the page yourself.
                </EmptyState>
              ) : (
                <EmptyState icon="checkCircle" title="Nothing new on the page">
                  Everything the page lists already matches the catalog. Mark it checked to confirm the source and close this submission.
                </EmptyState>
              )}
              <ActionForm
                action={closeSubmissionUnchanged.bind(null, submission.id)}
                submitLabel="Mark checked, nothing to change"
                pendingLabel="Saving…"
                className="mt-4 flex justify-center"
              >
                {null}
              </ActionForm>
            </Card>
          ) : pending && suggestions.length === 0 ? (
            <Card title={title}>
              <EmptyState icon="sparkles" title="No candidate values yet">
                Pull the page to read its dates, place and deadlines, or add the conference by hand.
              </EmptyState>
            </Card>
          ) : (
            pending && (
              <ActionForm
                action={approveSubmission.bind(null, submission.id)}
                submitLabel="Approve ticked values"
                pendingLabel="Saving…"
                resetOnSuccess={false}
                className="space-y-4"
              >
                <Notice>
                  {conference ? (
                    <>
                      Matches <strong>{conference.name}</strong> in the catalog
                      {edition ? ` and its ${edition.year} edition` : "; approving adds a new edition"}. Prior editions are never
                      overwritten.
                    </>
                  ) : (
                    <>Not in the catalog yet. Approving adds the conference and this edition.</>
                  )}
                </Notice>
                {aiCount > 0 && (
                  <Notice tone="warn">
                    {aiCount} value{aiCount === 1 ? " was" : "s were"} suggested by AI from the page text the rules couldn&apos;t
                    read. They aren&apos;t ticked: check each one against the quoted passage and the page before approving.
                  </Notice>
                )}
                {GROUPS.map((group) => {
                  const rows = suggestions.filter((s) => s.target_table === group.table);
                  if (rows.length === 0) return null;
                  return (
                    <Card key={group.table} title={group.title} description={group.description}>
                      <ul className="-my-2 divide-y divide-line">
                        {rows.map((s) => {
                          const def = fieldDef(s.target_table, s.field_name, typeLabels.get(s.field_name));
                          if (!def) return null;
                          const replaces = s.current_value != null && s.current_value !== "";
                          const where = evidence[`${s.target_table}.${s.field_name}`];
                          return (
                            <li key={s.id} className="grid gap-3 py-3 sm:grid-cols-[12rem_1fr]">
                              <div>
                                <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium text-ink">
                                  <input
                                    type="checkbox"
                                    name="accept"
                                    value={s.id}
                                    defaultChecked={s.method !== "ai" && acceptByDefault(s.current_value, s.proposed_value)}
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 accent-ink"
                                  />
                                  <span>
                                    {def.label}
                                    <span className="mt-1 flex flex-wrap gap-1">
                                      {s.method === "ai" && <Badge tone="purple">AI suggestion</Badge>}
                                      {replaces && <Badge tone="amber">Replaces recorded value</Badge>}
                                      <Badge tone={Number(s.confidence) >= 0.8 ? "green" : Number(s.confidence) >= 0.5 ? "blue" : "gray"}>
                                        {Math.round(Number(s.confidence ?? 0) * 100)}% sure
                                      </Badge>
                                    </span>
                                  </span>
                                </label>
                              </div>
                              <div className="min-w-0 space-y-1.5">
                                <ValueInput id={s.id} def={def} value={displayValue(s.proposed_value)} />
                                <p className="text-xs text-muted">
                                  {replaces && (
                                    <>
                                      Catalog has: <span className="font-medium text-ink">{shown(def, s.current_value)}</span>.{" "}
                                    </>
                                  )}
                                  {where && <>Found in: {where}</>}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </Card>
                  );
                })}
                <Card>
                  <Field
                    label="Information status for the edition"
                    hint="How complete and trustworthy the edition is once these values are saved. Complete also records today as last verified."
                  >
                    <Select
                      name="information_status"
                      defaultValue={edition ? "" : "needs_verification"}
                      placeholder={edition ? "Leave as it is" : undefined}
                      options={options(INFORMATION_STATUS_LABELS)}
                    />
                  </Field>
                  {!edition && (
                    <Field label="Edition year" hint="Only needed when the page gave no year to accept above." className="mt-4 max-w-48">
                      <Input name="edition_year" type="number" min={1950} max={2100} step={1} inputMode="numeric" />
                    </Field>
                  )}
                  <p className="mt-3 text-sm text-muted">
                    Unticked values are rejected. Fields the page didn&apos;t state stay blank rather than guessed.
                  </p>
                </Card>
              </ActionForm>
            )
          )}
        </div>

        <aside className="space-y-4">
          <Card title="Submission">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-muted">Submitted</dt>
                <dd>{formatDate(submission.created_at)}</dd>
              </div>
              {submission.conference_name && (
                <div>
                  <dt className="text-xs text-muted">Name given</dt>
                  <dd>{submission.conference_name}</dd>
                </div>
              )}
              {submission.submitted_url && (
                <div>
                  <dt className="text-xs text-muted">Web address given</dt>
                  <dd className="break-all">{submission.submitted_url}</dd>
                </div>
              )}
              {submission.notes && (
                <div>
                  <dt className="text-xs text-muted">Notes</dt>
                  <dd>{submission.notes}</dd>
                </div>
              )}
            </dl>
          </Card>

          <Card title="Source" description="Where these values came from.">
            {source ? (
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-xs text-muted">Page</dt>
                  <dd>
                    <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-blue-700 hover:underline">
                      {source.title ?? source.url}
                      <Icon name="external" className="h-3.5 w-3.5 shrink-0" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </dd>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  <div>
                    <dt className="text-xs text-muted">Last checked</dt>
                    <dd>{source.last_checked_at ? formatDate(source.last_checked_at) : "Never"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Verification</dt>
                    <dd>
                      <VerificationBadge status={source.verification_status} />
                    </dd>
                  </div>
                </div>
                <div>
                  <dt className="text-xs text-muted">Method</dt>
                  <dd>
                    Structured rules
                    {meta.json_ld_types?.some((t) => /Event$/.test(t)) ? " (the page publishes event data)" : " (page title and text)"}
                    {meta.ai?.status === "used" && meta.ai.found > 0 && `, plus AI for ${meta.ai.found} field${meta.ai.found === 1 ? "" : "s"} the rules missed`}
                  </dd>
                </div>
                {meta.redirects && meta.redirects.length > 0 && (
                  <p className="text-xs text-muted">Redirected {meta.redirects.length} time{meta.redirects.length === 1 ? "" : "s"}.</p>
                )}
                {meta.truncated && <p className="text-xs text-muted">The page was very large; only the first part was read.</p>}
              </dl>
            ) : (
              <p className="text-sm text-muted">The page hasn&apos;t been checked yet.</p>
            )}
          </Card>

          {pending && (
            <Card title="Other actions">
              <div className="space-y-3">
                {(submission.submitted_url || submission.conference_name) && (
                  <ActionForm
                    action={pullSubmission.bind(null, submission.id)}
                    submitLabel={source ? "Check the page again" : "Pull details from the page"}
                    pendingLabel="Checking…"
                    variant="secondary"
                    resetOnSuccess={false}
                    className="space-y-2"
                  >
                    <p className="text-sm text-muted">Reads the official page again and replaces the values above.</p>
                  </ActionForm>
                )}
                <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                  {!conference && (
                    <ButtonLink href={`/catalog/new?submission=${submission.id}`} size="sm">
                      <Icon name="edit" className="h-3.5 w-3.5" />
                      Add by hand instead
                    </ButtonLink>
                  )}
                  <form action={rejectSubmission.bind(null, submission.id)}>
                    <ConfirmButton size="sm" confirm="Reject this submission? It leaves the review queue and nothing is saved.">
                      Reject
                    </ConfirmButton>
                  </form>
                </div>
              </div>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
