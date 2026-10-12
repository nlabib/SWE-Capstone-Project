import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, ConferenceStatusBadge, InfoStatusBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Table, Td } from "@/components/ui/table";
import { can } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { listCenters, listSearchableConferences, listThemes } from "@/lib/data";
import {
  CONFERENCE_STATUS_LABELS,
  ELIGIBILITY_LABELS,
  formatMoney,
  INDEXING_LABELS,
  options,
  PUBLICATION_TYPE_LABELS,
  QUALITY_TIER_LABELS,
} from "@/lib/domain";
import { hasEditionFilters, matchConference, parseSearch } from "@/lib/search";

export const metadata: Metadata = { title: "Catalog" };

export default async function CatalogPage({ searchParams }: PageProps<"/catalog">) {
  const user = await requireUser();
  const params = await searchParams;
  const search = parseSearch(params);
  const includeInactive = params.inactive === "1";

  const [conferences, centers, themes] = await Promise.all([
    listSearchableConferences(includeInactive),
    listCenters(),
    listThemes(),
  ]);
  const results = conferences
    .map((c) => ({ c, ...matchConference(c, search) }))
    .filter((r) => r.match);

  const advanced = hasEditionFilters(search) || !!(search.theme || search.minTier || search.status || search.includeBlacklisted);
  const filtered = advanced || !!(search.q || search.center || includeInactive);
  const canEdit = can(user.role, "catalog:edit");

  return (
    <>
      <PageHeader
        title="Conference catalog"
        description="Each conference keeps one profile; every year is a separate edition, so history is never overwritten."
        actions={
          <>
            <ButtonLink href="/catalog/match">
              <Icon name="sparkles" />
              Match my abstract
            </ButtonLink>
            {canEdit ? (
              <ButtonLink href="/catalog/new" variant="gold">
                <Icon name="plus" />
                Add conference
              </ButtonLink>
            ) : can(user.role, "conference:recommend") ? (
              <ButtonLink href="/discover" variant="gold">
                <Icon name="plus" />
                Recommend a conference
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <Card>
        <form role="search" action="/catalog" className="mb-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">Search by name, acronym or keyword</span>
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
              <Input name="q" defaultValue={search.q ?? ""} placeholder="Search by name, acronym or keyword" className="pl-9" />
            </label>
            <Select
              name="center"
              aria-label="Center"
              defaultValue={search.center ?? ""}
              placeholder="All centers"
              options={centers.map((c) => ({ value: c.code, label: c.code }))}
              className="sm:w-40"
            />
            <Button type="submit" variant="primary">
              Search
            </Button>
          </div>

          <details open={advanced} className="group rounded-lg border border-line bg-zinc-50/60">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium text-ink select-none [&::-webkit-details-marker]:hidden">
              <Icon name="chevronRight" className="h-4 w-4 transition-transform group-open:rotate-90" />
              More filters
              <span className="font-normal text-muted">dates, deadlines, location, fees, indexing, ranking, eligibility</span>
            </summary>
            <div className="grid gap-4 border-t border-line p-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Research domain">
                <Select name="theme" defaultValue={search.theme ?? ""} placeholder="Any" options={themes.map((t) => ({ value: t.id, label: t.name }))} />
              </Field>
              <Field label="Submission deadline from">
                <Input name="deadlineFrom" type="date" defaultValue={search.deadlineFrom ?? ""} />
              </Field>
              <Field label="Submission deadline to">
                <Input name="deadlineTo" type="date" defaultValue={search.deadlineTo ?? ""} />
              </Field>
              <Field label="Country or city">
                <Input name="location" defaultValue={search.location ?? ""} placeholder="e.g. Canada" />
              </Field>
              <Field label="Conference from">
                <Input name="dateFrom" type="date" defaultValue={search.dateFrom ?? ""} />
              </Field>
              <Field label="Conference to">
                <Input name="dateTo" type="date" defaultValue={search.dateTo ?? ""} />
              </Field>
              <Field label="Max registration fee (USD)">
                <Input name="maxFee" type="number" min={0} step={1} defaultValue={search.maxFee ?? ""} />
              </Field>
              <Field label="Indexing">
                <Select name="indexing" defaultValue={search.indexing ?? ""} placeholder="Any" options={options(INDEXING_LABELS)} />
              </Field>
              <Field label="Quality tier (at least)">
                <Select name="tier" defaultValue={search.minTier ?? ""} placeholder="Any" options={options(QUALITY_TIER_LABELS)} />
              </Field>
              <Field label="Eligible">
                <Select name="eligibility" defaultValue={search.eligibility ?? ""} placeholder="Anyone" options={options(ELIGIBILITY_LABELS)} />
              </Field>
              <Field label="Publication type">
                <Select name="pubType" defaultValue={search.publicationType ?? ""} placeholder="Any" options={options(PUBLICATION_TYPE_LABELS)} />
              </Field>
              <Field label="Conference status">
                <Select name="status" defaultValue={search.status ?? ""} placeholder="Any except blacklisted" options={options(CONFERENCE_STATUS_LABELS)} />
              </Field>
              <div className="flex flex-col gap-2 sm:col-span-2 lg:col-span-4 lg:flex-row lg:gap-6">
                <Checkbox name="online" value="1" defaultChecked={search.onlineOnly} label="Online or hybrid only" />
                <Checkbox name="funded" value="1" defaultChecked={search.fundedOnly} label="Funding or support available" />
                <Checkbox name="blacklisted" value="1" defaultChecked={search.includeBlacklisted} label="Include blacklisted" />
                <Checkbox name="inactive" value="1" defaultChecked={includeInactive} label="Include inactive" />
              </div>
            </div>
          </details>
        </form>

        <div className="mb-2 flex items-center justify-between gap-2 text-sm text-muted">
          <span>
            {results.length} conference{results.length === 1 ? "" : "s"}
            {filtered && " match"}
            {hasEditionFilters(search) && " (showing the edition that matched)"}
          </span>
          {filtered && (
            <Link href="/catalog" className="flex items-center gap-1 font-medium text-blue-700 hover:underline">
              <Icon name="close" className="h-3.5 w-3.5" />
              Clear filters
            </Link>
          )}
        </div>

        {results.length === 0 ? (
          filtered ? (
            <EmptyState icon="search" title="No conferences match these filters" action={<ButtonLink href="/catalog">Clear filters</ButtonLink>}>
              Try fewer filters, or a shorter search.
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
          <Table head={["Conference", "Centers", "Themes", "Edition", "Fee from", "Indexing", "Status"]} minWidth={900} stack>
            {results.map(({ c, edition }) => (
              <tr key={c.id}>
                <Td>
                  <Link href={`/catalog/${c.id}`} className="font-medium text-blue-700 hover:underline">
                    {c.name}
                  </Link>
                  <span className="block text-xs text-muted">
                    {[c.acronym, c.qualityTier && QUALITY_TIER_LABELS[c.qualityTier]].filter(Boolean).join(" · ")}
                  </span>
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
                  {edition ? (
                    <span className="flex flex-col items-start gap-1">
                      <span className="font-medium">
                        {edition.year}
                        {(edition.city || edition.country) && (
                          <span className="font-normal text-muted"> · {[edition.city, edition.country].filter(Boolean).join(", ")}</span>
                        )}
                      </span>
                      <InfoStatusBadge status={edition.informationStatus} />
                    </span>
                  ) : (
                    <span className="text-muted">None yet</span>
                  )}
                </Td>
                <Td className="tabular-nums">{edition ? formatMoney(edition.minFee) : "—"}</Td>
                <Td>
                  {edition && edition.indexing.length > 0 ? (
                    <span className="text-xs">
                      {edition.indexing.map((i) => INDEXING_LABELS[i as keyof typeof INDEXING_LABELS] ?? i).join(", ")}
                      {!edition.indexingVerified && <span className="block text-amber-700">Not verified</span>}
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </Td>
                <Td>
                  <span className="flex flex-col items-start gap-1">
                    <ConferenceStatusBadge status={c.status} />
                    {!c.isActive && <Badge>Inactive</Badge>}
                  </span>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
