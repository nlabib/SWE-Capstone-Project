import type { createClient } from "@/lib/supabase/server";
import type { Json, TablesInsert, TablesUpdate } from "@/lib/supabase/database.types";
import { AI_NEEDS_KEY, aiCandidates, aiExtractorFromEnv, missingFields, type AiExtractor } from "./ai.ts";
import { extractConferenceInfo, pageText, type Candidate } from "./extract.ts";
import { fetchConferencePage, FetchRefused } from "./fetch.ts";
import { dbMessage } from "../forms.ts";
import { pickByWebsite } from "./domain-match.ts";
import { escapeLike } from "../like.ts";
import { fieldDef, InvalidValue, parseReviewedValue, sameValue, writeCheck } from "./review.ts";

// The known-conference intake workflow from SDS 4.4 (SCRUM-35/42/44):
// pull a page into reviewable suggestions, then apply only what a reviewer
// accepts. Runs with the reviewer's own session, so RLS still applies.

type Supabase = Awaited<ReturnType<typeof createClient>>;
export class IntakeProblem extends Error {}

function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

type Response = { data: unknown; error: { message: string } | null };

/** A query's data, or throw its error. */
// Database refusals (a duplicate name, a date check) come back to the reviewer
// as a message instead of an error page.
function must<R extends Response>(r: R): Extract<R, { error: null }>["data"] {
  if (r.error) throw new IntakeProblem(dbMessage(r.error));
  return r.data as Extract<R, { error: null }>["data"];
}

/** Find the catalog conference a page belongs to: by website, acronym, then name. */
async function matchConference(supabase: Supabase, url: string, candidates: Candidate[], nameHint: string | null) {
  const domain = hostOf(url);
  const onHost = must(
    await supabase
      .from("conferences")
      .select("id, official_website")
      .eq("official_domain", domain)
      .is("deleted_at", null)
      .limit(50),
  );
  // The host alone isn't proof: conf.researchr.org, eventbrite and campus
  // event pages host many unrelated conferences (ICSE 2027 matched CASCON).
  const byWebsite = pickByWebsite(url, onHost);
  if (byWebsite) return byWebsite;
  const acronym = candidates.find((c) => c.target === "conferences" && c.field === "acronym")?.value;
  if (typeof acronym === "string") {
    const r = must(await supabase.from("conferences").select("id").ilike("acronym", escapeLike(acronym)).is("deleted_at", null).limit(2));
    if (r.length === 1) return r[0].id;
  }
  const name = nameHint ?? candidates.find((c) => c.target === "conferences" && c.field === "name")?.value;
  if (typeof name === "string") {
    const r = must(await supabase.from("conferences").select("id").ilike("name", escapeLike(name)).is("deleted_at", null).limit(2));
    if (r.length === 1) return r[0].id;
  }
  return null;
}

export type AiOutcome = { status: "used"; found: number } | { status: "skipped" | "failed"; message: string };

/**
 * Fetch the submission's page and store what was found as pending
 * suggestions. Fields the rules miss go to the AI extractor when one is
 * configured; its answers are stored as separate, unverified suggestions.
 */
