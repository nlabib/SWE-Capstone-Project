import { ActionForm } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Field, FormSection, Input, Select, Textarea } from "@/components/ui/form";
import { FORMAT_LABELS, INFORMATION_STATUS_LABELS, options } from "@/lib/domain";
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
          <Field label="Country">
            <Input name="country" defaultValue={d.country ?? ""} />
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
