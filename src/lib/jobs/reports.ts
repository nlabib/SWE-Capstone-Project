import { toCsv } from "@/lib/csv";
import { REPORT_SECTIONS, formatDate, formatMoney, todayIso, type ReportFrequency } from "@/lib/domain";
import type { EmailSender } from "@/lib/email/sender";
import { computeMetrics, metricRows, type MetricRow, type MetricsInput } from "@/lib/metrics";
import { fetchMetricsInput } from "@/lib/metrics-input";
import type { Db } from "./alerts";
import { appUrl, editionLabel, emailLayout, escapeHtml, htmlTable } from "./format";
import { fetchAll } from "./paged";
import { addDays, isDue, nextSendAt, reportSince } from "./schedule";

// Recurring director reports (FR-17, FR-18). loadReportData() reads every
// row once per run; buildReport() is pure and turns it into one email plus a
// CSV for a subscription's center, sections and reporting period.

export type ReportSectionKey = keyof typeof REPORT_SECTIONS;

/**
 * Which planning statuses feed which section. Planning statuses are an
 * editable lookup table and the final set is a sponsor decision, so this is
 * the one place to adjust.
 */
export const STATUS_GROUPS = {
  underEvaluation: ["under_evaluation", "interested"],
  undecided: ["identified", "under_evaluation", "interested", "tentatively_planned"],
  planned: ["tentatively_planned", "approved"],
} as const;

/** How long a claimed subscription stays out of other runs while it sends. */
const CLAIM_LEASE_MS = 2 * 60 * 60 * 1000;

/** Rows per section in the email body; the CSV always has all of them. */
const EMAIL_ROWS = 10;

export interface ReportData {
  today: string;
  /** Rows for the sponsor metrics block (SCRUM-89); left out, the block is too. */
  metrics?: MetricsInput;
  conferences: { id: string; label: string; createdAt: string; centerIds: string[]; centerCodes: string[] }[];
  editions: Map<
    string,
    { label: string; conferenceId: string; year: number; startDate: string | null; location: string | null; centerIds: string[] }
  >;
  planning: { editionId: string; centerId: string; centerCode: string | null; statusCode: string; status: string; total: number | null }[];
  deadlines: { editionId: string; dueDate: string; type: string; centerId: string | null; centerCode: string | null }[];
  outcomes: { editionId: string; centerId: string | null; centerCode: string | null; createdAt: string; assessment: string | null }[];
  followUps: {
    editionId: string;
    centerId: string | null;
    centerCode: string | null;
    action: string;
    owner: string | null;
    dueDate: string | null;
    status: string;
  }[];
}

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const codesOf = (rows: { centers: { code: string } | null }[]) =>
  rows.map((r) => r.centers?.code).filter((c): c is string => !!c);