export async function pullCandidates(
  supabase: Supabase,
  submissionId: string,
  fetchPage = fetchConferencePage,
  ai: AiExtractor = aiExtractorFromEnv(),
) {
  const submission = must(
    await supabase
      .from("intake_submissions")
      .select("id, status, submitted_url, conference_name, conference_id")
      .eq("id", submissionId)
      .maybeSingle(),
  );
  if (!submission) throw new IntakeProblem("That submission no longer exists.");
  if (submission.status !== "pending") throw new IntakeProblem("That submission has already been reviewed.");

  // A name-only submission can still be checked if it names a known conference.
  let url = submission.submitted_url;
  let conferenceId = submission.conference_id;
  if (!url && submission.conference_name) {
    const named = must(
      await supabase
        .from("conferences")
        .select("id, official_website")
        .or(`name.ilike.${JSON.stringify(escapeLike(submission.conference_name))},acronym.ilike.${JSON.stringify(escapeLike(submission.conference_name))}`)
        .is("deleted_at", null)
        .limit(2),
    );
    if (named.length === 1) {
      conferenceId = named[0].id;
      url = named[0].official_website;
    }
  }
  if (!url) {
    throw new IntakeProblem(
      "There's no web address to check. Matching conferences need an official website in the catalog; otherwise add the details by hand.",
    );
  }

  let page;
  try {
    page = await fetchPage(url);
  } catch (err) {
    if (err instanceof FetchRefused) throw new IntakeProblem(err.message);
    throw err;
  }
  const extraction = extractConferenceInfo(page.html, page.url);
  const activeTypes = must(await supabase.from("deadline_types").select("code, label").eq("is_active", true));
  const activeCodes = new Set(activeTypes.map((t) => t.code));

  let aiOutcome: AiOutcome;
  let aiFound: Candidate[] = [];
  if (!ai.configured) {
    aiOutcome = { status: "skipped", message: AI_NEEDS_KEY };
  } else {
    const request = {
      url: page.url,
      title: extraction.title,
      text: pageText(page.html),
      fields: missingFields(extraction.candidates, activeTypes),
      today: new Date().toISOString().slice(0, 10),
    };
    const r = request.fields.length ? await ai.extract(request) : { status: "ok" as const, answers: [] };
    if (r.status === "ok") {
      aiFound = aiCandidates(r.answers, request);
      aiOutcome = { status: "used", found: aiFound.length };
    } else {
      aiOutcome = { status: r.status, message: r.status === "skipped" ? r.reason : r.error };
    }
  }
  const aiKeys = new Set(aiFound.map((c) => `${c.target}.${c.field}`));
  const candidates = [...extraction.candidates, ...aiFound];

  // Which conference and edition the page is about comes from the rules
  // only: an unreviewed AI value must not pick the records a reviewer then
  // updates.
  conferenceId ??= await matchConference(supabase, page.url, extraction.candidates, submission.conference_name);
  const conference = conferenceId
    ? must(await supabase.from("conferences").select("*").eq("id", conferenceId).maybeSingle())
    : null;
  const year = extraction.candidates.find((c) => c.target === "conference_editions" && c.field === "year")?.value;
  const edition =
    conference && typeof year === "number"
      ? must(
          await supabase
            .from("conference_editions")
            .select("*")
            .eq("conference_id", conference.id)
            .eq("year", year)
            .is("deleted_at", null)
            .maybeSingle(),
        )
      : null;
  const existingDeadlines = edition
    ? must(await supabase.from("deadlines").select("deadline_type, due_date").eq("edition_id", edition.id).is("center_id", null))
    : [];

  const evidence = Object.fromEntries(candidates.map((c) => [`${c.target}.${c.field}`, c.evidence]));
  const source = must(
    await supabase
      .from("source_evidence")
      .insert({
        // Linked to the catalog only when a reviewer approves, so unreviewed
        // checks don't show up as sources on catalog records.
        url: page.url,
        source_type: "official",
        title: extraction.title,
        last_checked_at: new Date().toISOString(),
        verification_status: "unverified",
        metadata: {
          submission_id: submission.id,
          submitted_url: url,
          http_status: page.status,
          content_type: page.contentType,
          redirects: page.redirects,
          truncated: page.truncated,
          json_ld_types: extraction.jsonLdTypes,
          evidence,
          ai: aiOutcome.status === "skipped" ? null : { provider: ai.provider, ...aiOutcome },
        },
      })
      .select("id")
      .single(),
  );

  // Re-pulling replaces earlier unreviewed suggestions instead of piling up.
  must(
    await supabase
      .from("extraction_suggestions")
      .update({ status: "superseded" })
      .eq("submission_id", submission.id)
      .eq("status", "pending"),
  );

  let unchanged = 0;
  const rows: TablesInsert<"extraction_suggestions">[] = [];
  for (const c of candidates) {
    if (c.target === "deadlines" && !activeCodes.has(c.field)) continue;
    const current =
      c.target === "conferences"
        ? (conference as Record<string, unknown> | null)?.[c.field]
        : c.target === "conference_editions"
          ? (edition as Record<string, unknown> | null)?.[c.field]
          : existingDeadlines.find((d) => d.deadline_type === c.field)?.due_date;
    if (current != null && sameValue(current, c.value)) {
      unchanged++;
      continue;
    }
    rows.push({
      submission_id: submission.id,
      conference_id: conference?.id ?? null,
      edition_id: edition?.id ?? null,
      target_table: c.target,
      field_name: c.field,
      current_value: (current ?? null) as Json,
      proposed_value: c.value,
      method: aiKeys.has(`${c.target}.${c.field}`) ? "ai" : "structured",
      confidence: c.confidence,
      source_evidence_id: source.id,
    });
  }
  if (rows.length) must(await supabase.from("extraction_suggestions").insert(rows));
  must(
    await supabase
      .from("intake_submissions")
      .update({ conference_id: conference?.id ?? null, edition_id: edition?.id ?? null })
      .eq("id", submission.id),
  );

  return { found: rows.length, unchanged, host: hostOf(page.url), matched: conference?.name ?? null, sourceId: source.id, ai: aiOutcome };
}

