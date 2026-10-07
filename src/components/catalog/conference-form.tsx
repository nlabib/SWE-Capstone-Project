import { ActionForm } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox, Checkboxes, Field, FormSection, Input, Select, Textarea } from "@/components/ui/form";
import { listCenters, listThemes } from "@/lib/data";
import { options, QUALITY_TIER_LABELS, RELEVANCE_LABELS, type QualityTier, type RelevanceLevel } from "@/lib/domain";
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
  keywords?: string[];
  contact_name?: string | null;
  contact_email?: string | null;
  quality_tier?: QualityTier | null;
  ranking_source?: string | null;
  themeIds?: string[];
  centers?: { center_id: string; relevance: RelevanceLevel }[];
}

// Stable conference identity (SDS 4.3). Year-specific details go on editions.
export async function ConferenceForm({
  action,
  submitLabel,
  defaults = {},
  submissionId,
  cancelHref,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submitLabel: string;
  defaults?: ConferenceDefaults;
  submissionId?: string;
  cancelHref?: string;
}) {
  const [themes, centers] = await Promise.all([listThemes(), listCenters()]);
  const relevance = new Map(defaults.centers?.map((c) => [c.center_id, c.relevance]));

  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      variant="gold"
      className="grid gap-x-4 gap-y-5 sm:grid-cols-2"
      resetOnSuccess={false}
      extraActions={cancelHref && <ButtonLink href={cancelHref}>Cancel</ButtonLink>}
    >
      {submissionId && <input type="hidden" name="submission_id" value={submissionId} />}
      <FormSection title="Basics" description="The conference's stable identity. Year-specific details go on editions.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Conference name" required>
            <Input name="name" required defaultValue={defaults.name ?? ""} placeholder="e.g. ACM Technical Symposium on CS Education" />
          </Field>
          <Field label="Acronym">
            <Input name="acronym" defaultValue={defaults.acronym ?? ""} placeholder="e.g. SIGCSE TS" />
          </Field>
          <Field label="Organizer">
            <Input name="organizer" defaultValue={defaults.organizer ?? ""} />
          </Field>
          <Field label="Official website" hint="Used to spot duplicates and to check for new editions.">
            <Input name="official_website" type="url" placeholder="https://" defaultValue={defaults.official_website ?? ""} />
          </Field>
          <Field label="Typical audience">
            <Input name="audience" defaultValue={defaults.audience ?? ""} placeholder="e.g. CS faculty and students" />
          </Field>
          <Field label="Orientation" hint="For example academic, industry or mixed.">
            <Input name="orientation" defaultValue={defaults.orientation ?? ""} />
          </Field>
          <Field label="General description" className="sm:col-span-2">
            <Textarea name="description" defaultValue={defaults.description ?? ""} />
          </Field>
          <div className="sm:col-span-2">
            <Checkbox
              name="allow_duplicate"
              label="This is a different conference"
              hint="Only tick this if saving warned about a look-alike that is really a separate conference."
            />
          </div>
        </div>
      </FormSection>

      <FormSection title="Research keywords, ranking and contact" description="Keywords drive search and the abstract matcher.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Research keywords" hint="Comma separated, e.g. intrusion detection, malware, privacy." className="sm:col-span-2">
            <Input name="keywords" defaultValue={defaults.keywords?.join(", ") ?? ""} />
          </Field>
          <Field label="Ranking or quality tier">
            <Select name="quality_tier" defaultValue={defaults.quality_tier ?? ""} placeholder="Not classified" options={options(QUALITY_TIER_LABELS)} />
          </Field>
          <Field label="Ranking source" hint="Where the tier comes from, e.g. CORE 2023 or a KSU list.">
            <Input name="ranking_source" defaultValue={defaults.ranking_source ?? ""} />
          </Field>
          <Field label="Contact name">
            <Input name="contact_name" defaultValue={defaults.contact_name ?? ""} />
          </Field>
          <Field label="Contact email">
            <Input name="contact_email" type="email" defaultValue={defaults.contact_email ?? ""} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Themes" description="Pick every topic the conference covers.">
        <Checkboxes
          name="themes"
          options={themes.map((t) => ({ value: t.id, label: t.name }))}
          defaultValues={defaults.themeIds}
        />
      </FormSection>

      <FormSection title="Relevant centers" description="Tick each center it matters to. Relevance can differ by center.">
        <div className="grid gap-3 sm:grid-cols-3">
          {centers.map((c) => (
            <div key={c.id} className="rounded-lg border border-zinc-300 p-3 has-[input:checked]:border-ink has-[input:checked]:bg-zinc-50">
              <Checkbox name="centers" value={c.id} defaultChecked={relevance.has(c.id)} label={<span className="font-medium">{c.code}</span>} hint={c.name} />
              <Select
                name={`relevance:${c.id}`}
                aria-label={`${c.code} relevance`}
                defaultValue={relevance.get(c.id) ?? "potential"}
                className="mt-2"
                options={options(RELEVANCE_LABELS).map((o) => ({ value: o.value, label: `${o.label} relevance` }))}
              />
            </div>
          ))}
        </div>
      </FormSection>

      <FormSection title="Status and notes">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Status" hint="Inactive conferences are hidden from the catalog by default.">
            <Select
              name="is_active"
              defaultValue={defaults.is_active === false ? "off" : "on"}
              options={[
                { value: "on", label: "Active" },
                { value: "off", label: "Inactive" },
              ]}
            />
          </Field>
          <div className="sm:pt-7">
            <Checkbox name="is_recurring" defaultChecked={defaults.is_recurring ?? true} label="Recurring conference" hint="Held every year or on a regular cycle." />
          </div>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea name="notes" rows={2} defaultValue={defaults.notes ?? ""} />
          </Field>
        </div>
      </FormSection>
    </ActionForm>
  );
}