export async function loadReportData(db: Db, now = new Date()): Promise<ReportData> {
  const today = todayIso(now);
  const [metrics, conferences, editions, planning, deadlines, outcomes, followUps] = await Promise.all([
    fetchMetricsInput(db, today),
    fetchAll((from, to) =>
      db
        .from("conferences")
        .select("id, name, acronym, created_at, conference_center_interests(center_id, centers(code))")
        .is("deleted_at", null)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      db
        .from("conference_editions")
        .select("id, year, start_date, city, country, conferences!inner(id, name, acronym, deleted_at, conference_center_interests(center_id))")
        .is("deleted_at", null)
        .is("conferences.deleted_at", null)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      db
        .from("planning_records")
        .select("edition_id, center_id, status_code, estimated_total_usd, planning_statuses(label), centers(code)")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      db
        .from("deadlines")
        .select("edition_id, due_date, center_id, deadline_types(label), centers(code)")
        .gte("due_date", today)
        .lte("due_date", addDays(today, 366))
        .neq("verification_status", "rejected")
        .is("completed_at", null)
        .order("due_date")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      db
        .from("outcome_reports")
        .select("edition_id, center_id, created_at, overall_assessment, centers(code)")
        .gte("created_at", addDays(today, -400))
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      db
        .from("follow_up_actions")
        .select("action, owner_name, due_date, status, outcome_reports!inner(edition_id, center_id, centers(code))")
        .in("status", ["open", "in_progress"])
        .order("id")
        .range(from, to),
    ),
  ]);

  const editionMap: ReportData["editions"] = new Map();
  for (const e of editions) {
    editionMap.set(e.id, {
      label: editionLabel(e.conferences, e.year),
      conferenceId: e.conferences.id,
      year: e.year,
      startDate: e.start_date,
      location: [e.city, e.country].filter(Boolean).join(", ") || null,
      centerIds: e.conferences.conference_center_interests.map((i) => i.center_id),
    });
  }

  return {
    today,
    metrics,
    conferences: conferences.map((c) => ({
      id: c.id,
      label: editionLabel(c, null),
      createdAt: c.created_at,
      centerIds: c.conference_center_interests.map((i) => i.center_id),
      centerCodes: codesOf(c.conference_center_interests),
    })),
    editions: editionMap,
    planning: planning
      .filter((p) => editionMap.has(p.edition_id))
      .map((p) => ({
        editionId: p.edition_id,
        centerId: p.center_id,
        centerCode: p.centers?.code ?? null,
        statusCode: p.status_code,
        status: p.planning_statuses?.label ?? p.status_code,
        total: p.estimated_total_usd,
      })),
    deadlines: deadlines
      .filter((d) => editionMap.has(d.edition_id))
      .map((d) => ({
        editionId: d.edition_id,
        dueDate: d.due_date,
        type: d.deadline_types?.label ?? "Deadline",
        centerId: d.center_id,
        centerCode: d.centers?.code ?? null,
      })),
    outcomes: outcomes
      .filter((o) => editionMap.has(o.edition_id))
      .map((o) => ({
        editionId: o.edition_id,
        centerId: o.center_id,
        centerCode: o.centers?.code ?? null,
        createdAt: o.created_at,
        assessment: o.overall_assessment,
      })),
    followUps: followUps
      .filter((f) => editionMap.has(f.outcome_reports.edition_id))
      .map((f) => ({
        editionId: f.outcome_reports.edition_id,
        centerId: f.outcome_reports.center_id,
        centerCode: f.outcome_reports.centers?.code ?? null,
        action: f.action,
        owner: f.owner_name,
        dueDate: f.due_date,
        status: f.status,
      })),
  };
}

export interface ReportItem {
  conference: string;
  center: string | null;
  date: string | null;
  status: string | null;
  detail: string | null;
  amount: number | null;
}

export interface ReportSection {
  key: ReportSectionKey;
  title: string;
  items: ReportItem[];
}

export interface ReportSubscription {
  id: string;
  recipient_email: string;
  recipient_name: string | null;
  center_id: string | null;
  frequency: ReportFrequency;
  reporting_period_days: number;
  sections: string[];
  include_csv: boolean;
  last_sent_at: string | null;
  centers?: { code: string } | null;
}

export interface DirectorReport {
  subscriptionId: string;
  to: string;
  subject: string;
  since: string;
  periodEnd: string;
  sections: ReportSection[];
  csv: string | null;
  csvFilename: string;
  /** Headline sponsor metrics for this center and calendar year. */
  metrics: MetricRow[];
  metricsCsv: string | null;
  metricsCsvFilename: string;
  html: string;
  text: string;
}

export const CSV_HEADER = ["Section", "Conference", "Center", "Date", "Status", "Detail", "Estimated cost (USD)"];

export function reportCsv(sections: ReportSection[]): string {
  return toCsv(
    CSV_HEADER,
    sections.flatMap((s) => s.items.map((i) => [s.title, i.conference, i.center, i.date, i.status, i.detail, i.amount])),
  );
}

/** The metrics a director sees first (SCRUM-89); the CSV has every metric row. */
export const HEADLINE_METRICS = [
  "Papers submitted",
  "Papers accepted",
  "Indexed publications",
  "Conference expenditure",
  "Cost per accepted paper",
  "Faculty participating",
  "Students participating",
  "Joint activity count",
];

export const METRICS_CSV_HEADER = ["Group", "Metric", "Value", "How it's calculated", "Year", "Center"];

export function metricsCsv(rows: MetricRow[], year: number, center: string | null): string {
  return toCsv(METRICS_CSV_HEADER, rows.map((r) => [r.group, r.label, r.value, r.formula, year, center ?? "All"]));
}

