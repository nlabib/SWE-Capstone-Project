import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROLE_LABELS, ROLES } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { listAlertConfigurations, listCenters, listDeadlineTypes, listEvaluationCriteria, listPlanningStatuses, listThemes } from "@/lib/data";
import { INFORMATION_STATUS_LABELS } from "@/lib/domain";
import { checkSupabase } from "@/lib/supabase/health";
import { countPendingUsers } from "@/lib/admin/queries";

const ROLE_DETAILS: Record<(typeof ROLES)[number], string> = {
  admin: "Create and edit records, approve submissions, maintain criteria, statuses and deadlines, configure reports, manage users.",
  contributor: "Recommend conferences, submit URLs, submit outcome reports and follow-ups.",
  viewer: "Read-only, for example center directors.",
};

function Vocabulary({ title, items, editHref }: { title: string; items: readonly string[]; editHref?: string }) {
  return (
    <Card title={title} aside={editHref && <ButtonLink href={editHref}>Edit</ButtonLink>}>
      {items.length === 0 ? (
        <p className="text-sm text-muted">None configured.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((i) => (
            <Badge key={i}>{i}</Badge>
          ))}
        </div>
      )}
    </Card>
  );
}

export default async function AdminPage() {
  await requireRole("admin");
  await connection(); // live Supabase check on every request
  const [supabase, themes, centers, planning, deadlineTypes, criteria, alerts, pendingUsers] = await Promise.all([
    checkSupabase(),
    listThemes(),
    listCenters(),
    listPlanningStatuses(),
    listDeadlineTypes(),
    listEvaluationCriteria(),
    listAlertConfigurations(),
    countPendingUsers(),
  ]);

  return (
    <>
      <PageHeader
        title="Admin"
        description="Users, roles, vocabularies and thresholds."
        actions={
          <>
            <ButtonLink href="/admin/users" variant="gold">
              {pendingUsers > 0 ? `Manage users (${pendingUsers} waiting)` : "Manage users"}
            </ButtonLink>
            <ButtonLink href="/admin/lists">Edit lists</ButtonLink>
            <ButtonLink href="/admin/import">Import legacy list</ButtonLink>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="System Status">
          <ul className="space-y-3 text-sm">
            <li className="flex items-start gap-3">
              <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${supabase.ok ? "bg-emerald-500" : "bg-red-500"}`} />
              <span>
                <span className="font-medium">Supabase {supabase.ok ? "connected" : "not connected"}</span>
                <span className="block text-muted">{supabase.detail}</span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span aria-hidden className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
              <span>
                <span className="font-medium">AI-assisted extraction off</span>
                <span className="block text-muted">Needs an AI provider API key.</span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span aria-hidden className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
              <span>
                <span className="font-medium">Scheduled director emails off</span>
                <span className="block text-muted">Subscriptions are saved; sending isn&apos;t set up yet.</span>
              </span>
            </li>
          </ul>
        </Card>

        <Card title="User Roles">
          <ul className="space-y-3 text-sm">
            {ROLES.map((r) => (
              <li key={r}>
                <span className="font-medium">{ROLE_LABELS[r]}</span>
                <span className="block text-muted">{ROLE_DETAILS[r]}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Add people and change their role on the <a href="/admin/users" className="underline">Users</a> screen.
          </p>
        </Card>

        <Vocabulary title="Centers" items={centers.map((c) => `${c.code}: ${c.name}`)} />
        <Vocabulary title="Themes" items={themes.map((t) => t.name)} editHref="/admin/lists#themes" />
        <Vocabulary title="Information Status" items={Object.values(INFORMATION_STATUS_LABELS)} />
        <Vocabulary title="Planning Status" items={planning.map((p) => p.label)} editHref="/admin/lists#planning_statuses" />
        <Vocabulary title="Deadline Types" items={deadlineTypes.map((d) => d.label)} editHref="/admin/lists#deadline_types" />
        <Vocabulary
          title="Alert Windows"
          items={alerts.map((a) => `${a.name}: ${[...a.reminder_days].sort((x, y) => y - x).join("/")} days`)}
        />
        <Card title="Selection Criteria" className="lg:col-span-2">
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {criteria.map((c) => (
              <li key={c.id} className="flex justify-between gap-2 border-b border-line py-1">
                <span>{c.name}</span>
                <span className="text-muted">{c.weight == null ? "Weight not set" : `Weight ${c.weight}`}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Weights stay empty until the sponsor approves them.</p>
        </Card>
      </div>
    </>
  );
}
