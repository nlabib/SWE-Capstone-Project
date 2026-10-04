import "server-only";
import * as demo from "./demo-data";
import type { Conference, ConferenceEdition, Deadline } from "./domain";

// Read layer for the pages. Everything here returns demo data until the
// database schema lands; then each function swaps to a Supabase query
// (createClient from @/lib/supabase/server) with the same return type, and the
// pages don't change.

/** True while pages are backed by demo data rather than Supabase. */
export const USING_DEMO_DATA = true;

export interface ConferenceSummary extends Conference {
  editionCount: number;
  latestEdition: ConferenceEdition | null;
}

export interface DeadlineRow extends Deadline {
  conferenceId: string;
  conferenceName: string;
  editionYear: number;
}

export async function listConferences(): Promise<ConferenceSummary[]> {
  return demo.conferences.map((c) => {
    const eds = demo.editions
      .filter((e) => e.conferenceId === c.id)
      .sort((a, b) => b.year - a.year);
    return { ...c, editionCount: eds.length, latestEdition: eds[0] ?? null };
  });
}

export async function getConference(id: string) {
  const conference = demo.conferences.find((c) => c.id === id);
  if (!conference) return null;
  const editions = demo.editions
    .filter((e) => e.conferenceId === id)
    .sort((a, b) => b.year - a.year);
  const editionIds = new Set(editions.map((e) => e.id));
  return {
    conference,
    editions,
    deadlines: demo.deadlines.filter((d) => editionIds.has(d.editionId)),
    planning: demo.planningRecords.filter((p) => editionIds.has(p.editionId)),
    followUps: demo.followUps.filter((f) => editionIds.has(f.editionId)),
  };
}

function editionLabel(editionId: string) {
  const edition = demo.editions.find((e) => e.id === editionId);
  const conference = demo.conferences.find((c) => c.id === edition?.conferenceId);
  return {
    conferenceId: conference?.id ?? "",
    conferenceName: conference?.acronym ?? conference?.name ?? "Unknown conference",
    editionYear: edition?.year ?? 0,
  };
}

export async function listEditionOptions() {
  return demo.editions.map((e) => {
    const { conferenceName } = editionLabel(e.id);
    return { id: e.id, label: `${conferenceName} ${e.year}` };
  });
}

export async function listUpcomingDeadlines(): Promise<DeadlineRow[]> {
  return demo.deadlines
    .map((d) => ({ ...d, ...editionLabel(d.editionId) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function listPlanningRecords() {
  return demo.planningRecords.map((p) => ({ ...p, ...editionLabel(p.editionId) }));
}

export async function listFollowUps() {
  return demo.followUps.map((f) => ({ ...f, ...editionLabel(f.editionId) }));
}

export async function listReportSubscriptions() {
  return demo.reportSubscriptions;
}

export async function listActionQueue() {
  return demo.actionQueue;
}

export async function listReviewQueue() {
  return demo.editions
    .filter((e) => e.informationStatus === "Needs Verification")
    .map((e) => ({ ...e, ...editionLabel(e.id) }));
}

/** One row per edition, for CSV export and director reports. */
export async function listEditionExportRows() {
  const today = new Date().toISOString().slice(0, 10);
  return demo.editions.map((e) => {
    const conference = demo.conferences.find((c) => c.id === e.conferenceId);
    const plans = demo.planningRecords.filter((p) => p.editionId === e.id);
    const next = demo.deadlines
      .filter((d) => d.editionId === e.id && d.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    return {
      conference: conference?.name ?? "",
      acronym: conference?.acronym ?? null,
      centers: conference?.centers ?? "CCSE",
      themes: conference?.themes ?? [],
      year: e.year,
      startDate: e.startDate,
      location: e.location,
      informationStatus: e.informationStatus,
      planningStatus: plans.map((p) => `${p.center}: ${p.status}`).join("; ") || null,
      nextDeadline: next ? `${next.type} ${next.date}` : null,
      nextDeadlineDate: next?.date ?? null,
    };
  });
}
