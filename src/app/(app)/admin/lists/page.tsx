import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { addListItem, updateListItem } from "@/lib/actions/admin";
import { LOOKUP_LISTS, type LookupListName } from "@/lib/admin/lists";
import { listAllDeadlineTypes, listAllPlanningStatuses, listAllThemes } from "@/lib/admin/queries";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Lists · CCSE CIPP" };

type Item = { key: string; label: string; description?: string | null; sort_order: number; is_active: boolean };

function ListEditor({ list, items, withDescription = false }: { list: LookupListName; items: Item[]; withDescription?: boolean }) {
  return (
    <Card id={list} title={LOOKUP_LISTS[list].title}>
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.key} className="py-3 first:pt-0">
            <ActionForm
              action={updateListItem}
              submitLabel="Save"
              resetOnSuccess={false}
              className="grid items-end gap-3 sm:grid-cols-[1fr_6rem_auto]"
            >
              <input type="hidden" name="list" value={list} />
              <input type="hidden" name="key" value={item.key} />
              <Field label="Name">
                <Input name="label" defaultValue={item.label} required />
              </Field>
              <Field label="Order">
                <Input name="sort_order" type="number" min={0} step={1} defaultValue={item.sort_order} />
              </Field>
              <label className="flex items-center gap-2 pb-2 text-sm font-medium">
                <input type="checkbox" name="is_active" defaultChecked={item.is_active} />
                In use
              </label>
              {withDescription && (
                <div className="sm:col-span-full">
                  <Field label="Description">
                    <Input name="description" defaultValue={item.description ?? ""} />
                  </Field>
                </div>
              )}
            </ActionForm>
          </li>
        ))}
      </ul>
      <div className="mt-4 border-t border-line pt-4">
        <ActionForm action={addListItem} submitLabel="Add" className="grid items-end gap-3 sm:grid-cols-[1fr_6rem]">
          <input type="hidden" name="list" value={list} />
          <Field label="New item">
            <Input name="label" required />
          </Field>
          <Field label="Order">
            <Input name="sort_order" type="number" min={0} step={1} defaultValue={100} />
          </Field>
          {withDescription && (
            <div className="sm:col-span-full">
              <Field label="Description">
                <Input name="description" />
              </Field>
            </div>
          )}
        </ActionForm>
      </div>
    </Card>
  );
}

export default async function ListsPage() {
  await requireRole("admin");
  const [themes, planning, deadlineTypes] = await Promise.all([
    listAllThemes(),
    listAllPlanningStatuses(),
    listAllDeadlineTypes(),
  ]);

  return (
    <>
      <PageHeader
        title="Lists"
        description="Edit the choices people pick from. Untick “In use” to retire an item: records that already use it keep it, but it stops being offered."
        actions={<ButtonLink href="/admin">Back to Admin</ButtonLink>}
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <ListEditor
          list="themes"
          withDescription
          items={themes.map((t) => ({ key: t.id, label: t.name, description: t.description, sort_order: t.sort_order, is_active: t.is_active }))}
        />
        <ListEditor
          list="planning_statuses"
          items={planning.map((p) => ({ key: p.code, label: p.label, sort_order: p.sort_order, is_active: p.is_active }))}
        />
        <ListEditor
          list="deadline_types"
          items={deadlineTypes.map((d) => ({ key: d.code, label: d.label, sort_order: d.sort_order, is_active: d.is_active }))}
        />
      </div>
    </>
  );
}
