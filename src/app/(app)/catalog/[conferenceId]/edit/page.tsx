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
      <PageHeader
        title="Edit profile"
        breadcrumbs={[
          { label: "Catalog", href: "/catalog" },
          { label: c.acronym ?? c.name, href: `/catalog/${c.id}` },
        ]}
        description={`Changes apply to ${c.name} across all its editions.`}
      />
      <Card className="max-w-4xl">
        <ConferenceForm
          action={updateConference.bind(null, c.id)}
          submitLabel="Save changes"
          cancelHref={`/catalog/${c.id}`}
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
