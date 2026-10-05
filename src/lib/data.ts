import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";
import { todayIso, type InformationStatus } from "./domain";

// Read layer for the pages. Row level security decides what each role can
// see; these functions only shape the rows. A failed query throws, which the
// (app) error boundary shows.

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Response = { data: unknown; error: { message: string } | null };
/** The data type of a query's success branch. */
type Data<R extends Response> = Extract<R, { error: null }>["data"];

const db = cache(createClient);

async function query<R extends Response>(run: (s: Supabase) => PromiseLike<R>): Promise<Data<R>> {
  const result = await run(await db());
  if (result.error) throw new Error(result.error.message);
  return result.data as Data<R>;
}

/** "NeurIPS 2027" style label for an edition. */
export function editionName(conference: { name: string; acronym: string | null } | null, year: number) {
  return `${conference?.acronym || conference?.name || "Unknown conference"} ${year}`;
}

function codes(rows: { centers: { code: string } | null }[]) {
  return rows.map((r) => r.centers?.code).filter((c): c is string => !!c);
}

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

export const listCenters = cache(() =>
  query((s) => s.from("centers").select("id, code, name").eq("is_active", true).order("code")),
);

export const listThemes = cache(() =>
  query((s) => s.from("themes").select("id, name").eq("is_active", true).order("sort_order").order("name")),
);

export const listPlanningStatuses = cache(() =>
  query((s) => s.from("planning_statuses").select("code, label").eq("is_active", true).order("sort_order")),
);

export const listDeadlineTypes = cache(() =>
  query((s) => s.from("deadline_types").select("code, label").eq("is_active", true).order("sort_order")),
);

export const listEvaluationCriteria = cache(() =>
  query((s) =>
    s.from("evaluation_criteria").select("id, name, weight, center_id").eq("is_active", true).order("sort_order"),
  ),
);

export const listAlertConfigurations = cache(() =>
  query((s) =>
    s
      .from("alert_configurations")
      .select("id, name, kind, reminder_days, is_enabled, deadline_type, centers(code)")
      .order("created_at"),
  ),
);

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export interface CatalogFilters {
  q?: string;
  center?: string; // center code; undefined for all
  includeInactive?: boolean;
}

