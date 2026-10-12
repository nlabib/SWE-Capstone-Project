import type { SupabaseClient } from "@supabase/supabase-js";
import { todayIso } from "./domain";
import { fetchAll } from "./jobs/paged";
import type { MetricsInput } from "./metrics";
import type { Database } from "./supabase/database.types";

// Loads the rows the sponsor metrics need (FR-40). Takes the client so the
// metrics page (the viewer's session) and the director report job (service
// role) share one query.

type Db = SupabaseClient<Database>;
function editionName(conference: { name: string; acronym: string | null } | null, year: number) {
  return `${conference?.acronym || conference?.name || "Unknown conference"} ${year}`;
}

function codes(rows: { centers: { code: string } | null }[]) {
  return rows.map((r) => r.centers?.code).filter((c): c is string => !!c);
}

/** Everything the metrics dashboard needs, shaped for computeMetrics (FR-40). */
export async function fetchMetricsInput(supabase: Db, today = todayIso()): Promise<MetricsInput> {
  // Every list is paged (PostgREST stops at 1,000 rows) and leaves out
  // soft-deleted conferences and editions, which admins and the report job
  // can still read.
  const [editions, deadlines, papers, planning, funding, participation, activities, outcomes] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("conference_editions")
        .select("id, year, start_date, conferences!inner(name, acronym, status, deleted_at, conference_center_interests(centers(code)))")
        .is("deleted_at", null)
        .is("conferences.deleted_at", null)
        .order("id")
        .range(from, to),
    ),
    // Done and rejected deadlines aren't upcoming work.
    fetchAll((from, to) =>
      supabase
        .from("deadlines")
        .select(
          "id, due_date, centers(code), conference_editions!inner(deleted_at, conferences!inner(deleted_at, conference_center_interests(centers(code))))",
        )
        .is("conference_editions.deleted_at", null)
        .is("conference_editions.conferences.deleted_at", null)
        .is("completed_at", null)
        .neq("verification_status", "rejected")
        .gte("due_date", today)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("papers")
        .select(
          "id, edition_id, status, submitted_on, themes(name), paper_centers(centers(code)), conference_editions!inner(year, deleted_at, conferences!inner(deleted_at))",
        )
        .is("conference_editions.deleted_at", null)
        .is("conference_editions.conferences.deleted_at", null)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("planning_records")
        .select(
          "id, edition_id, estimated_total_usd, actual_total_usd, funding_source_id, planning_statuses(code), centers(code), conference_editions!inner(year, deleted_at, conferences!inner(deleted_at))",
        )
        .is("conference_editions.deleted_at", null)
        .is("conference_editions.conferences.deleted_at", null)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase.from("funding_sources").select("id, name, limit_amount").eq("is_active", true).order("name").order("id").range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("participation_requests")
        .select(
          "id, person_id, edition_id, member_type, status, centers(code), conference_editions!inner(year, deleted_at, conferences!inner(deleted_at))",
        )
        .is("conference_editions.deleted_at", null)
        .is("conference_editions.conferences.deleted_at", null)
        .order("id")
        .range(from, to),
    ),
    // Activities may have no edition, so deleted editions are dropped below.
    fetchAll((from, to) =>
      supabase
        .from("joint_activities")
        .select("id, edition_id, status, joint_activity_centers(centers(code)), conference_editions(year, deleted_at, conferences(deleted_at))")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("outcome_reports")
        .select(
          "id, edition_id, research_leads, partnership_opportunities, student_opportunities, centers(code), conference_editions!inner(year, deleted_at, conferences!inner(deleted_at))",
        )
        .is("conference_editions.deleted_at", null)
        .is("conference_editions.conferences.deleted_at", null)
        .order("id")
        .range(from, to),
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
    jointActivities: activities
      .filter((a) => !a.edition_id || (a.conference_editions && !a.conference_editions.deleted_at && !a.conference_editions.conferences?.deleted_at))
      .map((a) => ({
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
