"use server";

import { requireUser } from "@/lib/auth/session";
import { listConferences } from "@/lib/data";

export interface QuickSearchHit {
  id: string;
  name: string;
  acronym: string | null;
  latestYear: number | null;
}

/** Conferences whose name or acronym matches, for the Ctrl+K quick search. */
export async function quickSearchConferences(term: string): Promise<QuickSearchHit[]> {
  await requireUser();
  const q = term.trim().slice(0, 80);
  if (q.length < 2) return [];
  try {
    const rows = await listConferences({ q });
    return rows.slice(0, 6).map((c) => ({
      id: c.id,
      name: c.name,
      acronym: c.acronym,
      latestYear: c.latestEdition?.year ?? null,
    }));
  } catch {
    // Search is a shortcut; a failed lookup just shows page results.
    return [];
  }
}
