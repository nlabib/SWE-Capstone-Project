import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardLink } from "@/components/ui/card";
import { Icon, type IconName } from "@/components/ui/icon";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { listAlertConfigurations, listCenters, listDeadlineTypes, listEvaluationCriteria, listPlanningStatuses, listThemes } from "@/lib/data";
import { INFORMATION_STATUS_LABELS } from "@/lib/domain";
import { aiConfigured } from "@/lib/intake/ai";
import { jobSettings } from "@/lib/jobs/run";
import { checkSupabase } from "@/lib/supabase/health";
import { countPendingUsers } from "@/lib/admin/queries";


export const metadata: Metadata = { title: "Admin" };

function StatusItem({ ok, title, detail, bad = false }: { ok: boolean; title: string; detail: string; bad?: boolean }) {
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${ok ? "bg-emerald-50 text-emerald-700" : bad ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}
      >
        <Icon name={ok ? "check" : "alert"} className="h-3.5 w-3.5" />
      </span>
      <span>
        <span className="font-medium text-ink">{title}</span>
        <span className="block text-muted">{detail}</span>
      </span>
    </li>
  );
}

function Tool({ href, icon, title, text, badge }: { href: string; icon: IconName; title: string; text: string; badge?: string }) {
  return (
    <Link
      href={href}
      className="group flex gap-4 rounded-xl border border-line bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md motion-reduce:transform-none"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gold/25 text-ink">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-semibold text-ink">
          {title}
          {badge && <Badge tone="amber">{badge}</Badge>}
        </span>
        <span className="mt-0.5 block text-sm text-muted">{text}</span>
      </span>
      <Icon name="chevronRight" className="mt-1 text-zinc-400 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function Vocabulary({ title, items, editHref }: { title: string; items: readonly string[]; editHref?: string }) {
  return (
    <Card
      title={title}
      aside={
        editHref && (
          <ButtonLink href={editHref} size="sm">
            <Icon name="edit" className="h-3.5 w-3.5" />
            Edit
          </ButtonLink>
        )
      }
    >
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
  const jobs = jobSettings();

  return (
    <>
      <PageHeader title="Admin" description="People, the lists everyone picks from, data import, scheduled emails and system checks." />

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Tool
          href="/admin/users"
          icon="users"
          title="Users"
          text="Approve sign-ups, add people, set roles and centers."
          badge={pendingUsers > 0 ? `${pendingUsers} waiting` : undefined}
        />
        <Tool href="/admin/lists" icon="list" title="Lists" text="Themes, planning statuses and deadline types." />
        <Tool href="/admin/notifications" icon="mail" title="Alerts & report emails" text="Preview, run now, and see what went out." />
        <Tool href="/admin/import" icon="upload" title="Import legacy list" text="Load the CAC spreadsheet into the catalog." />
        <Tool href="/admin/settings" icon="settings" title="Criteria & alerts" text="Selection criteria and weights, alert reminder windows." />
        <Tool href="/admin/audit" icon="history" title="Change history" text="Who added, changed or removed key records, and when." />
        <Tool
          href="/admin/checks"
          icon="checkCircle"
          title="System checks"
          text="Test the database, keys, email, AI, scheduled jobs and calendar feed, with fixes."
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="System status" aside={<CardLink href="/admin/checks">Run all checks</CardLink>}>
          <ul className="divide-y divide-line text-sm">
            <StatusItem
              ok={supabase.ok}
              bad={!supabase.ok}
              title={`Database ${supabase.ok ? "connected" : "not connected"}`}
              detail={supabase.detail}
            />
            <StatusItem
              ok={aiConfigured()}
              title={aiConfigured() ? "AI-assisted extraction on" : "AI-assisted extraction off"}
              detail={aiConfigured() ? "Fields the rules miss are suggested by AI for review." : "Needs NVIDIA_API_KEY."}
            />
            <StatusItem
              ok={jobs.email}
              title={
                jobs.email
                  ? `Email sending on (${jobs.emailProvider === "smtp" ? "your mailbox, SMTP" : "Resend"})`
                  : "Email sending off: not set up"
              }
              detail={
                jobs.email
                  ? `From ${jobs.emailFrom}.`
                  : "Add SMTP_HOST, SMTP_USER and SMTP_PASS in Vercel to send from a mailbox you already have, or RESEND_API_KEY. Alerts still show in the app; emails are skipped until then."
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
        </Card>

        <Card title="What each role can do">
          <ul className="space-y-3 text-sm">
            {ROLES.map((r) => (
              <li key={r}>
                <span className="font-medium text-ink">{ROLE_LABELS[r]}</span>
                <span className="block text-muted">{ROLE_DESCRIPTIONS[r]}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Change someone&apos;s role on the{" "}
            <Link href="/admin/users" className="font-medium text-blue-700 hover:underline">
              Users
            </Link>{" "}
            screen.
          </p>
        </Card>

        <Vocabulary title="Centers" items={centers.map((c) => `${c.code}: ${c.name}`)} />
        <Vocabulary title="Themes" items={themes.map((t) => t.name)} editHref="/admin/lists#themes" />
        <Vocabulary title="Information statuses" items={Object.values(INFORMATION_STATUS_LABELS)} />
        <Vocabulary title="Planning statuses" items={planning.map((p) => p.label)} editHref="/admin/lists#planning_statuses" />
        <Vocabulary title="Deadline types" items={deadlineTypes.map((d) => d.label)} editHref="/admin/lists#deadline_types" />
        <Vocabulary
          title="Alert windows"
          editHref="/admin/settings#alerts"
          items={alerts.map((a) =>
            a.kind === "new_conference"
              ? `${a.name}: on add${a.is_enabled ? "" : " (off)"}`
              : `${a.name}: ${[...a.reminder_days].sort((x, y) => y - x).join("/")} days before${a.is_enabled ? "" : " (off)"}`,
          )}
        />
        <Card title="Selection criteria" className="lg:col-span-2" aside={<CardLink href="/admin/settings#criteria">Edit</CardLink>}>
          <ul className="grid gap-x-10 gap-y-1 text-sm sm:grid-cols-2">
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
