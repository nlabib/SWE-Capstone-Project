import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { InfoStatusBadge } from "@/components/ui/badge";
import { Card, Notice } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PendingSave } from "@/components/ui/pending-save";
import { Table, Td } from "@/components/ui/table";
import { listReviewQueue } from "@/lib/data";
import { THEMES } from "@/lib/domain";
import { UrlCheck } from "./url-check";

export default async function DiscoverPage() {
  const review = await listReviewQueue();

  return (
    <>
      <PageHeader
        title="Discover & Monitor"
        description="Check a known conference, search by theme, or recommend one. Everything found here is a candidate until a person approves it."
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Check a Known Conference or Import a New One" className="xl:col-span-2">
          <p className="mb-4 text-sm text-muted">
            The system proposes information from the official source but never silently overwrites verified data. An
            authorized user reviews and approves or corrects every suggested update.
          </p>
          <UrlCheck />
        </Card>

        <Card title="AI-Assisted Extraction" aside={<span className="text-xs font-semibold text-amber-800">Needs API key</span>}>
          <Notice tone="warn">
            AI-assisted extraction is turned off until an AI provider API key is configured. Structured extraction from
            the page itself (JSON-LD, OpenGraph, page text) will work without it. AI suggestions, when enabled, are
            always reviewable candidates and never update verified records on their own.
          </Notice>
        </Card>

        <Card title="Review Queue" aside={<span className="text-xs text-muted">Human verification required</span>}>
          {review.length === 0 ? (
            <p className="text-sm text-muted">Nothing is waiting for review.</p>
          ) : (
            <Table head={["Edition", "Status", ""]}>
              {review.map((e) => (
                <tr key={e.id}>
                  <Td>
                    {e.conferenceName} {e.editionYear}
                  </Td>
                  <Td>
                    <InfoStatusBadge status={e.informationStatus} />
                  </Td>
                  <Td>
                    <Link href={`/catalog/${e.conferenceId}`} className="text-blue-700 hover:underline">
                      Review
                    </Link>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="Theme-Based Discovery" aside={<span className="text-xs text-muted">Bounded search</span>}>
          <form className="grid gap-3 sm:grid-cols-2">
            <Field label="Theme / topic">
              <Select name="theme" options={THEMES} />
            </Field>
            <Field label="Relevant center">
              <Select name="center" options={["Either / Both", "CAC", "CDSA"]} />
            </Field>
            <Field label="Year / date range">
              <Input name="year" placeholder="2027" />
            </Field>
            <Field label="Geography">
              <Input name="geography" placeholder="e.g. Southeast US" />
            </Field>
            <div className="sm:col-span-2">
              <PendingSave label="Search for Candidate Conferences" />
            </div>
          </form>
          <p className="mt-3 text-xs text-muted">
            Search results are candidates only. They don&apos;t enter the catalog until reviewed and approved.
          </p>
        </Card>

        <Card title="Manual Recommendation" aside={<span className="text-xs text-muted">Faculty / Contributor</span>}>
          <form className="space-y-3">
            <Field label="Conference URL">
              <Input name="url" type="url" placeholder="https://" />
            </Field>
            <Field label="Conference name">
              <Input name="name" />
            </Field>
            <Field label="Why might this be relevant?">
              <Textarea name="reason" />
            </Field>
            <PendingSave label="Submit Recommendation" />
          </form>
        </Card>
      </div>
    </>
  );
}
