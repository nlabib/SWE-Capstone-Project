import { ActionForm } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, Checkboxes, Field, FormSection, Input, Select, Textarea } from "@/components/ui/form";
import { ELIGIBILITY_LABELS, FORMAT_LABELS, INDEXING_LABELS, INFORMATION_STATUS_LABELS, options, PUBLICATION_TYPE_LABELS } from "@/lib/domain";
import type { FormState } from "@/lib/forms";
import type { Tables } from "@/lib/supabase/database.types";

// Year-specific details (SDS 4.3). Unknown values stay blank; Information
// Status says why, so a blank field is never ambiguous.
export function EditionForm({
  action,
  submitLabel,
  defaults,
  cancelHref,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submitLabel: string;
  defaults?: Partial<Tables<"conference_editions">>;
  cancelHref?: string;
}) {
  const d = defaults ?? {};
  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      className="grid gap-y-5"
      resetOnSuccess={!defaults}
      extraActions={cancelHref && <ButtonLink href={cancelHref}>Cancel</ButtonLink>}
    >
      <FormSection title="Year and status">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Year" required>
            <Input name="year" type="number" min={1950} max={2100} required defaultValue={d.year ?? new Date().getFullYear() + 1} />
          </Field>
          <Field label="Information status" required hint="How complete and trustworthy these details are.">
            <Select name="information_status" defaultValue={d.information_status ?? "not_researched"} options={options(INFORMATION_STATUS_LABELS)} />
          </Field>
          <Field label="Format">
            <Select name="format" defaultValue={d.format ?? ""} placeholder="Unknown" options={options(FORMAT_LABELS)} />
          </Field>
          <Field label="Edition name" hint="Optional, e.g. ICSE 2027 or 49th ICSE." className="sm:col-span-3">
            <Input name="edition_label" defaultValue={d.edition_label ?? ""} />
          </Field>
        </div>
      </FormSection>
      <FormSection title="When and where">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Start date">
            <Input name="start_date" type="date" defaultValue={d.start_date ?? ""} />
          </Field>
          <Field label="End date">
            <Input name="end_date" type="date" defaultValue={d.end_date ?? ""} />
          </Field>
          <Field label="Edition website">
            <Input name="edition_url" type="url" placeholder="https://" defaultValue={d.edition_url ?? ""} />
          </Field>
          <Field label="Venue">
            <Input name="venue" defaultValue={d.venue ?? ""} />
          </Field>
          <Field label="City">
            <Input name="city" defaultValue={d.city ?? ""} />
          </Field>
          <Field label="State or region">
            <Input name="region" defaultValue={d.region ?? ""} />
          </Field>
          <Field label="Country">
            <Input name="country" defaultValue={d.country ?? ""} />
          </Field>
        </div>
      </FormSection>
      <FormSection title="Publication and indexing" description="As the conference claims them. Tick verified only once someone has checked the indexes.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Publication venue" hint="e.g. IEEE Xplore proceedings, Springer LNCS.">
            <Input name="publication_venue" defaultValue={d.publication_venue ?? ""} />
          </Field>
          <Field label="Publication type">
            <Select name="publication_type" defaultValue={d.publication_type ?? ""} placeholder="Unknown" options={options(PUBLICATION_TYPE_LABELS)} />
          </Field>
          <Field label="Publication charges (USD)" hint="Article or extra-page charges.">
            <Input name="publication_charge" type="number" min={0} step="0.01" defaultValue={d.publication_charge ?? ""} />
          </Field>
          <Field label="Page limit">
            <Input name="page_limit" type="number" min={1} step={1} defaultValue={d.page_limit ?? ""} />
          </Field>
          <Field label="Page and format requirements" className="sm:col-span-2">
            <Input name="page_requirements" defaultValue={d.page_requirements ?? ""} placeholder="e.g. IEEE two-column, 8 pages + 2 references" />
          </Field>
          <div className="sm:col-span-3">
            <p className="text-sm font-medium text-zinc-800">Claimed indexing</p>
            <Checkboxes name="indexing" options={options(INDEXING_LABELS)} defaultValues={d.indexing ?? []} />
            <div className="mt-3">
              <Checkbox name="indexing_verified" defaultChecked={d.indexing_verified ?? false} label="Indexing verified" hint="Checked against the index itself, not just the conference website." />
            </div>
          </div>
        </div>
      </FormSection>
      <FormSection title="Who can go">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <p className="text-sm font-medium text-zinc-800">Eligible to submit or attend</p>
            <Checkboxes name="eligibility" options={options(ELIGIBILITY_LABELS)} defaultValues={d.eligibility ?? []} />
          </div>
          <Field label="Funding or institutional support">
            <Select
              name="support_available"
              defaultValue={d.support_available == null ? "" : d.support_available ? "yes" : "no"}
              placeholder="Unknown"
              options={[
                { value: "yes", label: "Available" },
                { value: "no", label: "Not available" },
              ]}
            />
          </Field>
        </div>
      </FormSection>
      <FormSection title="Source and notes">
        <div className="grid gap-4">
          <Field label="Source URL" hint="Where this information came from. Saved with today's date as the date it was checked.">
            <Input name="source_url" type="url" placeholder="https://" />
          </Field>
          <Field label="Notes">
            <Textarea name="notes" rows={2} defaultValue={d.notes ?? ""} />
          </Field>
        </div>
      </FormSection>
    </ActionForm>
  );
}
