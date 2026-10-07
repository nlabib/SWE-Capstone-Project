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
      .select("*, source_evidence(id, url, title, source_type, verification_status, last_checked_at, verified_at, profiles!source_evidence_verified_by_fkey(full_name, email))")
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
        .select("id, edition_id, due_date, deadline_type, verification_status, deadline_types(label), centers(code)")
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
        `id, registration_cost, airfare_mileage_cost, lodging_cost, other_cost, visa_cost, local_transport_cost, publication_cost, discount_amount, discount_note, funding_amount, gross_total, estimated_total, estimated_total_usd, actual_total, actual_total_usd, currency, exchange_rate, reimbursement_status, expected_attendees, funding_source, funding_sources(name), budget_period, planning_statuses(code, label), centers(code), ${EDITION_JOIN}`,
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
      visa: p.visa_cost,
      localTransport: p.local_transport_cost,
      publication: p.publication_cost,
      discount: p.discount_amount,
      discountNote: p.discount_note,
      funding: p.funding_amount,
      gross: p.gross_total,
      total: p.estimated_total,
      totalUsd: p.estimated_total_usd,
      actual: p.actual_total,
      actualUsd: p.actual_total_usd,
      currency: p.currency,
      reimbursement: p.reimbursement_status,
      attendees: p.expected_attendees,
      fundingSource: p.funding_sources?.name ?? p.funding_source,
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
      .select("id, kind, submitted_url, conference_name, notes, created_at, extraction_suggestions(count)")
      .eq("status", "pending")
      .eq("extraction_suggestions.status", "pending")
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

/** A submission with its pending candidate values and where they came from (SCRUM-42). */
export async function getSubmissionReview(id: string) {
  const submission = await query((s) =>
    s
      .from("intake_submissions")
      .select(
        "id, kind, status, submitted_url, conference_name, notes, created_at, conference_id, edition_id, conferences(id, name, acronym), conference_editions(id, year)",
      )
      .eq("id", id)
      .maybeSingle(),
  );
  if (!submission) return null;
  const suggestions = await query((s) =>
    s
      .from("extraction_suggestions")
      .select("id, target_table, field_name, current_value, proposed_value, method, confidence, source_evidence_id, created_at")
      .eq("submission_id", id)
      .eq("status", "pending")
      .order("created_at"),
  );
  const sourceIds = [...new Set(suggestions.map((x) => x.source_evidence_id).filter((x): x is string => !!x))];
  const sources = sourceIds.length
    ? await query((s) =>
        s
          .from("source_evidence")
          .select("id, url, title, source_type, verification_status, last_checked_at, verified_at, metadata")
          .in("id", sourceIds),
      )
    : [];
  return { submission, suggestions, source: sources[0] ?? null };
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

// ---------------------------------------------------------------------------
// SDS v3: sponsor business justification (search, quality, papers,
// participation, joint planning, budget, metrics, calendar)
// ---------------------------------------------------------------------------

/** Lowest USD fee for an edition, falling back to its registration cost. */
function minFeeUsd(fees: { amount: number; currency: string }[], registration: number | null) {
  const usd = fees.filter((f) => f.currency === "USD").map((f) => f.amount);
  return usd.length ? Math.min(...usd) : registration;
}

/** Every conference with what the advanced search filters on (FR-27). */
export async function listSearchableConferences(includeInactive = false) {
  const rows = await query((s) => {
    let q = s
      .from("conferences")
      .select(
        "id, name, acronym, description, keywords, status, quality_tier, is_active, conference_themes(theme_id, themes(name)), conference_center_interests(centers(code)), conference_editions(id, year, start_date, end_date, city, country, format, indexing, indexing_verified, publication_type, eligibility, support_available, registration_cost, information_status, deleted_at, edition_fees(amount, currency), deadlines(due_date, deadline_type))",
      )
      .is("deleted_at", null)
      .order("name");
    if (!includeInactive) q = q.eq("is_active", true);
    return q;
  });
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    acronym: c.acronym,
    description: c.description,
    keywords: c.keywords,
    status: c.status,
    qualityTier: c.quality_tier,
    isActive: c.is_active,
    themeIds: c.conference_themes.map((t) => t.theme_id),
    themes: c.conference_themes.map((t) => t.themes?.name).filter((n): n is string => !!n),
    centers: codes(c.conference_center_interests),
    editions: c.conference_editions
      .filter((e) => e.deleted_at == null)
      .map((e) => ({
        id: e.id,
        year: e.year,
        startDate: e.start_date,
        endDate: e.end_date,
        city: e.city,
        country: e.country,
        format: e.format,
        indexing: e.indexing,
        indexingVerified: e.indexing_verified,
        publicationType: e.publication_type,
        eligibility: e.eligibility,
        supportAvailable: e.support_available,
        minFee: minFeeUsd(e.edition_fees, e.registration_cost),
        informationStatus: e.information_status,
        deadlines: e.deadlines.map((d) => ({ type: d.deadline_type, date: d.due_date })),
      })),
  }));
}

