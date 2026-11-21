import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, ParticipationBadge, PaperStatusBadge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/confirm-button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { deleteFee, saveFee, saveQualityCheck } from "@/lib/actions/quality";
import {
  CHECK_RESULT_LABELS,
  CONFERENCE_STATUS_LABELS,
  ELIGIBILITY_LABELS,
  EVENT_ROLE_LABELS,
  FEE_CATEGORY_LABELS,
  formatDate,
  INDEXING_LABELS,
  MEMBER_TYPE_LABELS,
  options,
  PUBLICATION_TYPE_LABELS,
  QUALITY_CHECKS,
  type CheckResult,
  type ConferenceStatus,
  type EventRole,
  type FeeCategory,
  type MemberType,
  type PaperStatus,
  type ParticipationStatus,
} from "@/lib/domain";
import type { JointSuggestion } from "@/lib/joint";
import type { QualityWarning } from "@/lib/quality";

// Conference page sections added for the sponsor's business justification
// (SDS v3 4.3, 4.13, 4.14, 4.15).

export function WarningList({ warnings }: { warnings: QualityWarning[] }) {
  if (warnings.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-emerald-700">
        <Icon name="checkCircle" /> No quality warnings.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {warnings.map((w) => (
        <li
          key={w.code}
          className={`flex gap-2 rounded-lg border px-3 py-2 text-sm ${w.blocking ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}
        >
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <span className="font-medium">{w.title}.</span> {w.detail}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function QualityChecklist({
  conferenceId,
  status,
  check,
  canVerify,
}: {
  conferenceId: string;
  status: ConferenceStatus;
  check: (Partial<Record<(typeof QUALITY_CHECKS)[number][0], CheckResult>> & { notes?: string | null; reviewed_at?: string; reviewer?: string | null }) | null;
  canVerify: boolean;
}) {
  if (!canVerify) {
    return (
      <div className="text-sm">
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {QUALITY_CHECKS.map(([key, label]) => {
            const r = check?.[key] ?? "unknown";
            return (
              <li key={key} className="flex items-center justify-between gap-2">
                <span>{label}</span>
                <Badge tone={r === "pass" ? "green" : r === "fail" ? "red" : "gray"}>{CHECK_RESULT_LABELS[r]}</Badge>
              </li>
            );
          })}
        </ul>
        {check?.reviewed_at && (
          <p className="mt-2 text-xs text-muted">
            Checked {formatDate(check.reviewed_at)}
            {check.reviewer && ` by ${check.reviewer}`}
          </p>
        )}
      </div>
    );
  }
  return (
    <ActionForm action={saveQualityCheck.bind(null, conferenceId)} submitLabel="Save verification" resetOnSuccess={false} className="space-y-3">
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {QUALITY_CHECKS.map(([key, label]) => (
          <label key={key} className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink">{label}</span>
            <Select name={key} controlSize="sm" defaultValue={check?.[key] ?? "unknown"} options={options(CHECK_RESULT_LABELS)} />
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <Field label="Conference status">
          <Select name="status" defaultValue={status} options={options(CONFERENCE_STATUS_LABELS)} />
        </Field>
        <Field label="Notes">
          <Input name="notes" defaultValue={check?.notes ?? ""} />
        </Field>
      </div>
      {check?.reviewed_at && (
        <p className="text-xs text-muted">
          Last checked {formatDate(check.reviewed_at)}
          {check.reviewer && ` by ${check.reviewer}`}
        </p>
      )}
    </ActionForm>
  );
}

type Fee = { id: string; category: FeeCategory; is_early_bird: boolean; amount: number; currency: string; notes: string | null };

export function EditionPublication({
  e,
}: {
  e: {
    publication_venue: string | null;
    publication_type: keyof typeof PUBLICATION_TYPE_LABELS | null;
    page_limit: number | null;
    page_requirements: string | null;
    publication_charge: number | null;
    indexing: string[];
    indexing_verified: boolean;
    eligibility: string[];
    support_available: boolean | null;
  };
}) {
  const rows: [string, string | null][] = [
    ["Publication", [e.publication_venue, e.publication_type && PUBLICATION_TYPE_LABELS[e.publication_type]].filter(Boolean).join(" · ") || null],
    [
      "Indexing",
      e.indexing.length
        ? `${e.indexing.map((i) => INDEXING_LABELS[i as keyof typeof INDEXING_LABELS] ?? i).join(", ")}${e.indexing_verified ? " (verified)" : " (not verified)"}`
        : null,
    ],
    ["Pages", [e.page_limit && `${e.page_limit} pages`, e.page_requirements].filter(Boolean).join(" · ") || null],
    ["Publication charges", e.publication_charge != null ? `$${e.publication_charge.toLocaleString("en-US")}` : null],
    ["Eligible", e.eligibility.length ? e.eligibility.map((x) => ELIGIBILITY_LABELS[x as keyof typeof ELIGIBILITY_LABELS] ?? x).join(", ") : null],
    ["Funding / support", e.support_available == null ? null : e.support_available ? "Available" : "Not available"],
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-0.5 text-sm break-words">{value ?? <span className="text-muted">Not recorded</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FeeTable({ editionId, fees, canEdit }: { editionId: string; fees: Fee[]; canEdit: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted">Registration fees by participant category</p>
      {fees.length === 0 ? (
        <p className="mt-1 text-sm text-muted">None recorded.</p>
      ) : (
        <ul className="mt-1 flex flex-wrap gap-2 text-sm">
          {fees.map((f) => (
            <li key={f.id} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1">
              <span>
                {FEE_CATEGORY_LABELS[f.category]}
                {f.is_early_bird && " (early bird)"}:{" "}
                <span className="font-semibold tabular-nums">
                  {f.amount.toLocaleString("en-US")} {f.currency}
                </span>
              </span>
              {canEdit && (
                <form action={deleteFee.bind(null, f.id)}>
                  <button type="submit" className="text-zinc-400 hover:text-red-700" aria-label={`Remove ${FEE_CATEGORY_LABELS[f.category]} fee`}>
                    <Icon name="close" className="h-3.5 w-3.5" />
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-medium text-blue-700 hover:underline">Add or update a fee</summary>
          <ActionForm action={saveFee.bind(null, editionId)} submitLabel="Save fee" className="mt-2 grid items-end gap-3 sm:grid-cols-4">
            <Field label="Category">
              <Select name="category" required options={options(FEE_CATEGORY_LABELS)} />
            </Field>
            <Field label="Amount">
              <Input name="amount" type="number" min={0} step="0.01" required />
            </Field>
            <Field label="Currency">
              <Input name="currency" defaultValue="USD" maxLength={3} />
            </Field>
            <div className="pb-2">
              <Checkbox name="is_early_bird" label="Early-bird rate" />
            </div>
          </ActionForm>
        </details>
      )}
    </div>
  );
}

export type EditionPerson = {
  id: string;
  name: string;
  center: string;
  status: ParticipationStatus;
  memberType: MemberType;
  eventRole: EventRole;
};

const SUGGESTION_TEXT: Record<JointSuggestion, string> = {
  shared_travel: "Both centers are going: coordinate shared travel and accommodation.",
  joint_paper: "Consider a joint paper or session between the centers.",
  group_registration: "Three or more people are going: ask about group registration.",
};

export function WhoIsGoing({
  editionId,
  people,
  suggestions,
  papers,
  canRequest,
}: {
  editionId: string;
  people: EditionPerson[];
  suggestions: JointSuggestion[];
  papers: { id: string; title: string; status: PaperStatus; centers: string[] }[];
  canRequest: boolean;
}) {
  const centers = [...new Set(people.map((p) => p.center))].sort();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted">
          Who&apos;s going
          {canRequest && (
            <Link href={`/participation?edition=${editionId}#request`} className="font-medium text-blue-700 hover:underline">
              Request to attend
            </Link>
          )}
        </p>
        {people.length === 0 ? (
          <p className="mt-1 text-sm text-muted">Nobody has asked to attend yet.</p>
        ) : (
          <div className="mt-1 space-y-2">
            {centers.map((c) => (
              <div key={c}>
                <p className="text-xs font-semibold text-ink">{c}</p>
                <ul className="space-y-1 text-sm">
                  {people
                    .filter((p) => p.center === c)
                    .map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-2">
                        {p.name}
                        <span className="text-xs text-muted">
                          {MEMBER_TYPE_LABELS[p.memberType]}, {EVENT_ROLE_LABELS[p.eventRole].toLowerCase()}
                        </span>
                        <ParticipationBadge status={p.status} />
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {suggestions.length > 0 && (
          <ul className="mt-2 space-y-1">
            {suggestions.map((s) => (
              <li key={s} className="flex gap-2 rounded-lg bg-blue-50 px-3 py-1.5 text-sm text-blue-900">
                <Icon name="sparkles" className="mt-0.5 h-4 w-4 shrink-0" />
                {SUGGESTION_TEXT[s]}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted">
          Papers
          {canRequest && (
            <Link href={`/papers?edition=${editionId}#add`} className="font-medium text-blue-700 hover:underline">
              Add a paper
            </Link>
          )}
        </p>
        {papers.length === 0 ? (
          <p className="mt-1 text-sm text-muted">No papers tracked for this edition.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-sm">
            {papers.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2">
                {p.title}
                <span className="text-xs text-muted">{p.centers.join(" + ")}</span>
                <PaperStatusBadge status={p.status} />
                {p.centers.length >= 2 && <Badge tone="purple">Joint</Badge>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Small inline status updater used on list pages. */
export function StatusForm({
  action,
  name = "status",
  value,
  choices,
  label = "Status",
}: {
  action: (form: FormData) => Promise<void>;
  name?: string;
  value: string;
  choices: { value: string; label: string }[];
  label?: string;
}) {
  return (
    <form action={action} className="flex items-center gap-2">
      <Select name={name} defaultValue={value} aria-label={label} controlSize="sm" className="w-36" options={choices} />
      <SubmitButton size="sm">Update</SubmitButton>
    </form>
  );
}

