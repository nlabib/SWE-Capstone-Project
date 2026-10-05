import { ActionForm } from "@/components/ui/action-form";
import { Checkboxes, Field, Input, Select, Textarea } from "@/components/ui/form";
import { listCenters, listThemes } from "@/lib/data";
import { options, RELEVANCE_LABELS, type RelevanceLevel } from "@/lib/domain";
import type { FormState } from "@/lib/forms";

export interface ConferenceDefaults {
  name?: string | null;
  acronym?: string | null;
  organizer?: string | null;
  official_website?: string | null;
  description?: string | null;
  audience?: string | null;
  orientation?: string | null;
  notes?: string | null;
  is_recurring?: boolean;
  is_active?: boolean;
  themeIds?: string[];
  centers?: { center_id: string; relevance: RelevanceLevel }[];
}

// Stable conference identity (SDS 4.3). Year-specific details go on editions.
export async function ConferenceForm({
  action,
  submitLabel,
  defaults = {},
  submissionId,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submitLabel: string;
  defaults?: ConferenceDefaults;
  submissionId?: string;
}) {
  const [themes, centers] = await Promise.all([listThemes(), listCenters()]);
  const relevance = new Map(defaults.centers?.map((c) => [c.center_id, c.relevance]));

  return (
    <ActionForm action={action} submitLabel={submitLabel} variant="gold" className="grid gap-4 sm:grid-cols-2" resetOnSuccess={false}>
      {submissionId && <input type="hidden" name="submission_id" value={submissionId} />}
      <Field label="Conference name *">
        <Input name="name" required defaultValue={defaults.name ?? ""} />
      </Field>
      <Field label="Acronym">
        <Input name="acronym" defaultValue={defaults.acronym ?? ""} />
      </Field>
      <Field label="Organizer">
        <Input name="organizer" defaultValue={defaults.organizer ?? ""} />
      </Field>
      <Field label="Official website" hint="Used to spot duplicates and to check for new editions.">
        <Input name="official_website" type="url" placeholder="https://" defaultValue={defaults.official_website ?? ""} />
      </Field>
      <Field label="Typical audience">
        <Input name="audience" defaultValue={defaults.audience ?? ""} />
      </Field>
      <Field label="Orientation" hint="For example academic, industry or mixed.">
        <Input name="orientation" defaultValue={defaults.orientation ?? ""} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="General description">
          <Textarea name="description" defaultValue={defaults.description ?? ""} />
        </Field>
      </div>

      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium">Themes</legend>
        <Checkboxes
          name="themes"
          options={themes.map((t) => ({ value: t.id, label: t.name }))}
          defaultValues={defaults.themeIds}
        />
      </fieldset>

      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium">Relevant centers</legend>
        <p className="text-xs text-muted">Relevance can differ by center.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {centers.map((c) => (
            <div key={c.id} className="rounded-lg border border-line p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="centers" value={c.id} defaultChecked={relevance.has(c.id)} />
                {c.code}
              </label>
              <select
                name={`relevance:${c.id}`}
                aria-label={`${c.code} relevance`}
                defaultValue={relevance.get(c.id) ?? "potential"}
                className="mt-2 block w-full rounded-md border border-line bg-white px-2 py-1 text-sm"
              >
                {options(RELEVANCE_LABELS).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label} relevance
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="sm:col-span-2">
        <Field label="Notes">
          <Textarea name="notes" rows={2} defaultValue={defaults.notes ?? ""} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_recurring" defaultChecked={defaults.is_recurring ?? true} />
        Recurring conference
      </label>
      <Field label="Status">
        <Select
          name="is_active"
          defaultValue={defaults.is_active === false ? "off" : "on"}
          options={[
            { value: "on", label: "Active" },
            { value: "off", label: "Inactive" },
          ]}
        />
      </Field>
    </ActionForm>
  );
}
