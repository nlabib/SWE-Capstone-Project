import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Notice } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import {
  addAlertConfiguration,
  addCriterion,
  updateAlertConfiguration,
  updateCriterion,
} from "@/lib/actions/admin";
import { listAllAlertConfigurations, listAllCenters, listAllCriteria, listAllDeadlineTypes, listAllThemes } from "@/lib/admin/queries";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Criteria & alerts" };

type Option = { value: string; label: string };
type Criterion = Awaited<ReturnType<typeof listAllCriteria>>[number];
type Alert = Awaited<ReturnType<typeof listAllAlertConfigurations>>[number];

function CriterionFields({ c, centers }: { c?: Criterion; centers: Option[] }) {
  return (
    <>
      <Field label="Criterion">
        <Input name="name" defaultValue={c?.name ?? ""} required />
      </Field>
      <Field label="Center">
        <Select name="center_id" defaultValue={c?.center_id ?? ""} placeholder="All centers" options={centers} />
      </Field>
      <Field label="Weight">
        <Input name="weight" type="number" min={0} max={100} step="any" defaultValue={c?.weight ?? ""} />
      </Field>
      <Field label="Order">
        <Input name="sort_order" type="number" min={0} step={1} defaultValue={c?.sort_order ?? 100} />
      </Field>
      <div className="sm:col-span-3">
        <Field label="What it means">
          <Input name="description" defaultValue={c?.description ?? ""} />
        </Field>
      </div>
    </>
  );
}

function AlertFields({ a, centers, themes, types }: { a?: Alert; centers: Option[]; themes: Option[]; types: Option[] }) {
  const kind = a?.kind ?? "deadline";
  return (
    <>
      <Field label="Name">
        <Input name="name" defaultValue={a?.name ?? ""} required />
      </Field>
      {a ? (
        <input type="hidden" name="kind" value={kind} />
      ) : (
        <Field label="Alerts about">
          <Select
            name="kind"
            defaultValue="deadline"
            options={[
              { value: "deadline", label: "Upcoming deadlines" },
              { value: "new_conference", label: "Newly added conferences" },
              { value: "escalation", label: "Escalate unfinished deadlines" },
            ]}
          />
        </Field>
      )}
      <Field label="Center">
        <Select name="center_id" defaultValue={a?.center_id ?? ""} placeholder="All centers" options={centers} />
      </Field>
      {(!a || kind !== "new_conference") && (
        <>
          <Field
            label="Remind this many days before"
            hint={kind === "escalation" ? "Supervisors and coordinators hear when a deadline this close isn't marked done." : "For deadline alerts, e.g. 90, 60, 30, 14, 7."}
          >
            <Input name="reminder_days" defaultValue={a ? a.reminder_days.join(", ") : "90, 60, 30, 14, 7"} />
          </Field>
          <Field label="Deadline type">
            <Select name="deadline_type" defaultValue={a?.deadline_type ?? ""} placeholder="All types" options={types} />
          </Field>
        </>
      )}
      {(!a || kind === "new_conference") && (
        <Field label="Theme" hint={a ? undefined : "For new-conference alerts."}>
          <Select name="theme_id" defaultValue={a?.theme_id ?? ""} placeholder="All themes" options={themes} />
        </Field>
      )}
      <div className="pb-2.5 sm:self-end">
        <Checkbox name="is_enabled" defaultChecked={a?.is_enabled ?? true} label="On" />
      </div>
    </>
  );
}

export default async function SettingsPage() {
  await requireRole("admin");
  const [criteria, alerts, centers, themes, types] = await Promise.all([
    listAllCriteria(),
    listAllAlertConfigurations(),
    listAllCenters(),
    listAllThemes(),
    listAllDeadlineTypes(),
  ]);
  const centerOptions = centers.map((c) => ({ value: c.id, label: c.code }));
  const themeOptions = themes.filter((t) => t.is_active).map((t) => ({ value: t.id, label: t.name }));
  const typeOptions = types.filter((t) => t.is_active).map((t) => ({ value: t.code, label: t.label }));

  return (
    <>
      <PageHeader
        title="Selection criteria & alerts"
        breadcrumbs={[{ label: "Admin", href: "/admin" }]}
        description="The criteria centers rate editions against, and when deadline and new-conference alerts go out."
      />

      <div className="space-y-4">
        <Card id="criteria" title="Selection criteria" description="Shown when rating an edition on Evaluate & plan. Retire a criterion instead of deleting it so past ratings keep their meaning.">
          <div className="mb-4">
            <Notice>Weights stay blank until the sponsor approves them (SCRUM-67). No strategic-fit score is computed without them.</Notice>
          </div>
          <ul className="divide-y divide-line">
            {criteria.map((c) => (
              <li key={c.id} className="py-3 first:pt-0">
                <ActionForm
                  action={updateCriterion}
                  submitLabel="Save"
                  resetOnSuccess={false}
                  className="grid items-end gap-3 sm:grid-cols-[1fr_9rem_6rem_5rem]"
                >
                  <input type="hidden" name="id" value={c.id} />
                  <CriterionFields c={c} centers={centerOptions} />
                  <div className="pb-2.5">
                    <Checkbox name="is_active" defaultChecked={c.is_active} label="In use" />
                  </div>
                </ActionForm>
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-lg border border-dashed border-zinc-300 bg-zinc-50/60 p-4">
            <ActionForm action={addCriterion} submitLabel="Add criterion" className="grid items-end gap-3 sm:grid-cols-[1fr_9rem_6rem_5rem]">
              <CriterionFields centers={centerOptions} />
            </ActionForm>
          </div>
        </Card>

        <Card id="alerts" title="Alert windows" description="The daily alert job reads these. Each alert fires once per deadline and window. Escalations go to supervisors and center coordinators when a deadline isn't marked done.">
          <ul className="divide-y divide-line">
            {alerts.map((a) => (
              <li key={a.id} className="py-3 first:pt-0">
                <p className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">
                  {a.kind === "deadline" ? "Upcoming deadlines" : a.kind === "escalation" ? "Escalate unfinished deadlines" : "Newly added conferences"}
                </p>
                <ActionForm
                  action={updateAlertConfiguration}
                  submitLabel="Save"
                  resetOnSuccess={false}
                  className="grid items-end gap-3 sm:grid-cols-[1fr_8rem_1fr_10rem_auto]"
                >
                  <input type="hidden" name="id" value={a.id} />
                  <AlertFields a={a} centers={centerOptions} themes={themeOptions} types={typeOptions} />
                </ActionForm>
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-lg border border-dashed border-zinc-300 bg-zinc-50/60 p-4">
            <ActionForm action={addAlertConfiguration} submitLabel="Add alert" className="grid items-end gap-3 sm:grid-cols-3">
              <AlertFields centers={centerOptions} themes={themeOptions} types={typeOptions} />
            </ActionForm>
          </div>
        </Card>
      </div>
    </>
  );
}
