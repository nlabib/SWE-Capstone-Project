import { fetchConferencePage } from "@/lib/intake/fetch";
import { DisabledAi } from "@/lib/intake/ai";
import { pullCandidates } from "@/lib/intake/pipeline";
import type { Db } from "./alerts";
import { fetchAll } from "./paged";
import { addDays } from "./schedule";

// Scheduled recheck of known conference sites (FR-05, SCRUM-41). Each run
// pulls the official website of the conferences checked longest ago through
// the same intake pipeline a reviewer uses. Anything new on the page becomes
// a pending submission in the Discover review queue; nothing is written to
// the catalog until a reviewer approves it. A check that finds nothing new,
// or can't load the site, is closed straight away and kept as the record of
// when the site was last checked.

/** Marks submissions this job created, on Discover and the conference page. */
export const RECHECK_NOTE = "Automatic recheck of the official website.";

/** A conference is checked again once its last check is this old. */
export const RECHECK_AFTER_DAYS = 30;

/** Sites checked per run, and how many at once. Vercel stops the run at 60s. */
const PER_RUN = 12;
const PARALLEL = 3;
const TIME_BUDGET_MS = 40_000;

export interface RecheckCandidate {
  id: string;
  name: string;
  website: string;
}

/**
 * Which conferences are due, oldest check first (never-checked ones lead).
 * A conference with a submission still waiting for review is left alone so
 * reviewers aren't handed the same changes twice.
 */
export function pickDue(
  conferences: { id: string; name: string; official_website: string | null }[],
  submissions: { conference_id: string | null; status: string; created_at: string }[],
  today: string,
  limit = PER_RUN,
): RecheckCandidate[] {
  const cutoff = addDays(today, -RECHECK_AFTER_DAYS);
  const last = new Map<string, string>();
  const waiting = new Set<string>();
  for (const s of submissions) {
    if (!s.conference_id) continue;
    if (s.status === "pending") waiting.add(s.conference_id);
    const prev = last.get(s.conference_id);
    if (!prev || s.created_at > prev) last.set(s.conference_id, s.created_at);
  }
  return conferences
    .filter((c) => c.official_website?.trim() && !waiting.has(c.id) && (last.get(c.id) ?? "").slice(0, 10) < cutoff)
    .sort((a, b) => (last.get(a.id) ?? "").localeCompare(last.get(b.id) ?? "") || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((c) => ({ id: c.id, name: c.name, website: c.official_website!.trim() }));
}

export interface RecheckSummary {
  due: number;
  checked: number;
  withChanges: number;
  unchanged: number;
  failed: number;
  /** Due but left for the next run because time ran out. */
  deferred: number;
  failures: { conference: string; error: string }[];
}

export async function runSiteRecheck(
  db: Db,
  { now = new Date(), fetchPage = fetchConferencePage }: { now?: Date; fetchPage?: typeof fetchConferencePage } = {},
): Promise<RecheckSummary> {
  const today = now.toISOString().slice(0, 10);
  const [conferences, submissions] = await Promise.all([
    fetchAll((from, to) =>
      db
        .from("conferences")
        .select("id, name, official_website")
        .is("deleted_at", null)
        .eq("is_active", true)
        .neq("status", "blacklisted")
        .not("official_website", "is", null)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      db
        .from("intake_submissions")
        .select("conference_id, status, created_at")
        .not("conference_id", "is", null)
        .order("id")
        .range(from, to),
    ),
  ]);

  const due = pickDue(conferences, submissions, today);
  const summary: RecheckSummary = { due: due.length, checked: 0, withChanges: 0, unchanged: 0, failed: 0, deferred: 0, failures: [] };
  const started = Date.now();
  const queue = [...due];

  const close = async (id: string, note: string) => {
    const { error } = await db
      .from("intake_submissions")
      .update({ status: "superseded", reviewed_at: new Date().toISOString(), review_notes: note })
      .eq("id", id);
    if (error) throw new Error(error.message);
  };

  const checkOne = async (c: RecheckCandidate) => {
    const { data: sub, error } = await db
      .from("intake_submissions")
      .insert({ kind: "known_conference", submitted_url: c.website, conference_id: c.id, notes: RECHECK_NOTE })
      .select("id")
      .single();
    if (error || !sub) throw new Error(error?.message ?? "Couldn't record the recheck.");
    summary.checked++;
    try {
      // Rules only: the daily sweep covers the whole catalog, so it doesn't
      // spend AI calls. A reviewer's "Pull again" uses AI when configured.
      const result = await pullCandidates(db, sub.id, fetchPage, new DisabledAi());
      if (result.found > 0) {
        summary.withChanges++;
      } else {
        summary.unchanged++;
        await close(sub.id, `Checked automatically: the site matches the catalog (${result.unchanged} values compared).`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      summary.failed++;
      if (summary.failures.length < 5) summary.failures.push({ conference: c.name, error: message });
      await close(sub.id, `Automatic recheck couldn't read the site: ${message}`);
    }
  };

  const worker = async () => {
    while (queue.length) {
      if (Date.now() - started > TIME_BUDGET_MS) return;
      await checkOne(queue.shift()!);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  summary.deferred = queue.length;
  return summary;
}
