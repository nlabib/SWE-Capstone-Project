import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, InfoStatusBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listConferences } from "@/lib/data";

export const metadata: Metadata = { title: "Catalog" };

function catalogHref(params: { q?: string; center?: string; inactive?: boolean }) {
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.center) sp.set("center", params.center);
  if (params.inactive) sp.set("inactive", "1");
  const s = sp.toString();
  return s ? `/catalog?${s}` : "/catalog";
}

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
  const canEdit = can(user.role, "catalog:edit");
  const pill = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? "bg-ink text-white shadow-xs" : "text-zinc-600 hover:bg-zinc-100 hover:text-ink"
    }`;

  return (
    <>
      <PageHeader
        title="Conference catalog"
        description="Each conference keeps one profile; every year is a separate edition, so history is never overwritten."
        actions={
          canEdit ? (
            <ButtonLink href="/catalog/new" variant="gold">
              <Icon name="plus" />
              Add conference
            </ButtonLink>
          ) : can(user.role, "conference:recommend") ? (
            <ButtonLink href="/discover" variant="gold">
              <Icon name="plus" />
              Recommend a conference
            </ButtonLink>
          ) : null
        }
      />

      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form role="search" className="flex w-full max-w-md gap-2" action="/catalog">
            {center && <input type="hidden" name="center" value={center} />}
            {includeInactive && <input type="hidden" name="inactive" value="1" />}
            <label className="relative flex-1">
              <span className="sr-only">Search by name or acronym</span>
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
              <Input name="q" defaultValue={q} placeholder="Search by name or acronym" className="pl-9" />
            </label>
            <Button type="submit">
              Search
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-3">
            <nav aria-label="Filter by center" className="flex rounded-lg border border-line bg-zinc-50 p-0.5">
              <Link href={catalogHref({ q, inactive: includeInactive })} className={pill(!center)} aria-current={!center ? "true" : undefined}>
                All
              </Link>
              {centers.map((c) => (
                <Link
                  key={c.id}
                  href={catalogHref({ q, center: c.code, inactive: includeInactive })}
                  className={pill(center === c.code)}
                  aria-current={center === c.code ? "true" : undefined}
                  title={c.name}
                >
                  {c.code}
                </Link>
              ))}
            </nav>
            <Link
              href={catalogHref({ q, center, inactive: !includeInactive })}
              className="flex items-center gap-2 text-sm text-zinc-600 hover:text-ink"
              role="switch"
              aria-checked={includeInactive}
            >
              <span className={`relative h-5 w-9 rounded-full transition-colors ${includeInactive ? "bg-ink" : "bg-zinc-300"}`}>
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${includeInactive ? "left-4.5" : "left-0.5"}`} />
              </span>
              Show inactive
            </Link>
          </div>
        </div>

        <div className="mb-2 flex items-center justify-between gap-2 text-sm text-muted">
          <span>
            {conferences.length} conference{conferences.length === 1 ? "" : "s"}
            {filtered && " match"}
          </span>
          {filtered && (
            <Link href="/catalog" className="flex items-center gap-1 font-medium text-blue-700 hover:underline">
              <Icon name="close" className="h-3.5 w-3.5" />
              Clear filters
            </Link>
          )}
        </div>

        {conferences.length === 0 ? (
          filtered ? (
            <EmptyState icon="search" title="No conferences match these filters" action={<ButtonLink href="/catalog">Clear filters</ButtonLink>}>
              Try a shorter search, or another center.
            </EmptyState>
          ) : (
            <EmptyState
              icon="catalog"
              title="The catalog is empty"
              action={
                canEdit && (
                  <ButtonLink href="/catalog/new" variant="gold">
                    <Icon name="plus" />
                    Add the first conference
                  </ButtonLink>
                )
              }
            >
              Conferences you add, or approve from the review queue, will be listed here.
            </EmptyState>
          )
        ) : (
          <Table head={["Conference", "Centers", "Themes", "Latest edition", "Editions", "Status"]} minWidth={760}>
            {conferences.map((c) => (
              <tr key={c.id}>
                <Td>
                  <Link href={`/catalog/${c.id}`} className="font-medium text-blue-700 hover:underline">
                    {c.name}
                  </Link>
                  {c.acronym && <span className="block text-xs text-muted">{c.acronym}</span>}
                </Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {c.centers.length === 0 ? (
                      <span className="text-muted">—</span>
                    ) : (
                      c.centers.map((code) => (
                        <Badge key={code} tone="blue">
                          {code}
                        </Badge>
                      ))
                    )}
                  </div>
                </Td>
                <Td>
                  <div className="flex max-w-xs flex-wrap gap-1">
                    {c.themes.slice(0, 3).map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                    {c.themes.length > 3 && (
                      <span className="text-xs text-muted" title={c.themes.slice(3).join(", ")}>
                        +{c.themes.length - 3} more
                      </span>
                    )}
                  </div>
                </Td>
                <Td>
                  {c.latestEdition ? (
                    <span className="flex flex-col items-start gap-1">
                      <span className="font-medium">{c.latestEdition.year}</span>
                      <InfoStatusBadge status={c.latestEdition.information_status} />
                    </span>
                  ) : (
                    <span className="text-muted">None yet</span>
                  )}
                </Td>
                <Td>{c.editionCount}</Td>
                <Td>{c.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