export type ApproveInput = {
  accepted: Set<string>;
  values: Map<string, string>;
  informationStatus: TablesInsert<"conference_editions">["information_status"] | null;
  /** Typed by the reviewer when the page gave no year to accept. */
  year?: number | null;
  reviewerId: string;
};

/**
 * Apply the accepted suggestions. Nothing is written if any accepted value is
 * invalid or would overwrite a record that changed after extraction.
 */
export async function approveCandidates(supabase: Supabase, submissionId: string, input: ApproveInput) {
  const submission = must(
    await supabase
      .from("intake_submissions")
      .select("id, status, submitted_url, conference_id, edition_id")
      .eq("id", submissionId)
      .maybeSingle(),
  );
  if (!submission) throw new IntakeProblem("That submission no longer exists.");
  if (submission.status !== "pending") throw new IntakeProblem("That submission has already been reviewed.");
  const suggestions = must(
    await supabase.from("extraction_suggestions").select("*").eq("submission_id", submissionId).eq("status", "pending"),
  );
  if (suggestions.length === 0) throw new IntakeProblem("There are no extracted values to approve. Pull the page first.");
  const typeLabels = new Map(must(await supabase.from("deadline_types").select("code, label")).map((t) => [t.code, t.label]));

  // 1. Validate the reviewer's values.
  const chosen = new Map<string, string | number | null>();
  for (const s of suggestions) {
    if (!input.accepted.has(s.id)) continue;
    const def = fieldDef(s.target_table, s.field_name, typeLabels.get(s.field_name));
    if (!def) continue;
    try {
      chosen.set(s.id, parseReviewedValue(def, input.values.get(s.id) ?? String(s.proposed_value ?? "")));
    } catch (e) {
      if (e instanceof InvalidValue) throw new IntakeProblem(e.message);
      throw e;
    }
  }
  const accepted = suggestions.filter((s) => chosen.has(s.id) && chosen.get(s.id) != null);
  const of = (table: string) => accepted.filter((s) => s.target_table === table);
  const label = (s: (typeof suggestions)[number]) =>
    fieldDef(s.target_table, s.field_name, typeLabels.get(s.field_name))?.label ?? s.field_name;

  // 2. Work out the records, and refuse stale overwrites before writing anything.
  const conference = submission.conference_id
    ? must(await supabase.from("conferences").select("*").eq("id", submission.conference_id).maybeSingle())
    : null;
  const yearSuggestion = suggestions.find((s) => s.target_table === "conference_editions" && s.field_name === "year");
  const chosenYear = yearSuggestion ? chosen.get(yearSuggestion.id) : undefined;
  const editionYear =
    (typeof chosenYear === "number" ? chosenYear : null) ??
    input.year ??
    (submission.edition_id
      ? must(await supabase.from("conference_editions").select("year").eq("id", submission.edition_id).single()).year
      : null);
  const edition =
    conference && editionYear
      ? must(
          await supabase
            .from("conference_editions")
            .select("*")
            .eq("conference_id", conference.id)
            .eq("year", editionYear)
            .is("deleted_at", null)
            .maybeSingle(),
        )
      : null;
  const deadlines = edition
    ? must(await supabase.from("deadlines").select("id, deadline_type, due_date").eq("edition_id", edition.id).is("center_id", null))
    : [];

  const stale: string[] = [];
  const check = (s: (typeof suggestions)[number], now: unknown) => {
    if (writeCheck({ accepted: true, currentAtExtraction: s.current_value, currentNow: now, writing: chosen.get(s.id) }) === "stale") {
      stale.push(label(s));
    }
  };
  for (const s of of("conferences")) check(s, (conference as Record<string, unknown> | null)?.[s.field_name]);
  for (const s of of("conference_editions")) check(s, (edition as Record<string, unknown> | null)?.[s.field_name]);
  for (const s of of("deadlines")) check(s, deadlines.find((d) => d.deadline_type === s.field_name)?.due_date);
  if (stale.length) {
    throw new IntakeProblem(
      `The catalog changed after this page was checked (${stale.join(", ")}). Pull the page again so you're comparing against current values.`,
    );
  }

  // A status alone only matters for an edition that exists; conference-only
  // values (a description, say) don't need a year.
  const needsEdition =
    of("conference_editions").length > 0 || of("deadlines").length > 0 || (input.informationStatus != null && edition != null);
  if (needsEdition && !editionYear) throw new IntakeProblem("Accept or enter the edition's year so the right edition is created or updated.");

  // 3. Write: conference, edition, deadlines, provenance, review state.
  const confValues = Object.fromEntries(of("conferences").map((s) => [s.field_name, chosen.get(s.id)]));
  let conferenceId = conference?.id ?? null;
  if (conference) {
    if (Object.keys(confValues).length) must(await supabase.from("conferences").update(confValues as TablesUpdate<"conferences">).eq("id", conference.id));
  } else {
    if (typeof confValues.name !== "string") throw new IntakeProblem("Accept or type the conference name to add it to the catalog.");
    const website = submission.submitted_url;
    conferenceId = must(
      await supabase
        .from("conferences")
        .insert({
          ...(confValues as unknown as TablesInsert<"conferences">),
          name: confValues.name,
          official_website: website,
          official_domain: website ? hostOf(website) : null,
        })
        .select("id")
        .single(),
    ).id;
    // Recorded straight away so a retry after a later failure updates this
    // conference instead of adding it twice.
    must(await supabase.from("intake_submissions").update({ conference_id: conferenceId }).eq("id", submission.id));
  }

  const sourceId = suggestions.find((s) => s.source_evidence_id)?.source_evidence_id ?? null;
  let editionId = edition?.id ?? null;
  if (needsEdition && conferenceId && editionYear) {
    const editionValues: Record<string, unknown> = Object.fromEntries(
      of("conference_editions").map((s) => [s.field_name, chosen.get(s.id)]),
    );
    if (input.informationStatus) editionValues.information_status = input.informationStatus;
    if (input.informationStatus === "complete") editionValues.last_verified_at = new Date().toISOString();
    const start = (editionValues.start_date ?? edition?.start_date) as string | null | undefined;
    const end = (editionValues.end_date ?? edition?.end_date) as string | null | undefined;
    if (start && end && end < start) throw new IntakeProblem("The end date is before the start date.");
    if (edition) {
      if (Object.keys(editionValues).length) {
        must(await supabase.from("conference_editions").update(editionValues as TablesUpdate<"conference_editions">).eq("id", edition.id));
      }
    } else {
      editionId = must(
        await supabase
          .from("conference_editions")
          .insert({
            ...(editionValues as TablesInsert<"conference_editions">),
            conference_id: conferenceId,
            year: editionYear,
            information_status: input.informationStatus ?? "needs_verification",
          })
          .select("id")
          .single(),
      ).id;
      must(await supabase.from("intake_submissions").update({ edition_id: editionId }).eq("id", submission.id));
    }
  }

  if (editionId) {
    for (const s of of("deadlines")) {
      const due = chosen.get(s.id) as string;
      const existing = deadlines.find((d) => d.deadline_type === s.field_name);
      if (existing) {
        must(
          await supabase
            .from("deadlines")
            .update({ due_date: due, verification_status: "verified", source_evidence_id: sourceId })
            .eq("id", existing.id),
        );
      } else {
        must(
          await supabase.from("deadlines").insert({
            edition_id: editionId,
            deadline_type: s.field_name,
            due_date: due,
            verification_status: "verified",
            source_evidence_id: sourceId,
          }),
        );
      }
    }
  }

  const now = new Date().toISOString();
  if (sourceId) {
    must(
      await supabase
        .from("source_evidence")
        .update({
          conference_id: conferenceId,
          edition_id: editionId,
          verification_status: "verified",
          verified_by: input.reviewerId,
          verified_at: now,
        })
        .eq("id", sourceId),
    );
  }
  for (const s of suggestions) {
    const ok = accepted.includes(s);
    must(
      await supabase
        .from("extraction_suggestions")
        .update({
          status: ok ? "approved" : "rejected",
          proposed_value: ok ? (chosen.get(s.id) as Json) : s.proposed_value,
          conference_id: conferenceId,
          edition_id: editionId,
          reviewed_by: input.reviewerId,
          reviewed_at: now,
        })
        .eq("id", s.id),
    );
  }
  must(
    await supabase
      .from("intake_submissions")
      .update({
        status: "approved",
        conference_id: conferenceId,
        edition_id: editionId,
        reviewed_by: input.reviewerId,
        reviewed_at: now,
      })
      .eq("id", submissionId),
  );

  return { conferenceId: conferenceId!, written: accepted.length };
}

