import { connection } from "next/server";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { USING_DEMO_DATA } from "@/lib/data";
import { ALERT_WINDOWS_DAYS, DEADLINE_TYPES, INFORMATION_STATUSES, PLANNING_STATUSES, THEMES } from "@/lib/domain";
import { checkSupabase } from "@/lib/supabase/health";

const ROLES = [
  {
    name: "Program Coordinator / Administrator",
    detail: "Create and edit records, approve extracted information, maintain criteria, statuses and deadlines, configure reports, record outcomes, manage users.",
  },
  {
    name: "Faculty / Conference Contributor",
    detail: "Recommend conferences, submit URLs and known information, submit outcomes and follow-ups.",
  },
  {
    name: "Center Director",
    detail: "Reads recurring email reports; optional read-only access.",
  },
];

function Vocabulary({ title, items }: { title: string; items: readonly (string | number)[] }) {
  return (
    <Card title={title} aside={<span className="text-xs text-muted">Configurable</span>}>
      <div className="flex flex-wrap gap-1.5">
        {items.map((i) => (
          <Badge key={i}>{i}</Badge>
        ))}
      </div>
    </Card>
  );
}

export default async function AdminPage() {
  await requireRole("admin");
  await connection(); // live Supabase check on every request
  const supabase = await checkSupabase();

  return (
    <>
      <PageHeader
        title="Admin"
        description="Roles, vocabularies and thresholds. Editing these turns on once the configuration tables exist."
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
              <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${USING_DEMO_DATA ? "bg-amber-500" : "bg-emerald-500"}`} />
              <span>
                <span className="font-medium">{USING_DEMO_DATA ? "Pages use demo data" : "Pages use the database"}</span>
                <span className="block text-muted">
                  {USING_DEMO_DATA ? "Switches over when the schema migrations land." : "Catalog data comes from Supabase."}
                </span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span aria-hidden className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
              <span>
                <span className="font-medium">AI-assisted extraction off</span>
                <span className="block text-muted">Needs an AI provider API key.</span>
              </span>
            </li>
          </ul>
        </Card>

        <Card title="User Roles">
          <ul className="space-y-3 text-sm">
            {ROLES.map((r) => (
              <li key={r.name}>
                <span className="font-medium">{r.name}</span>
                <span className="block text-muted">{r.detail}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Vocabulary title="Themes" items={THEMES} />
        <Vocabulary title="Information Status" items={INFORMATION_STATUSES} />
        <Vocabulary title="Planning Status" items={PLANNING_STATUSES} />
        <Vocabulary title="Deadline Types" items={DEADLINE_TYPES} />
        <Vocabulary title="Alert Windows (days)" items={ALERT_WINDOWS_DAYS} />
      </div>
    </>
  );
}