export function buildReport(sub: ReportSubscription, data: ReportData, now = new Date(), env?: Record<string, string | undefined>): DirectorReport {
  const today = data.today;
  const sinceDate = reportSince(sub, now);
  const since = sinceDate.toISOString();
  const isRecent = (timestamp: string) => new Date(timestamp) >= sinceDate;
  const periodEnd = addDays(today, sub.reporting_period_days);
  const center = sub.center_id;
  const centerCode = sub.centers?.code ?? null;

  const editionRelevant = (editionId: string) =>
    !center ||
    !!data.editions.get(editionId)?.centerIds.includes(center) ||
    data.planning.some((p) => p.editionId === editionId && p.centerId === center);
  const label = (editionId: string) => data.editions.get(editionId)?.label ?? "Unknown conference";
  const planning = data.planning.filter((p) => !center || p.centerId === center);
  const upcoming = data.deadlines.filter(
    (d) => d.dueDate <= periodEnd && editionRelevant(d.editionId) && (!center || d.centerId == null || d.centerId === center),
  );
  const byStatus = (codes: readonly string[]) => planning.filter((p) => codes.includes(p.statusCode));
  const startsUpcoming = (editionId: string) => {
    const start = data.editions.get(editionId)?.startDate;
    return start == null || start >= today;
  };
  const planned = byStatus(STATUS_GROUPS.planned).filter((p) => startsUpcoming(p.editionId));
  const ownedHere = (row: { centerId: string | null; editionId: string }) =>
    !center || row.centerId === center || (row.centerId == null && editionRelevant(row.editionId));

  const build: Record<ReportSectionKey, () => ReportItem[]> = {
    new_conferences: () =>
      data.conferences
        .filter((c) => isRecent(c.createdAt) && (!center || c.centerIds.includes(center)))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((c) => ({
          conference: c.label,
          center: c.centerCodes.join(", ") || null,
          date: c.createdAt.slice(0, 10),
          status: "Added",
          detail: null,
          amount: null,
        })),
    under_evaluation: () =>
      byStatus(STATUS_GROUPS.underEvaluation).map((p) => ({
        conference: label(p.editionId),
        center: p.centerCode,
        date: data.editions.get(p.editionId)?.startDate ?? null,
        status: p.status,
        detail: data.editions.get(p.editionId)?.location ?? null,
        amount: p.total,
      })),
    upcoming_deadlines: () =>
      upcoming.map((d) => ({
        conference: label(d.editionId),
        center: d.centerCode ?? (center ? centerCode : "All"),
        date: d.dueDate,
        status: d.type,
        detail: null,
        amount: null,
      })),
    decisions_required: () =>
      byStatus(STATUS_GROUPS.undecided).flatMap((p) => {
        const next = upcoming.find((d) => d.editionId === p.editionId && (d.centerId == null || d.centerId === p.centerId));
        return next
          ? [{
              conference: label(p.editionId),
              center: p.centerCode,
              date: next.dueDate,
              status: p.status,
              detail: `Decide before ${next.type}`,
              amount: p.total,
            }]
          : [];
      }),
    planned: () =>
      planned.map((p) => ({
        conference: label(p.editionId),
        center: p.centerCode,
        date: data.editions.get(p.editionId)?.startDate ?? null,
        status: p.status,
        detail: data.editions.get(p.editionId)?.location ?? null,
        amount: p.total,
      })),
    budget: () => {
      const groups = new Map<string, { count: number; total: number }>();
      for (const p of planned) {
        const key = `${p.centerCode ?? "Unassigned"}|${p.status}`;
        const g = groups.get(key) ?? { count: 0, total: 0 };
        g.count++;
        g.total += p.total ?? 0;
        groups.set(key, g);
      }
      return [...groups.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, g]) => {
          const [c, status] = key.split("|");
          return {
            conference: `${g.count} conference${g.count === 1 ? "" : "s"}`,
            center: c,
            date: null,
            status,
            detail: "Estimated total for upcoming planned conferences",
            amount: Math.round(g.total * 100) / 100,
          };
        });
    },
    recent_outcomes: () =>
      data.outcomes
        .filter((o) => isRecent(o.createdAt) && ownedHere(o))
        .map((o) => ({
          conference: label(o.editionId),
          center: o.centerCode,
          date: o.createdAt.slice(0, 10),
          status: "Outcome report",
          detail: o.assessment,
          amount: null,
        })),
    follow_ups: () =>
      data.followUps
        .filter((f) => (f.dueDate == null || f.dueDate <= periodEnd) && ownedHere(f))
        .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))
        .map((f) => ({
          conference: label(f.editionId),
          center: f.centerCode,
          date: f.dueDate,
          status: f.dueDate && f.dueDate < today ? "Overdue" : f.status === "in_progress" ? "In Progress" : "Open",
          detail: [f.action, f.owner && `Owner: ${f.owner}`].filter(Boolean).join(". "),
          amount: null,
        })),
  };

  const keys = (Object.keys(REPORT_SECTIONS) as ReportSectionKey[]).filter((k) => sub.sections.includes(k));
  const sections = keys.map((key) => ({ key, title: REPORT_SECTIONS[key], items: build[key]() }));

  const year = Number(today.slice(0, 4));
  const allMetrics = data.metrics
    ? metricRows(computeMetrics(data.metrics, { year, center: centerCode ?? undefined, today: new Date(`${today}T12:00:00Z`) }))
    : [];
  const headline = HEADLINE_METRICS.flatMap((l) => allMetrics.filter((r) => r.label === l));

  const scope = centerCode ?? "all centers";
  const subject = `CCSE conference report for ${scope}, ${formatDate(today)}`;
  const intro = `Changes since ${formatDate(since)} and deadlines through ${formatDate(periodEnd)}, for ${scope}.`;
  const link = appUrl(env);
  const csv = sub.include_csv ? reportCsv(sections) : null;
  const more = (n: number) => (n > EMAIL_ROWS ? `<p style="font-size:12px;color:#6b7280;margin:-8px 0 16px;">${n - EMAIL_ROWS} more ${csv ? "in the attached CSV" : "in the app"}.</p>` : "");

  const metricsBlock = headline.length
    ? `<h2 style="font-size:15px;margin:16px 0 4px;">Headline metrics, ${year}</h2>` +
      htmlTable(["Metric", "Value"], headline.map((r) => [r.label, r.value])) +
      `<p style="font-size:12px;color:#6b7280;margin:-8px 0 16px;">${escapeHtml(`For ${scope}. Every metric and how it's calculated is on the Metrics page${csv ? " and in the attached metrics CSV" : ""}.`)}</p>`
    : "";

  const body = metricsBlock + sections
    .map((s) => {
      const heading = `<h2 style="font-size:15px;margin:16px 0 4px;">${escapeHtml(s.title)} <span style="color:#6b7280;font-weight:normal;">(${s.items.length})</span></h2>`;
      if (s.items.length === 0) return `${heading}<p style="font-size:13px;color:#6b7280;margin:0 0 12px;">Nothing this period.</p>`;
      const rows = s.items.slice(0, EMAIL_ROWS);
      const table =
        s.key === "budget"
          ? htmlTable(["Center", "Status", "Conferences", "Estimated total"], rows.map((i) => [i.center, i.status, i.conference, formatMoney(i.amount)]))
          : htmlTable(
              ["Conference", "Center", "Date", "Status", "Details"],
              rows.map((i) => [i.conference, i.center, i.date ? formatDate(i.date) : null, i.status, [i.detail, i.amount != null ? formatMoney(i.amount) : null].filter(Boolean).join(" · ") || null]),
            );
      return heading + table + more(s.items.length);
    })
    .join("");

  const frequency = { weekly: "weekly", biweekly: "every two weeks", monthly: "monthly", quarterly: "quarterly" }[sub.frequency];
  const html = emailLayout({
    title: `Conference report: ${scope}`,
    intro,
    body,
    footer: `You get this report ${frequency}${csv ? " with a CSV of every row" : ""}. Ask the CCSE program coordinator to change or stop it.`,
    link,
  });
  const text = [
    `Conference report: ${scope}`,
    intro,
    "",
    ...(headline.length ? [`Headline metrics, ${year}`, ...headline.map((r) => `  - ${r.label}: ${r.value}`), ""] : []),
    ...sections.flatMap((s) => [
      `${s.title} (${s.items.length})`,
      ...(s.items.length === 0 ? ["  Nothing this period."] : s.items
            .slice(0, EMAIL_ROWS)
            .map((i) => `  - ${[i.conference, i.center, i.date, i.status, i.detail, i.amount != null ? formatMoney(i.amount) : null].filter(Boolean).join(" | ")}`)),
      ...(s.items.length > EMAIL_ROWS ? [`  ${s.items.length - EMAIL_ROWS} more ${csv ? "in the attached CSV" : "in the app"}.`] : []),
      "",
    ]),
    ...(link ? [link] : []),
  ].join("\n");

  return {
    subscriptionId: sub.id,
    to: sub.recipient_email,
    subject,
    since,
    periodEnd,
    sections,
    csv,
    csvFilename: `ccse-report-${(centerCode ?? "all").toLowerCase()}-${today}.csv`,
    metrics: headline,
    metricsCsv: csv && allMetrics.length ? metricsCsv(allMetrics, year, centerCode) : null,
    metricsCsvFilename: `ccse-metrics-${(centerCode ?? "all").toLowerCase()}-${today}.csv`,
    html,
    text,
  };
}

