import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, Notice } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { addUser, approveUser, rejectUser, updateUser } from "@/lib/actions/admin";
import { MIN_PASSWORD_LENGTH } from "@/lib/admin/lists";
import { listAllCenters, listUsers } from "@/lib/admin/queries";
import { ROLE_LABELS, ROLES } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { hasServiceRoleKey } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Users · CCSE CIPP" };

const roleOptions = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

export default async function UsersPage() {
  const me = await requireRole("admin");
  const [allUsers, centers] = await Promise.all([listUsers(), listAllCenters()]);
  const pending = allUsers.filter((u) => u.pending_approval);
  const users = allUsers.filter((u) => !u.pending_approval);
  const centerOptions = centers.map((c) => ({ value: c.id, label: `${c.code}: ${c.name}` }));
  const canAdd = hasServiceRoleKey();

  return (
    <>
      <PageHeader
        title="Users"
        description="Approve sign-ups, add accounts, set each person's role and center, and deactivate people who should no longer have access."
        actions={<ButtonLink href="/admin">Back to Admin</ButtonLink>}
      />

      <div className="space-y-4">
        {pending.length > 0 && (
          <Card title={`Waiting for Approval (${pending.length})`}>
            <ul className="divide-y divide-line">
              {pending.map((u) => (
                <li key={u.id} className="py-4 first:pt-0 last:pb-0">
                  <p className="mb-2">
                    <span className="font-medium">{u.full_name ?? "No name given"}</span>{" "}
                    <span className="text-muted">{u.email}</span>
                    <span className="block text-xs text-muted">Signed up {new Date(u.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })}</span>
                  </p>
                  <div className="flex flex-wrap items-end gap-4">
                    <ActionForm action={approveUser} submitLabel="Approve" variant="gold" resetOnSuccess={false} className="grid items-end gap-3 sm:grid-cols-2">
                      <input type="hidden" name="id" value={u.id} />
                      <Field label="Role">
                        <Select name="role" options={roleOptions} defaultValue="viewer" />
                      </Field>
                      <Field label="Center">
                        <Select name="center_id" options={centerOptions} placeholder="None" />
                      </Field>
                    </ActionForm>
                    <ActionForm action={rejectUser} submitLabel="Reject" resetOnSuccess={false}>
                      <input type="hidden" name="id" value={u.id} />
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card title="Add a User">
          {canAdd ? (
            <ActionForm action={addUser} submitLabel="Add user" variant="gold" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Email">
                <Input name="email" type="email" required autoComplete="off" />
              </Field>
              <Field label="Full name">
                <Input name="full_name" autoComplete="off" />
              </Field>
              <Field label="Temporary password" hint={`At least ${MIN_PASSWORD_LENGTH} characters. They can change it after signing in.`}>
                <Input name="password" type="text" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" />
              </Field>
              <Field label="Role">
                <Select name="role" options={roleOptions} defaultValue="viewer" />
              </Field>
              <Field label="Center">
                <Select name="center_id" options={centerOptions} placeholder="None" />
              </Field>
            </ActionForm>
          ) : (
            <Notice tone="warn">
              <span className="font-medium">Needs key.</span> Adding users needs the Supabase service role key. Set{" "}
              <code>SUPABASE_SERVICE_ROLE_KEY</code> in Vercel (Project Settings &gt; Environment Variables), then
              redeploy. Until then, add people in Supabase under Authentication &gt; Users and set their role below.
            </Notice>
          )}
        </Card>

        <Card title={`People (${users.length})`}>
          <ul className="divide-y divide-line">
            {users.map((u) => (
              <li key={u.id} className="py-4 first:pt-0 last:pb-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="font-medium">{u.email ?? "No email"}</span>
                  {u.id === me.id && <Badge>You</Badge>}
                  {!u.is_active && <Badge>Deactivated</Badge>}
                </div>
                <ActionForm
                  action={updateUser}
                  submitLabel="Save"
                  resetOnSuccess={false}
                  className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <input type="hidden" name="id" value={u.id} />
                  <Field label="Full name">
                    <Input name="full_name" defaultValue={u.full_name ?? ""} />
                  </Field>
                  <Field label="Role">
                    <Select name="role" options={roleOptions} defaultValue={u.role} />
                  </Field>
                  <Field label="Center">
                    <Select name="center_id" options={centerOptions} placeholder="None" defaultValue={u.center_id ?? ""} />
                  </Field>
                  <label className="flex items-center gap-2 pb-2 text-sm font-medium">
                    <input type="checkbox" name="is_active" defaultChecked={u.is_active} />
                    Active
                  </label>
                </ActionForm>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
