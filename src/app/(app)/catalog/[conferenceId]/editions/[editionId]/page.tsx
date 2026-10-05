import { notFound } from "next/navigation";
import { EditionForm } from "@/components/catalog/edition-form";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { updateEdition } from "@/lib/actions/catalog";
import { requirePermission } from "@/lib/auth/session";
import { editionName, getEdition } from "@/lib/data";

export default async function EditEditionPage({ params }: PageProps<"/catalog/[conferenceId]/editions/[editionId]">) {
  await requirePermission("catalog:edit");
  const { conferenceId, editionId } = await params;
  const edition = await getEdition(conferenceId, editionId);
  if (!edition) notFound();
  const name = editionName(edition.conferences, edition.year);

  return (
    <>
      <PageHeader
        title={`Edit ${name}`}
        breadcrumbs={[
          { label: "Catalog", href: "/catalog" },
          { label: edition.conferences?.acronym ?? edition.conferences?.name ?? "Conference", href: `/catalog/${conferenceId}` },
        ]}
        description="Changes apply to this edition only. Other years keep their own dates, costs and outcomes."
      />
      <Card className="max-w-4xl">
        <EditionForm action={updateEdition.bind(null, conferenceId, editionId)} submitLabel="Save edition" defaults={edition} cancelHref={`/catalog/${conferenceId}`} />
      </Card>
    </>
  );
}
