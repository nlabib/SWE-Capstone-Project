import Link from "next/link";
import { notFound } from "next/navigation";
import { ConferenceForm } from "@/components/catalog/conference-form";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { updateConference } from "@/lib/actions/catalog";
import { requirePermission } from "@/lib/auth/session";
import { getConference } from "@/lib/data";

export default async function EditConferencePage({ params }: PageProps<"/catalog/[conferenceId]/edit">) {
  await requirePermission("catalog:edit");
  const { conferenceId } = await params;
  const data = await getConference(conferenceId);
  if (!data) notFound();
  const c = data.conference;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm text-muted">
        <Link href="/catalog" className="hover:underline">
          Conference Catalog
        </Link>{" "}
        /{" "}
        <Link href={`/catalog/${c.id}`} className="hover:underline">
          {c.acronym ?? c.name}
        </Link>{" "}
        / Edit
      </nav>
      <PageHeader title={`Edit ${c.name}`} />
      <Card>
        <ConferenceForm
          action={updateConference.bind(null, c.id)}
          submitLabel="Save Changes"
          defaults={{
            ...c,
            themeIds: c.conference_themes.map((t) => t.theme_id),
            centers: c.conference_center_interests,
          }}
        />
      </Card>
    </>
  );
}
