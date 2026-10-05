import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, InfoStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, Td } from "@/components/ui/table";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listConferences } from "@/lib/data";
import { centerList } from "@/lib/domain";

export default async function CatalogPage({ searchParams }: PageProps<"/catalog">) {
  const user = await requireUser();
  const params = await searchParams;
  const center = typeof params.center === "string" && params.center ? params.center : undefined;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const includeInactive = params.inactive === "1";

  const [conferences, centers] = await Promise.all([
    listConferences({ q, center, includeInactive }),
    listCenters(),
  ]);
  const filtered = Boolean(q || center || includeInactive);

  return (
    <>
      <PageHeader
        title="Conference Catalog"
        description="Each conference is a stable identity; every year is a separate edition, so history is never overwritten."
        actions={
          can(user.role, "catalog:edit") ? (
            <ButtonLink href="/catalog/new" variant="gold">
              + Add Conference
            </ButtonLink>
          ) : can(user.role, "conference:recommend") ? (
            <ButtonLink href="/discover" variant="gold">
              + Recommend
            </ButtonLink>
          ) : null
        }
      />

      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
          <label className="text-sm font-medium">
            Search
            <input
              name="q"
              defaultValue={q}
              placeholder="Name or acronym"
              className="mt-1 block w-56 rounded-lg border border-line px-3 py-2 text-sm"
            />
          </label>
          <label className="text-sm font-medium">
            Center
            <select name="center" defaultValue={center ?? ""} className="mt-1 block rounded-lg border border-line bg-white px-3 py-2 text-sm">
              <option value="">All centers</option>
              {centers.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="inactive" value="1" defaultChecked={includeInactive} />
            Include inactive
          </label>
          <button type="submit" className="rounded-lg border border-ink bg-ink px-3.5 py-2 text-sm text-white">
            Apply
          </button>
        </form>

        {conferences.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            {filtered ? "No conferences match these filters." : "The catalog is empty."}
            {!filtered && can(user.role, "catalog:edit") && (
              <>
                {" "}
                <Link href="/catalog/new" className="text-blue-700 hover:underline">
                  Add the first conference
                </Link>
                .
              </>
            )}
          </p>
        ) : (
          <Table head={["Conference", "Center(s)", "Themes", "Editions", "Latest edition", "Status"]}>
            {conferences.map((c) => (
              <tr key={c.id}>
                <Td>
                  <Link href={`/catalog/${c.id}`} className="font-medium text-blue-700 hover:underline">
                    {c.name}
                  </Link>
                  {c.acronym && <span className="block text-xs text-muted">{c.acronym}</span>}
                </Td>
                <Td>{centerList(c.centers)}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {c.themes.map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                </Td>
                <Td>{c.editionCount}</Td>
                <Td>
                  {c.latestEdition ? (
                    <span className="flex flex-col items-start gap-1">
                      <span>{c.latestEdition.year}</span>
                      <InfoStatusBadge status={c.latestEdition.information_status} />
                    </span>
                  ) : (
                    <span className="text-muted">No editions yet</span>
                  )}
                </Td>
                <Td>{c.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