/** v3 extras for the conference page: fees, quality check, papers, people going. */
export async function getConferenceExtras(conferenceId: string, editionIds: string[]) {
  const [check, fees, papers, participation, activities] = await Promise.all([
    query((s) =>
      s
        .from("conference_quality_checks")
        .select("*, profiles:reviewed_by(full_name, email)")
        .eq("conference_id", conferenceId)
        .maybeSingle(),
    ),
    editionIds.length
      ? query((s) =>
          s
            .from("edition_fees")
            .select("id, edition_id, category, is_early_bird, amount, currency, notes")
            .in("edition_id", editionIds)
            .order("category"),
        )
      : Promise.resolve([]),
    editionIds.length
      ? query((s) =>
          s
            .from("papers")
            .select("id, edition_id, title, status, authors, paper_centers(centers(code))")
            .in("edition_id", editionIds)
            .order("created_at"),
        )
      : Promise.resolve([]),
    editionIds.length
      ? query((s) =>
          s
            .from("participation_requests")
            .select(
              "id, edition_id, person_id, status, member_type, event_role, shares_travel, shares_lodging, centers(code), profiles:person_id(full_name, email)",
            )
            .in("edition_id", editionIds),
        )
      : Promise.resolve([]),
    editionIds.length
      ? query((s) =>
          s.from("joint_activities").select("id, edition_id, kind, title, status").in("edition_id", editionIds),
        )
      : Promise.resolve([]),
  ]);
  return { check, fees, papers, participation, activities };
}

export const listProfilesForPicking = cache(() =>
  query((s) =>
    s
      .from("profiles")
      .select("id, full_name, email, role, member_type, research_interests, centers(code)")
      .eq("is_active", true)
      .order("full_name"),
  ),
);

export function personName(p: { full_name: string | null; email: string | null } | null) {
  return p?.full_name || p?.email || "Unknown person";
}

export async function listPapers() {
  const rows = await query((s) =>
    s
      .from("papers")
      .select(
        `id, title, abstract, authors, status, submitted_on, decision_on, presented_on, published_on, indexed_on, indexed_in, lead_author_id, created_by, theme_id, themes(name), paper_centers(center_id, centers(code)), profiles:lead_author_id(full_name, email), ${EDITION_JOIN}`,
      )
      .is("conference_editions.deleted_at", null)
      .order("created_at", { ascending: false }),
  );
  return rows.map((p) => ({
    id: p.id,
    title: p.title,
    authors: p.authors,
    status: p.status,
    milestones: {
      submitted: p.submitted_on,
      decision: p.decision_on,
      presented: p.presented_on,
      published: p.published_on,
      indexed: p.indexed_on,
    },
    indexedIn: p.indexed_in,
    area: p.themes?.name ?? null,
    centers: codes(p.paper_centers),
    leadAuthor: p.profiles ? personName(p.profiles) : null,
    editorIds: [p.lead_author_id, p.created_by].filter((id) => id != null),
    conferenceId: p.conference_editions.conferences.id,
    year: p.conference_editions.year,
    edition: editionName(p.conference_editions.conferences, p.conference_editions.year),
  }));
}