const SUBSCRIPTION_COLUMNS =
  "id, recipient_email, recipient_name, center_id, frequency, reporting_period_days, sections, include_csv, is_enabled, last_sent_at, next_send_at, centers(code)";

export async function listSubscriptionsForJob(db: Db) {
  return check(await db.from("report_subscriptions").select(SUBSCRIPTION_COLUMNS).eq("is_enabled", true).order("created_at"));
}

export interface ReportRunSummary {
  due: number;
  sent: number;
  skipped: number;
  failed: number;
  emailNote?: string;
}

/**
 * Send every due report (or just `onlyId`, due or not). A report is marked
 * sent and rescheduled only after the provider accepts it, so a skipped or
 * failed send is retried on the next run.
 */
export async function runReports(
  db: Db,
  sender: EmailSender,
  { now = new Date(), onlyId }: { now?: Date; onlyId?: string } = {},
): Promise<ReportRunSummary> {
  const subs = (await listSubscriptionsForJob(db)).filter((s) => (onlyId ? s.id === onlyId : isDue(s, now)));
  const summary: ReportRunSummary = { due: subs.length, sent: 0, skipped: 0, failed: 0 };
  if (subs.length === 0) return summary;
  if (!sender.configured) {
    summary.skipped = subs.length;
    summary.emailNote = "Email needs an API key (RESEND_API_KEY).";
    return summary;
  }

  const data = await loadReportData(db, now);
  for (const sub of subs) {
    // Claim the row before sending: move next_send_at out of reach only if
    // nobody else changed it since we read it. An overlapping cron run or a
    // Send now click then finds no row and skips instead of sending twice.
    const lease = new Date(now.getTime() + CLAIM_LEASE_MS).toISOString();
    let claim = db.from("report_subscriptions").update({ next_send_at: lease }).eq("id", sub.id);
    claim = sub.next_send_at == null ? claim.is("next_send_at", null) : claim.eq("next_send_at", sub.next_send_at);
    if (check(await claim.select("id")).length === 0) {
      summary.due--;
      continue;
    }
    const release = async () => {
      check(await db.from("report_subscriptions").update({ next_send_at: sub.next_send_at }).eq("id", sub.id).select("id"));
    };

    const report = buildReport(sub, data, now);
    const result = await sender.send({
      to: report.to,
      subject: report.subject,
      html: report.html,
      text: report.text,
      attachments: [
        ...(report.csv ? [{ filename: report.csvFilename, content: report.csv, contentType: "text/csv" }] : []),
        ...(report.metricsCsv ? [{ filename: report.metricsCsvFilename, content: report.metricsCsv, contentType: "text/csv" }] : []),
      ],
    });
    check(
      await db
        .from("email_deliveries")
        .insert({
          kind: "director_report",
          recipient_email: report.to,
          subject: report.subject,
          status: result.status,
          provider: sender.provider,
          provider_message_id: result.status === "sent" ? result.id : null,
          error: result.status === "failed" ? result.error : result.status === "skipped" ? result.reason : null,
          report_subscription_id: sub.id,
        })
        .select("id"),
    );
    if (result.status === "sent") {
      summary.sent++;
      check(
        await db
          .from("report_subscriptions")
          .update({ last_sent_at: now.toISOString(), next_send_at: nextSendAt(sub.frequency, now).toISOString() })
          .eq("id", sub.id)
          .select("id"),
      );
    } else if (result.status === "skipped") {
      await release();
      summary.skipped++;
      summary.emailNote = result.reason;
    } else {
      await release();
      summary.failed++;
      summary.emailNote = result.error;
    }
  }
  return summary;
}
