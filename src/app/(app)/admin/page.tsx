import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ROLE_LABELS, ROLES } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { listAlertConfigurations, listCenters, listDeadlineTypes, listEvaluationCriteria, listPlanningStatuses, listThemes } from "@/lib/data";
import { INFORMATION_STATUS_LABELS } from "@/lib/domain";
import { DEFAULT_FROM } from "@/lib/email/sender";
import { jobSettings } from "@/lib/jobs/run";
import { checkSupabase } from "@/lib/supabase/health";

const ROLE_DETAILS: Record<(typeof ROLES)[number], string> = {
  admin: "Create and edit records, approve submissions, maintain criteria, statuses and deadlines, configure reports, manage users.",
  contributor: "Recommend conferences, submit URLs, submit outcome reports and follow-ups.",
  viewer: "Read-only, for example center directors.",
};

function StatusItem({ ok, title, detail }: { ok: boolean; title: string; detail: string }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-500"}`} />
      <span>
        <span className="font-medium">{title}</span>
        <span className="block text-muted">{detail}</span>
      </span>
    </li>
  );
}

function Vocabulary({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <Card title={title}>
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
  const [supabase, themes, centers, planning, deadlineTypes, criteria, alerts] = await Promise.all([
    checkSupabase(),
    listThemes(),
    listCenters(),
    listPlanningStatuses(),
    listDeadlineTypes(),
    listEvaluationCriteria(),
    listAlertConfigurations(),
  ]);
  const jobs = jobSettings();

  return (
    <>
      <PageHeader
        title="Admin"
        description="Roles, vocabularies and thresholds. These come from the database; editing them here is coming in a later sprint."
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
            <StatusItem
              ok={jobs.email}
              title={jobs.email ? "Email sending on (Resend)" : "Email sending off: needs API key"}
              detail={
                jobs.email
                  ? `From ${jobs.emailFrom ?? DEFAULT_FROM}.`
                  : "Add RESEND_API_KEY in Vercel. Alerts still show in the app; emails are skipped until then."
              }
            />
            <StatusItem
              ok={jobs.cronSecret && jobs.serviceKey}
              title={jobs.cronSecret && jobs.serviceKey ? "Scheduled jobs ready" : "Scheduled jobs not set up"}
              detail={
                jobs.cronSecret && jobs.serviceKey
                  ? "Deadline alerts and director reports run daily."
                  : `Needs ${[!jobs.cronSecret && "CRON_SECRET", !jobs.serviceKey && "SUPABASE_SERVICE_ROLE_KEY"].filter(Boolean).join(" and ")} in Vercel.`
              }
            />
          </ul>
          <Link href="/admin/notifications" className="mt-3 inline-block text-sm text-blue-700 hover:underline">
            Alerts and report emails: preview, run now, history
          </Link>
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
            Add users in Supabase under Authentication. New accounts start as read-only.
          </p>
        </Card>

        <Vocabulary title="Centers" items={centers.map((c) => `${c.code}: ${c.name}`)} />
        <Vocabulary title="Themes" items={themes.map((t) => t.name)} />
        <Vocabulary title="Information Status" items={Object.values(INFORMATION_STATUS_LABELS)} />
        <Vocabulary title="Planning Status" items={planning.map((p) => p.label)} />
        <Vocabulary title="Deadline Types" items={deadlineTypes.map((d) => d.label)} />
        <Vocabulary
          title="Alert Windows"
          items={alerts.map((a) =>
            a.kind === "deadline"
              ? `${a.name}: ${[...a.reminder_days].sort((x, y) => y - x).join("/")} days`
              : `${a.name}: on add${a.is_enabled ? "" : " (off)"}`,
          )}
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