export async function listParticipationRequests() {
  const rows = await query((s) =>
    s
      .from("participation_requests")
      .select(
        `id, edition_id, person_id, supervisor_id, status, member_type, event_role, shares_travel, shares_lodging, estimated_cost, notes, supervisor_note, decision_note, created_at, centers(code), papers(title), person:profiles!participation_requests_person_id_fkey(full_name, email), supervisor:profiles!participation_requests_supervisor_id_fkey(full_name, email), conference_editions!inner(year, start_date, deleted_at, conferences!inner(id, name, acronym))`,
      )
      .is("conference_editions.deleted_at", null)
      .order("created_at", { ascending: false }),
  );
  return rows.map((r) => ({
    id: r.id,
    editionId: r.edition_id,
    personId: r.person_id,
    supervisorId: r.supervisor_id,
    person: personName(r.person),
    supervisor: r.supervisor ? personName(r.supervisor) : null,
    status: r.status,
    memberType: r.member_type,
    eventRole: r.event_role,
    center: r.centers?.code ?? "—",
    paper: r.papers?.title ?? null,
    sharesTravel: r.shares_travel,
    sharesLodging: r.shares_lodging,
    estimatedCost: r.estimated_cost,
    notes: r.notes,
    supervisorNote: r.supervisor_note,
    decisionNote: r.decision_note,
    conferenceId: r.conference_editions.conferences.id,
    startDate: r.conference_editions.start_date,
    year: r.conference_editions.year,
    edition: editionName(r.conference_editions.conferences, r.conference_editions.year),
  }));
}

export async function listJointActivities() {
  const rows = await query((s) =>
    s
      .from("joint_activities")
      .select(
        "id, kind, title, status, notes, created_at, joint_activity_centers(centers(code)), conference_editions(year, conferences(id, name, acronym))",
      )
      .order("created_at", { ascending: false }),
  );
  return rows.map((a) => ({
    id: a.id,
    kind: a.kind,
    title: a.title,
    status: a.status,
    notes: a.notes,
    centers: codes(a.joint_activity_centers),
    conferenceId: a.conference_editions?.conferences?.id ?? null,
    year: a.conference_editions?.year ?? null,
    edition: a.conference_editions ? editionName(a.conference_editions.conferences, a.conference_editions.year) : null,
  }));
}

export const listFundingSources = cache(() =>
  query((s) =>
    s
      .from("funding_sources")
      .select("id, name, kind, period, limit_amount, is_active, notes, centers(code)")
      .order("is_active", { ascending: false })
      .order("name"),
  ),
);

/** Calendar entries: deadlines and conference dates (FR-29). */
export async function listCalendarEntries() {
  const [deadlines, editions, mine] = await Promise.all([
    query((s) =>
      s
        .from("deadlines")
        .select(`id, edition_id, due_date, deadline_types(label), centers(code), ${EDITION_JOIN}`)
        .is("conference_editions.deleted_at", null),
    ),
    query((s) =>
      s
        .from("conference_editions")
        .select("id, year, start_date, end_date, city, country, edition_url, conferences!inner(id, name, acronym, deleted_at, conference_center_interests(centers(code)))")
        .is("deleted_at", null)
        .is("conferences.deleted_at", null)
        .not("start_date", "is", null),
    ),
    query((s) => s.from("participation_requests").select("edition_id, person_id, status")),
  ]);
  return { deadlines, editions, participation: mine };
}

