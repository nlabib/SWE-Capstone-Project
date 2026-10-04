import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, InfoStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, Td } from "@/components/ui/table";
import { listConferences } from "@/lib/data";
import type { CenterScope } from "@/lib/domain";

const CENTER_FILTERS = ["All", "CAC", "CDSA", "Both"] as const;

function matchesCenter(scope: CenterScope, filter: string) {
  if (filter === "All") return true;
  if (filter === "Both") return scope === "Both";
  return scope === filter || scope === "Both";
}

export default async function CatalogPage({ searchParams }: PageProps<"/catalog">) {
  const params = await searchParams;
  const center = typeof params.center === "string" ? params.center : "All";
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const showInactive = params.inactive === "1";

  const conferences = (await listConferences()).filter(
    (c) =>
      matchesCenter(c.centers, center) &&
      (showInactive || c.active) &&
      (!q || `${c.name} ${c.acronym ?? ""}`.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <>
      <PageHeader
        title="Conference Catalog"
        description="Each conference is a stable identity; every year is a separate edition, so history is never overwritten."
        actions={
          <ButtonLink href="/discover" variant="gold">
            + Add / Recommend
          </ButtonLink>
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
            <select name="center" defaultValue={center} className="mt-1 block rounded-lg border border-line bg-white px-3 py-2 text-sm">
              {CENTER_FILTERS.map((c) => (
                <option key={c} value={c}>
                  {c === "All" ? "All centers" : c}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="inactive" value="1" defaultChecked={showInactive} />
            Include inactive
          </label>
          <button type="submit" className="rounded-lg border border-ink bg-ink px-3.5 py-2 text-sm text-white">
            Apply
          </button>
        </form>

        <Table head={["Conference", "Center(s)", "Themes", "Editions", "Latest edition", "Status"]}>
          {conferences.map((c) => (
            <tr key={c.id}>
              <Td>
                <Link href={`/catalog/${c.id}`} className="font-medium text-blue-700 hover:underline">
                  {c.name}
                </Link>
                {c.acronym && <span className="block text-xs text-muted">{c.acronym}</span>}
              </Td>
              <Td>{c.centers}</Td>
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
                    <InfoStatusBadge status={c.latestEdition.informationStatus} />
                  </span>
                ) : (
                  <span className="text-muted">No editions yet</span>
                )}
              </Td>
              <Td>{c.active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</Td>
            </tr>
          ))}
        </Table>
        {conferences.length === 0 && <p className="py-6 text-center text-sm text-muted">No conferences match these filters.</p>}
      </Card>
    </>
  );
}
