import type { SupabaseClient } from "@supabase/supabase-js";
import { todayIso } from "./domain";
import type { MetricsInput } from "./metrics";
import type { Database } from "./supabase/database.types";

// Loads the rows the sponsor metrics need (FR-40). Takes the client so the
// metrics page (the viewer's session) and the director report job (service
// role) share one query.

type Db = SupabaseClient<Database>;
type Response = { data: unknown; error: { message: string } | null };

async function query<R extends Response>(supabase: Db, run: (s: Db) => PromiseLike<R>): Promise<Extract<R, { error: null }>["data"]> {
  const result = await run(supabase);
  if (result.error) throw new Error(result.error.message);
  return result.data as Extract<R, { error: null }>["data"];
}

function editionName(conference: { name: string; acronym: string | null } | null, year: number) {
  return `${conference?.acronym || conference?.name || "Unknown conference"} ${year}`;
}

function codes(rows: { centers: { code: string } | null }[]) {
  return rows.map((r) => r.centers?.code).filter((c): c is string => !!c);
}

/** Everything the metrics dashboard needs, shaped for computeMetrics (FR-40). */
export async function fetchMetricsInput(supabase: Db, today = todayIso()): Promise<MetricsInput> {
  const [editions, deadlines, papers, planning, funding, participation, activities, outcomes] = await Promise.all([
    query(supabase, (s) =>
      s
        .from("conference_editions")
        .select("id, year, start_date, conferences!inner(name, acronym, status, deleted_at, conference_center_interests(centers(code)))")
        .is("deleted_at", null)
        .is("conferences.deleted_at", null),
    ),
    query(supabase, (s) =>
      s
        .from("deadlines")
        .select("due_date, centers(code), conference_editions!inner(deleted_at, conferences!inner(conference_center_interests(centers(code))))")
        .is("conference_editions.deleted_at", null)
        .gte("due_date", today),
    ),
    query(supabase, (s) =>
      s.from("papers").select("id, edition_id, status, submitted_on, themes(name), paper_centers(centers(code)), conference_editions!inner(year)"),
    ),
    query(supabase, (s) =>
      s
        .from("planning_records")
        .select("edition_id, estimated_total_usd, actual_total_usd, funding_source_id, planning_statuses(code), centers(code), conference_editions!inner(year, deleted_at)")
        .is("conference_editions.deleted_at", null),
    ),
    query(supabase, (s) => s.from("funding_sources").select("id, name, limit_amount").eq("is_active", true).order("name")),
    query(supabase, (s) =>
      s.from("participation_requests").select("person_id, edition_id, member_type, status, centers(code), conference_editions!inner(year)"),
    ),
    query(supabase, (s) =>
      s.from("joint_activities").select("edition_id, status, joint_activity_centers(centers(code)), conference_editions(year)"),
    ),
    query(supabase, (s) =>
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