export async function listConferences(filters: CatalogFilters = {}) {
  const rows = await query((s) => {
    let q = s
      .from("conferences")
      .select(
        "id, name, acronym, is_active, conference_themes(themes(name)), conference_center_interests(centers(code)), conference_editions(id, year, information_status, deleted_at)",
      )
      .is("deleted_at", null)
      .order("name");
    if (!filters.includeInactive) q = q.eq("is_active", true);
    // Strip characters that have meaning in PostgREST filter syntax.
    const term = filters.q?.replace(/[%_,()*\\:."]/g, " ").trim();
    if (term) q = q.or(`name.ilike.%${term}%,acronym.ilike.%${term}%`);
    return q;
  });

  return rows
    .map((c) => {
      const editions = c.conference_editions.filter((e) => e.deleted_at == null).sort((a, b) => b.year - a.year);
      return {
        id: c.id,
        name: c.name,
        acronym: c.acronym,
        isActive: c.is_active,
        themes: c.conference_themes.map((t) => t.themes?.name).filter((n): n is string => !!n),
        centers: codes(c.conference_center_interests),
        editionCount: editions.length,
        latestEdition: editions[0] ?? null,
      };
    })
    .filter((c) => !filters.center || c.centers.includes(filters.center));
}

export async function getConference(id: string) {
  const conference = await query((s) =>
    s
      .from("conferences")
      .select(
        "*, conference_themes(theme_id, themes(name)), conference_center_interests(center_id, relevance, notes, centers(code))",
      )
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
  );
  if (!conference) return null;

  const editions = await query((s) =>
    s
      .from("conference_editions")
      .select("*, source_evidence(id, url, source_type, verification_status, last_checked_at, verified_at)")
      .eq("conference_id", id)
      .is("deleted_at", null)
      .order("year", { ascending: false }),
  );
  if (editions.length === 0) return { conference, editions, deadlines: [], planning: [], outcomes: [] };
  const ids = editions.map((e) => e.id);

  const [deadlines, planning, outcomes] = await Promise.all([
    query((s) =>
      s
        .from("deadlines")
        .select("id, edition_id, due_date, verification_status, deadline_types(label), centers(code)")
        .in("edition_id", ids)
        .order("due_date"),
    ),
    query((s) =>
      s
        .from("planning_records")
        .select("id, edition_id, estimated_total, expected_attendees, planning_statuses(code, label), centers(code)")
        .in("edition_id", ids),
    ),
    query((s) =>
      s
        .from("outcome_reports")
        .select(
          "id, edition_id, overall_assessment, attend_again, centers(code), follow_up_actions(id, action, owner_name, due_date, status)",
        )
        .in("edition_id", ids)
        .order("created_at", { ascending: false }),
    ),
  ]);

  return { conference, editions, deadlines, planning, outcomes };
}

export async function getEdition(conferenceId: string, editionId: string) {
  return query((s) =>
    s
      .from("conference_editions")
      .select("*, conferences(id, name, acronym)")
      .eq("id", editionId)
      .eq("conference_id", conferenceId)
      .is("deleted_at", null)
      .maybeSingle(),
  );
}

export const listEditionOptions = cache(async () => {
  const rows = await query((s) =>
    s
      .from("conference_editions")
      .select("id, year, conferences!inner(name, acronym, deleted_at)")
      .is("deleted_at", null)
      .is("conferences.deleted_at", null),
  );
  return rows
    .map((e) => ({ value: e.id, label: editionName(e.conferences, e.year) }))
    .sort((a, b) => a.label.localeCompare(b.label));
});

const EDITION_JOIN = "conference_editions!inner(year, deleted_at, conferences!inner(id, name, acronym))";

// ---------------------------------------------------------------------------
// Deadlines, planning, outcomes
// ---------------------------------------------------------------------------

export async function listDeadlines({ upcomingOnly = false } = {}) {
  const rows = await query((s) => {
    let q = s
      .from("deadlines")
      .select(`id, due_date, verification_status, deadline_types(label), centers(code), ${EDITION_JOIN}`)
      .is("conference_editions.deleted_at", null)
      .order("due_date");
    if (upcomingOnly) q = q.gte("due_date", todayIso());
    return q;
  });
  return rows.map((d) => ({
    id: d.id,
    dueDate: d.due_date,
    type: d.deadline_types?.label ?? "Deadline",
    center: d.centers?.code ?? null,
    verification: d.verification_status,
    conferenceId: d.conference_editions.conferences.id,
    edition: editionName(d.conference_editions.conferences, d.conference_editions.year),
  }));
}

export async function listPlanningRecords() {
  const rows = await query((s) =>
    s
      .from("planning_records")
      .select(
        `id, registration_cost, airfare_mileage_cost, lodging_cost, other_cost, estimated_total, expected_attendees, funding_source, budget_period, planning_statuses(code, label), centers(code), ${EDITION_JOIN}`,
      )
      .is("conference_editions.deleted_at", null),
  );
  return rows
    .map((p) => ({
      id: p.id,
      center: p.centers?.code ?? "—",
      statusCode: p.planning_statuses?.code ?? "",
      status: p.planning_statuses?.label ?? "—",
      registration: p.registration_cost,
      travel: p.airfare_mileage_cost,
      lodging: p.lodging_cost,
      other: p.other_cost,
      total: p.estimated_total,
      attendees: p.expected_attendees,
      fundingSource: p.funding_source,
      period: p.budget_period,
      conferenceId: p.conference_editions.conferences.id,
      year: p.conference_editions.year,
      edition: editionName(p.conference_editions.conferences, p.conference_editions.year),
    }))
    .sort((a, b) => b.year - a.year || a.edition.localeCompare(b.edition));
}

export async function listOutcomeReports() {
  const rows = await query((s) =>
    s
      .from("outcome_reports")
      .select(`id, overall_assessment, attend_again, created_at, centers(code), ${EDITION_JOIN}`)
      .is("conference_editions.deleted_at", null)
      .order("created_at", { ascending: false }),
  );
  return rows.map((o) => ({
    id: o.id,
    center: o.centers?.code ?? null,
    assessment: o.overall_assessment,
    attendAgain: o.attend_again,
    conferenceId: o.conference_editions.conferences.id,
    edition: editionName(o.conference_editions.conferences, o.conference_editions.year),
  }));
}

export async function listFollowUps() {
  const rows = await query((s) =>
    s
      .from("follow_up_actions")
      .select(
        "id, action, owner_name, owner_id, created_by, due_date, status, outcome_reports!inner(submitted_by, conference_editions!inner(year, conferences!inner(id, name, acronym)))",
      )
      .order("due_date", { nullsFirst: false }),
  );
  return rows.map((f) => ({
    id: f.id,
    action: f.action,
    owner: f.owner_name,
    dueDate: f.due_date,
    status: f.status,
    edition: editionName(f.outcome_reports.conference_editions.conferences, f.outcome_reports.conference_editions.year),
    // Mirrors the update policy: contributors may change actions they own,
    // created, or that belong to their own outcome report.
    relatedUserIds: [f.owner_id, f.created_by, f.outcome_reports.submitted_by].filter((id) => id != null),
  }));
}

/** Admin-only under RLS; other roles get an empty list. */
export async function listReportSubscriptions() {
  return query((s) =>
    s
      .from("report_subscriptions")
      .select(
        "id, recipient_name, recipient_email, frequency, reporting_period_days, is_enabled, last_sent_at, next_send_at, centers(code)",
      )
      .order("created_at"),
  );
}

// ---------------------------------------------------------------------------
// Scheduled jobs (alerts, director report emails)
// ---------------------------------------------------------------------------

/** In-app alerts the daily scan raised, newest first. */
export async function listRecentAlerts(limit = 15) {
  return query((s) =>
    s
      .from("alert_events")
      .select("id, kind, title, detail, due_date, window_days, created_at, conference_id, centers(code)")
      .order("created_at", { ascending: false })
      .limit(limit),
  );
}

/** Admin-only under RLS. */
export async function listJobRuns(limit = 10) {
  return query((s) =>
    s
      .from("job_runs")
      .select("id, job, trigger, status, summary, error, started_at, finished_at")
      .order("started_at", { ascending: false })
      .limit(limit),
  );
}

/** Admin-only under RLS. */
export async function listEmailDeliveries(limit = 20) {
  return query((s) =>
    s
      .from("email_deliveries")
      .select("id, kind, recipient_email, subject, status, error, created_at")
      .order("created_at", { ascending: false })
      .limit(limit),
  );
}

// ---------------------------------------------------------------------------
// Review queue and dashboard
// ---------------------------------------------------------------------------

/** Pending intake submissions. Admins see all; contributors see their own. */
export async function listPendingSubmissions() {
  return query((s) =>
    s
      .from("intake_submissions")
      .select("id, kind, submitted_url, conference_name, notes, created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
  );
}

/** Pending intake submissions this user can see, for the sidebar badge. */
export async function countPendingSubmissions() {
  const supabase = await db();
  const { count, error } = await supabase
    .from("intake_submissions")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function getSubmission(id: string) {
  return query((s) =>
    s
      .from("intake_submissions")
      .select("id, kind, submitted_url, conference_name, notes, status")
      .eq("id", id)
      .maybeSingle(),
  );
}

const NEXT_ACTION: Partial<Record<InformationStatus, string>> = {
  needs_verification: "Review and verify information",
  partial: "Fill in missing information",
  not_yet_published: "Recheck official site later",
  not_researched: "Research this edition",
};

/** Editions whose information still needs a person, most urgent status first. */
export async function listEditionsNeedingAttention(limit = 20) {
  const order: InformationStatus[] = ["needs_verification", "partial", "not_researched", "not_yet_published"];
  // One query per status, so the limit applies after the priority order.
  const groups = await Promise.all(
    order.map((status) =>
      query((s) =>
        s
          .from("conference_editions")
          .select(
            "id, year, information_status, conferences!inner(id, name, acronym, deleted_at, conference_center_interests(centers(code)))",
          )
          .is("deleted_at", null)
          .is("conferences.deleted_at", null)
          .eq("information_status", status)
          .order("year", { ascending: false })
          .limit(limit),
      ),
    ),
  );
  return groups
    .flat()
    .slice(0, limit)
    .map((e) => ({
      id: e.id,
      conferenceId: e.conferences.id,
      label: editionName(e.conferences, e.year),
      centers: codes(e.conferences.conference_center_interests),
      status: e.information_status,
      nextAction: NEXT_ACTION[e.information_status] ?? "",
    }));
}

export async function getDashboardCounts() {
  const supabase = await db();
  const count = async (p: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
    const { count, error } = await p;
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  const [conferences, needsVerification, pendingSubmissions, upcomingDeadlines] = await Promise.all([
    count(
      supabase
        .from("conferences")
        .select("id", { count: "exact", head: true })
        .is("deleted_at", null)
        .eq("is_active", true),
    ),
    count(
      supabase
        .from("conference_editions")
        .select("id", { count: "exact", head: true })
        .is("deleted_at", null)
        .eq("information_status", "needs_verification"),
    ),
    count(supabase.from("intake_submissions").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("deadlines").select("id", { count: "exact", head: true }).gte("due_date", todayIso())),
  ]);
  return { conferences, needsVerification, pendingSubmissions, upcomingDeadlines };
}

// ---------------------------------------------------------------------------
// CSV export
// ---------------------------------------------------------------------------

/** One row per edition, for the manual CSV export. */
export async function listEditionExportRows() {
  const today = todayIso();
  const rows = await query((s) =>
    s
      .from("conference_editions")
      .select(
        "year, start_date, end_date, city, country, information_status, conferences!inner(name, acronym, deleted_at, conference_themes(themes(name)), conference_center_interests(centers(code))), planning_records(planning_statuses(label), centers(code)), deadlines(due_date, deadline_types(label))",
      )
      .is("deleted_at", null)
      .is("conferences.deleted_at", null)
      .order("year", { ascending: false }),
  );
  return rows.map((e) => {
    const next = e.deadlines
      .filter((d) => d.due_date >= today)
      .sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
    return {
      conference: e.conferences.name,
      acronym: e.conferences.acronym,
      centers: codes(e.conferences.conference_center_interests),
      themes: e.conferences.conference_themes.map((t) => t.themes?.name).filter((t): t is string => !!t),
      year: e.year,
      startDate: e.start_date,
      endDate: e.end_date,
      location: [e.city, e.country].filter(Boolean).join(", ") || null,
      informationStatus: e.information_status,
      planning: e.planning_records.map((p) => `${p.centers?.code ?? "?"}: ${p.planning_statuses?.label ?? "?"}`),
      nextDeadline: next ? `${next.deadline_types?.label ?? "Deadline"} ${next.due_date}` : null,
    };
  });
}