/**
 * Close a submission whose page matched the catalog: nothing to approve, but
 * the reviewer confirms the source, which is linked and marked verified.
 */
export async function closeUnchanged(supabase: Supabase, submissionId: string, reviewerId: string) {
  const submission = must(
    await supabase.from("intake_submissions").select("id, status, conference_id, edition_id").eq("id", submissionId).maybeSingle(),
  );
  if (!submission) throw new IntakeProblem("That submission no longer exists.");
  if (submission.status !== "pending") throw new IntakeProblem("That submission has already been reviewed.");
  const waiting = must(
    await supabase.from("extraction_suggestions").select("id").eq("submission_id", submissionId).eq("status", "pending").limit(1),
  );
  if (waiting.length) throw new IntakeProblem("There are still extracted values to review on this page.");
  if (!submission.conference_id) throw new IntakeProblem("This page isn't matched to a catalog conference. Add it by hand or reject it.");

  const now = new Date().toISOString();
  const latest = must(
    await supabase
      .from("source_evidence")
      .select("id")
      .eq("metadata->>submission_id", submissionId)
      .order("created_at", { ascending: false })
      .limit(1),
  )[0];
  if (latest) {
    must(
      await supabase
        .from("source_evidence")
        .update({
          conference_id: submission.conference_id,
          edition_id: submission.edition_id,
          verification_status: "verified",
          verified_by: reviewerId,
          verified_at: now,
        })
        .eq("id", latest.id),
    );
  }
  must(
    await supabase
      .from("intake_submissions")
      .update({ status: "approved", reviewed_by: reviewerId, reviewed_at: now, review_notes: "Checked: the page matches the catalog." })
      .eq("id", submissionId),
  );
  return { conferenceId: submission.conference_id };
}