/** Everything the metrics dashboard needs, shaped for computeMetrics (FR-40). */
export async function loadMetricsInput() {
  const [editions, deadlines, papers, planning, funding, participation, activities, outcomes] = await Promise.all([
    query((s) =>
      s
        .from("conference_editions")
        .select("id, year, start_date, conferences!inner(name, acronym, status, deleted_at, conference_center_interests(centers(code)))")
        .is("deleted_at", null)
        .is("conferences.deleted_at", null),
    ),
    query((s) =>
      s
        .from("deadlines")
        .select("due_date, centers(code), conference_editions!inner(deleted_at, conferences!inner(conference_center_interests(centers(code))))")
        .is("conference_editions.deleted_at", null)
        .gte("due_date", todayIso()),
    ),
    query((s) =>
      s.from("papers").select("id, edition_id, status, submitted_on, themes(name), paper_centers(centers(code)), conference_editions!inner(year)"),
    ),
    query((s) =>
      s
        .from("planning_records")
        .select("edition_id, estimated_total_usd, actual_total_usd, funding_source_id, planning_statuses(code), centers(code), conference_editions!inner(year, deleted_at)")
        .is("conference_editions.deleted_at", null),
    ),
    query((s) => s.from("funding_sources").select("id, name, limit_amount").eq("is_active", true).order("name")),
    query((s) =>
      s.from("participation_requests").select("person_id, edition_id, member_type, status, centers(code), conference_editions!inner(year)"),
    ),
    query((s) =>
      s.from("joint_activities").select("edition_id, status, joint_activity_centers(centers(code)), conference_editions(year)"),
    ),
    query((s) =>
      s
        .from("outcome_reports")
        .select("edition_id, research_leads, partnership_opportunities, student_opportunities, centers(code), conference_editions!inner(year)"),
    ),
  ]);
  const has = (v: string | null) => !!v?.trim();
  return {
    editions: editions.map((e) => ({
      id: e.id,
      label: editionName(e.conferences, e.year),
      year: e.year,
      startDate: e.start_date,
      blacklisted: e.conferences.status === "blacklisted",
      centers: codes(e.conferences.conference_center_interests),
    })),
    deadlines: deadlines.map((d) => ({
      dueDate: d.due_date,
      centers: d.centers ? [d.centers.code] : codes(d.conference_editions.conferences.conference_center_interests),
    })),
    papers: papers.map((p) => ({
      id: p.id,
      editionId: p.edition_id,
      year: p.conference_editions.year,
      status: p.status,
      submittedOn: p.submitted_on,
      area: p.themes?.name ?? null,
      centers: codes(p.paper_centers),
    })),
    planning: planning.map((p) => ({
      editionId: p.edition_id,
      year: p.conference_editions.year,
      center: p.centers?.code ?? "—",
      statusCode: p.planning_statuses?.code ?? "",
      estimatedUsd: p.estimated_total_usd,
      actualUsd: p.actual_total_usd,
      fundingSourceId: p.funding_source_id,
    })),
    fundingSources: funding.map((f) => ({ id: f.id, name: f.name, limit: f.limit_amount })),
    participation: participation.map((p) => ({
      personId: p.person_id,
      editionId: p.edition_id,
      year: p.conference_editions.year,
      center: p.centers?.code ?? "—",
      memberType: p.member_type,
      status: p.status,
    })),
    jointActivities: activities.map((a) => ({
      editionId: a.edition_id,
      year: a.conference_editions?.year ?? null,
      status: a.status,
      centers: codes(a.joint_activity_centers),
    })),
    outcomes: outcomes.map((o) => ({
      editionId: o.edition_id,
      year: o.conference_editions.year,
      center: o.centers?.code ?? null,
      researchLeads: has(o.research_leads),
      partnerships: has(o.partnership_opportunities),
      studentOpportunities: has(o.student_opportunities),
    })),
  };
}

/** Editions with requirements and best-known cost, for the cost comparison (FR-35). */
export async function listCostOptions() {
  const rows = await query((s) =>
    s
      .from("conference_editions")
      .select(
        "id, year, start_date, indexing, indexing_verified, eligibility, estimated_total_cost, registration_cost, edition_fees(amount, currency), planning_records(estimated_total_usd), conferences!inner(id, name, acronym, status, quality_tier, deleted_at, conference_themes(theme_id))",
      )
      .is("deleted_at", null)
      .is("conferences.deleted_at", null),
  );
  return rows.map((e) => {
    const planned = e.planning_records.map((p) => p.estimated_total_usd).filter((v): v is number => v != null && v > 0);
    const fee = minFeeUsd(e.edition_fees, e.registration_cost);
    const [costUsd, costSource] =
      planned.length > 0
        ? [Math.min(...planned), "planning" as const]
        : e.estimated_total_cost != null
          ? [e.estimated_total_cost, "edition" as const]
          : fee != null
            ? [fee, "fee" as const]
            : [null, null];
    return {
      editionId: e.id,
      conferenceId: e.conferences.id,
      label: editionName(e.conferences, e.year),
      startDate: e.start_date,
      blacklisted: e.conferences.status === "blacklisted",
      themeIds: e.conferences.conference_themes.map((t) => t.theme_id),
      qualityTier: e.conferences.quality_tier,
      indexing: e.indexing,
      indexingVerified: e.indexing_verified,
      eligibility: e.eligibility,
      costUsd,
      costSource,
    };
  });
}

export async function getMyProfile(userId: string) {
  return query((s) =>
    s.from("profiles").select("full_name, member_type, research_interests, centers(code)").eq("id", userId).maybeSingle(),
  );
}
