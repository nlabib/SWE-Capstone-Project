import Link from "next/link";
import { ConferenceForm } from "@/components/catalog/conference-form";
import { PageHeader } from "@/components/shell/page-header";
import { Card, Notice } from "@/components/ui/card";
import { createConference } from "@/lib/actions/catalog";
import { requirePermission } from "@/lib/auth/session";
import { getSubmission } from "@/lib/data";

export default async function NewConferencePage({ searchParams }: PageProps<"/catalog/new">) {
  await requirePermission("catalog:edit");
  const { submission: submissionId } = await searchParams;
  const submission = typeof submissionId === "string" ? await getSubmission(submissionId) : null;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm text-muted">
        <Link href="/catalog" className="hover:underline">
          Conference Catalog
        </Link>{" "}
        / New
      </nav>
      <PageHeader
        title="Add a Conference"
        description="Record the conference's stable identity. Add yearly editions on the next screen."
      />
      <Card>
        {submission && (
          <div className="mb-4">
            <Notice>
              Creating from a review-queue submission
              {submission.submitted_url ? ` (${submission.submitted_url})` : ""}. Saving approves the submission.
            </Notice>
          </div>
        )}
        <ConferenceForm
          action={createConference}
          submitLabel="Save Conference"
          submissionId={submission?.id}
          defaults={{
            name: submission?.conference_name,
            official_website: submission?.submitted_url,
            notes: submission?.notes,
          }}
        />
      </Card>
    </>
  );
}
