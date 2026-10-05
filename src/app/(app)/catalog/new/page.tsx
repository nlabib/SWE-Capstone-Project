import type { Metadata } from "next";
import { ConferenceForm } from "@/components/catalog/conference-form";
import { PageHeader } from "@/components/shell/page-header";
import { Card, Notice } from "@/components/ui/card";
import { createConference } from "@/lib/actions/catalog";
import { requirePermission } from "@/lib/auth/session";
import { getSubmission } from "@/lib/data";

export const metadata: Metadata = { title: "Add conference" };

export default async function NewConferencePage({ searchParams }: PageProps<"/catalog/new">) {
  await requirePermission("catalog:edit");
  const { submission: submissionId } = await searchParams;
  const submission = typeof submissionId === "string" ? await getSubmission(submissionId) : null;

  return (
    <>
      <PageHeader
        title="Add a conference"
        breadcrumbs={[{ label: "Catalog", href: "/catalog" }]}
        description="Start with the conference's profile. After saving, you'll add its yearly editions."
      />
      <Card className="max-w-4xl">
        {submission && (
          <div className="mb-6">
            <Notice>
              Creating from a review-queue submission
              {submission.submitted_url ? ` (${submission.submitted_url})` : ""}. Saving approves the submission.
            </Notice>
          </div>
        )}
        <ConferenceForm
          action={createConference}
          submitLabel="Save conference"
          cancelHref={submission ? "/discover#review" : "/catalog"}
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
