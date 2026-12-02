import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { sendTestChat, sendTestEmail, testAi } from "@/lib/actions/checks";
import { summarize, type Check, type CheckStatus } from "@/lib/admin/checks";
import { runSystemChecks } from "@/lib/admin/run-checks";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "System checks" };

// The AI test can wait on two models in turn.
export const maxDuration = 60;

const STATUS: Record<CheckStatus, { label: string; tone: "green" | "amber" | "red" | "gray"; dot: string; icon: "check" | "alert" | "info" }> = {
  pass: { label: "Pass", tone: "green", dot: "bg-emerald-50 text-emerald-700", icon: "check" },
  warn: { label: "Needs attention", tone: "amber", dot: "bg-amber-50 text-amber-700", icon: "alert" },
  fail: { label: "Fail", tone: "red", dot: "bg-red-50 text-red-700", icon: "alert" },
  off: { label: "Not set up", tone: "gray", dot: "bg-zinc-100 text-zinc-500", icon: "info" },
};

function CheckRow({ check }: { check: Check }) {
  const s = STATUS[check.status];
  const external = check.link?.href.startsWith("http");
  return (
    <li id={check.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${s.dot}`}>
        <Icon name={s.icon} className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-ink">{check.title}</span>
          <Badge tone={s.tone}>{s.label}</Badge>
        </div>
        <p className="mt-0.5 break-words text-muted">{check.detail}</p>
        {check.fix && check.fix.length > 0 && (
          <details open={check.status === "fail" || check.status === "warn"} className="mt-2 rounded-lg border border-line bg-zinc-50 px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium text-ink">How to fix</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-zinc-700">
              {check.fix.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </details>
        )}
        {check.link &&
          (external ? (
            <a
              href={check.link.href}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline"
            >
              {check.link.label}
              <Icon name="external" className="h-3.5 w-3.5" />
            </a>
          ) : (
            <Link href={check.link.href} className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
              {check.link.label}
              <Icon name="arrowRight" className="h-3.5 w-3.5" />
            </Link>
          ))}
      </div>
    </li>
  );
}

export default async function SystemChecksPage() {
  const user = await requireRole("admin");
  await connection(); // every visit runs the checks again
  const groups = await runSystemChecks();
  const counts = summarize(groups);
  const allGood = counts.fail === 0 && counts.warn === 0;

  return (
    <>
      <PageHeader
        title="System checks"
        breadcrumbs={[{ label: "Admin", href: "/admin" }]}
        description="Checks everything the site depends on. Anything not passing says how to fix it. Reload the page to run the checks again."
        actions={
          <ButtonLink href="/admin/checks" size="sm">
            Run checks again
          </ButtonLink>
        }
      />

      <div className="space-y-4">
        <section
          aria-label="Summary"
          className={`flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border px-5 py-4 text-sm ${
            counts.fail > 0 ? "border-red-200 bg-red-50" : counts.warn > 0 ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"
          }`}
        >
          <span className="font-semibold text-ink">
            {allGood ? "Everything checked is working." : counts.fail > 0 ? "Some things are broken." : "Working, with some things to finish."}
          </span>
          <span className="text-emerald-800">{counts.pass} pass</span>
          {counts.warn > 0 && <span className="text-amber-900">{counts.warn} need attention</span>}
          {counts.fail > 0 && <span className="text-red-800">{counts.fail} fail</span>}
          {counts.off > 0 && <span className="text-zinc-600">{counts.off} optional, not set up</span>}
        </section>

        <Card
          title="Send a real test"
          description="These reach the outside service for real, so they prove more than a setting being present."
        >
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <p className="text-sm text-muted">
                Sends one email to <span className="font-medium text-ink">{user.email ?? "your address"}</span>.
              </p>
              <ActionForm action={sendTestEmail} submitLabel="Send test email" pendingLabel="Sending…" variant="secondary" className="space-y-2">
                {null}
              </ActionForm>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-muted">Asks the AI to read a one-line test page and find the city. Can take up to a minute.</p>
              <ActionForm action={testAi} submitLabel="Test AI" pendingLabel="Asking the AI…" variant="secondary" className="space-y-2">
                {null}
              </ActionForm>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-muted">Posts one message to the Teams or Slack channel in ALERTS_WEBHOOK_URL and texts the numbers in SMS_TO, whichever are set up.</p>
              <ActionForm action={sendTestChat} submitLabel="Send test chat message" pendingLabel="Posting…" variant="secondary" className="space-y-2">
                {null}
              </ActionForm>
            </div>
          </div>
          <p className="mt-4 text-xs text-muted">
            To test the daily jobs end to end, use Run now on{" "}
            <Link href="/admin/notifications" className="font-medium text-blue-700 hover:underline">
              Alerts &amp; report emails
            </Link>
            .
          </p>
        </Card>

        {groups.map((g) => (
          <Card key={g.id} id={g.id} title={g.title} description={g.description}>
            <ul className="divide-y divide-line text-sm">
              {g.checks.map((c) => (
                <CheckRow key={c.id} check={c} />
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
