import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { LegacyImportForm } from "@/components/admin/legacy-import-form";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { listDeadlineTypes } from "@/lib/data";

export const metadata: Metadata = { title: "Import legacy list" };

export default async function LegacyImportPage() {
  await requireRole("admin");
  const deadlineTypes = await listDeadlineTypes();

  return (
    <>
      <PageHeader
        title="Import legacy list"
        breadcrumbs={[{ label: "Admin", href: "/admin" }]}
        description="Load the CAC conference spreadsheet into the catalog. Each row's conference identity and its year-specific details are stored separately."
      />
      <div className="space-y-4">
        <Card title="How it works">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted marker:text-zinc-400">
            <li>Run a dry run first. It shows every row&apos;s result and saves nothing.</li>
            <li>Rows for the same conference in different years become one conference with one edition per year.</li>
            <li>Existing conferences are matched by name or acronym. Only empty fields are filled; differences are listed for review.</li>
            <li>Values that can&apos;t be read, unknown themes and unrecognised columns go into the record&apos;s notes, so nothing is lost.</li>
            <li>Rows without a name, with an end date before the start date, or with a year that contradicts the dates are rejected.</li>
          </ul>
        </Card>
        <LegacyImportForm deadlineLabels={Object.fromEntries(deadlineTypes.map((t) => [t.code, t.label]))} />
      </div>
    </>
  );
}
