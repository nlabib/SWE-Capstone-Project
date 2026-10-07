import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { describeChange, TABLE_LABELS } from "@/lib/admin/audit";
import { AUDIT_PAGE_SIZE, listAuditLog } from "@/lib/admin/queries";
import { requireRole } from "@/lib/auth/session";
import { personName } from "@/lib/data";

export const metadata: Metadata = { title: "Change history" };

const ACTION_TONE = { INSERT: "green", UPDATE: "blue", DELETE: "red" } as const;
const ACTION_LABEL = { INSERT: "Added", UPDATE: "Changed", DELETE: "Removed" } as const;

function when(iso: string) {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" });
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireRole("admin");
  const sp = await searchParams;
  const table = typeof sp.table === "string" && sp.table in TABLE_LABELS ? sp.table : undefined;
  const record = typeof sp.record === "string" && /^[\w-]{1,64}$/.test(sp.record) ? sp.record : undefined;
  const page = Math.max(0, Number(sp.page) || 0);
  const rows = await listAuditLog({ table, record, page });
  const hasMore = rows.length > AUDIT_PAGE_SIZE;
  const shown = rows.slice(0, AUDIT_PAGE_SIZE);
  const query = (p: number) =>
    `/admin/audit?${new URLSearchParams({ ...(table && { table }), ...(record && { record }), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Change history"
        breadcrumbs={[{ label: "Admin", href: "/admin" }]}
        description="Who added, changed or removed key records, and when. Written by the database, so it can't be edited."
      />
      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-3" action="/admin/audit">
          <Field label="Record type" className="min-w-56">
            <Select
              name="table"
              defaultValue={table ?? ""}
              placeholder="Everything"
              options={Object.entries(TABLE_LABELS).map(([value, label]) => ({ value, label }))}
            />
          </Field>
          {record && <input type="hidden" name="record" value={record} />}
          <Button type="submit">Filter</Button>
          {(table || record) && <ButtonLink href="/admin/audit">Clear</ButtonLink>}
        </form>
        {record && <p className="mb-3 text-sm text-muted">Showing one record&apos;s history.</p>}
        {shown.length === 0 ? (
          <EmptyState icon="history" title="No changes recorded" />
        ) : (
          <ul className="-my-1 divide-y divide-line">
            {shown.map((r) => {
              const details = describeChange(r.action as "INSERT" | "UPDATE" | "DELETE", r.changed_fields);
              return (
                <li key={r.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={ACTION_TONE[r.action as keyof typeof ACTION_TONE] ?? "gray"}>
                      {ACTION_LABEL[r.action as keyof typeof ACTION_LABEL] ?? r.action}
                    </Badge>
                    <span className="font-medium text-ink">{TABLE_LABELS[r.table_name] ?? r.table_name}</span>
                    {details.title && <span className="text-ink">{details.title}</span>}
                    <span className="text-muted">
                      by {r.profiles ? personName(r.profiles) : "the system"} · {when(r.created_at)}
                    </span>
                    {r.record_id && !record && (
                      <Link href={`/admin/audit?record=${r.record_id}`} className="text-xs text-blue-700 hover:underline">
                        History of this record
                      </Link>
                    )}
                  </div>
                  {details.fields.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-xs text-muted">
                      {details.fields.map((f) => (
                        <li key={f.field} className="break-words">
                          <span className="font-medium text-ink">{f.field}</span>
                          {r.action === "UPDATE" ? (
                            <>
                              : {f.before} <span aria-label="changed to">→</span> {f.after}
                            </>
                          ) : (
                            <>: {f.after}</>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {(page > 0 || hasMore) && (
          <div className="mt-4 flex gap-2 border-t border-line pt-4">
            {page > 0 && <ButtonLink href={query(page - 1)}>Newer</ButtonLink>}
            {hasMore && <ButtonLink href={query(page + 1)}>Older</ButtonLink>}
          </div>
        )}
      </Card>
    </>
  );
}
