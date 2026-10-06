import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { saveProfile } from "@/lib/actions/profile";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { getMyProfile } from "@/lib/data";
import { MEMBER_TYPE_LABELS, options } from "@/lib/domain";

export const metadata: Metadata = { title: "Profile" };

// Research interests feed the abstract matcher and the expertise search.
export default async function ProfilePage() {
  const user = await requireUser();
  const profile = await getMyProfile(user.id);

  return (
    <>
      <PageHeader
        title="Your profile"
        description={`${user.email ?? ""} · ${ROLE_LABELS[user.role]}${profile?.centers ? ` · ${profile.centers.code}` : ""}`}
      />
      <Card className="max-w-xl">
        <ActionForm action={saveProfile} submitLabel="Save profile" resetOnSuccess={false}>
          <Field label="Full name">
            <Input name="full_name" defaultValue={profile?.full_name ?? ""} />
          </Field>
          <Field label="You are">
            <Select name="member_type" defaultValue={profile?.member_type ?? ""} placeholder="Not set" options={options(MEMBER_TYPE_LABELS)} />
          </Field>
          <Field
            label="Research interests"
            hint="One per line or separated by commas. Used to match you to conferences and to colleagues with shared expertise."
          >
            <Textarea name="research_interests" rows={5} defaultValue={(profile?.research_interests ?? []).join("\n")} />
          </Field>
        </ActionForm>
      </Card>
    </>
  );
}
