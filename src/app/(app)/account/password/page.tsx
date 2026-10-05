import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Change password · CCSE CIPP" };

export default async function ChangePasswordPage() {
  const user = await requireUser();

  return (
    <>
      <PageHeader title="Change Password" description={`For ${user.email ?? "your account"}.`} />
      <Card className="max-w-md">
        <PasswordForm />
      </Card>
    </>
  );
}
