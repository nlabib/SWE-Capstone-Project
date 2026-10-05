import Link from "next/link";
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
      <nav aria-label="Breadcrumb" className="mb-2 text-sm text-muted">
        <Link href="/catalog" className="hover:underline">
          Conference Catalog
        </Link>{" "}
        /{" "}
        <Link href={`/catalog/${conferenceId}`} className="hover:underline">
          {edition.conferences?.acronym ?? edition.conferences?.name}
        </Link>{" "}
        / {edition.year}
      </nav>
      <PageHeader
        title={`Edit ${name}`}
        description="Changes apply to this edition only. Other years keep their own dates, costs and outcomes."
      />
      <Card>
        <EditionForm action={updateEdition.bind(null, conferenceId, editionId)} submitLabel="Save Edition" defaults={edition} />
      </Card>
    </>
  );
}
