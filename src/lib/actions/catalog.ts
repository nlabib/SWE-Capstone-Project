"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { all, amount, date, dbMessage, fail, FormError, handle, integer, list, oneOf, ok, text, url, type FormState } from "@/lib/forms";
import { ELIGIBILITY_LABELS, INDEXING_SERVICES } from "@/lib/domain";
import { findDuplicates } from "@/lib/duplicates";

const INFO_STATUSES = Constants.public.Enums.information_status;
const FORMATS = Constants.public.Enums.conference_format;
const RELEVANCE = Constants.public.Enums.relevance_level;
const TIERS = Constants.public.Enums.quality_tier;
const PUB_TYPES = Constants.public.Enums.publication_type;

function domainOf(website: string | null) {
  if (!website) return null;
  return new URL(website).hostname.replace(/^www\./, "");
}

function conferenceFields(form: FormData) {
  const name = text(form, "name");
  if (!name) throw new FormError("Enter the conference name.");
  const officialWebsite = url(form, "official_website");
  return {
    name,
    acronym: text(form, "acronym"),
    organizer: text(form, "organizer"),
    official_website: officialWebsite,
    official_domain: domainOf(officialWebsite),
    description: text(form, "description"),
    audience: text(form, "audience"),
    orientation: text(form, "orientation"),
    notes: text(form, "notes"),
    keywords: list(form, "keywords"),
    contact_name: text(form, "contact_name"),
    contact_email: text(form, "contact_email"),
    quality_tier: oneOf(form, "quality_tier", TIERS),
    ranking_source: text(form, "ranking_source"),
    is_recurring: form.get("is_recurring") === "on",
    is_active: form.get("is_active") !== "off",
  };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** A message naming likely duplicates, or null (SCRUM-34). */
async function duplicateWarning(
  supabase: Supabase,
  fields: { name: string; acronym: string | null; official_website: string | null },
  excludeId?: string,
) {
  const { data, error } = await supabase
    .from("conferences")
    .select("id, name, acronym, official_domain")
    .is("deleted_at", null);
  if (error) return null; // never block a save on the check itself
  const matches = findDuplicates({ name: fields.name, acronym: fields.acronym, website: fields.official_website }, data, excludeId);
  if (matches.length === 0) return null;
  const list = matches.slice(0, 3).map((m) => `${m.name} (${m.reason})`).join("; ");
  return `This looks like a conference already in the catalog: ${list}. Open that one and add a new edition instead, or tick "This is a different conference" and save again.`;
}

/** Replace a conference's themes and center interests with the form's picks. */
async function saveLinks(supabase: Supabase, conferenceId: string, form: FormData) {
  const themeIds = all(form, "themes");
  const centerIds = all(form, "centers");

  // The form only offers active themes, so links to retired themes are kept
  // as history rather than dropped because they weren't resubmitted.
  const linked = await supabase
    .from("conference_themes")
    .select("theme_id, themes(is_active)")
    .eq("conference_id", conferenceId);
  if (linked.error) return linked.error;
  const linkedIds = linked.data.map((r) => r.theme_id);
  const unpicked = linked.data
    .filter((r) => r.themes?.is_active !== false && !themeIds.includes(r.theme_id))
    .map((r) => r.theme_id);
  if (unpicked.length) {
    const r = await supabase
      .from("conference_themes")
      .delete()
      .eq("conference_id", conferenceId)
      .in("theme_id", unpicked);
    if (r.error) return r.error;
  }
  const added = themeIds.filter((id) => !linkedIds.includes(id));
  if (added.length) {
    const r = await supabase
      .from("conference_themes")
      .insert(added.map((theme_id) => ({ conference_id: conferenceId, theme_id })));
    if (r.error) return r.error;
  }

  // Same for centers: the form only lists active ones.
  const existing = await supabase
    .from("conference_center_interests")
    .select("center_id, centers(is_active)")
    .eq("conference_id", conferenceId);
  if (existing.error) return existing.error;
  const removed = existing.data
    .filter((r) => r.centers?.is_active !== false && !centerIds.includes(r.center_id))
    .map((r) => r.center_id);
  if (removed.length) {
    const r = await supabase
      .from("conference_center_interests")
      .delete()
      .eq("conference_id", conferenceId)
      .in("center_id", removed);
    if (r.error) return r.error;
  }
  if (centerIds.length) {
    const r = await supabase.from("conference_center_interests").upsert(
      centerIds.map((center_id) => ({
        conference_id: conferenceId,
        center_id,
        relevance: oneOf(form, `relevance:${center_id}`, RELEVANCE) ?? "potential",
      })),
    );
    if (r.error) return r.error;
  }
  return null;
}

export async function createConference(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("catalog:edit");
    const supabase = await createClient();
    const fields = conferenceFields(form);
    if (form.get("allow_duplicate") !== "on") {
      const warning = await duplicateWarning(supabase, fields);
      if (warning) return fail(warning);
    }
    const { data, error } = await supabase.from("conferences").insert(fields).select("id").single();
    if (error) return fail(dbMessage(error));

    const linkError = await saveLinks(supabase, data.id, form);
    if (linkError) return fail(`Conference saved, but themes or centers weren't: ${dbMessage(linkError)}`);

    // Created from a review-queue submission: mark it approved and link it.
    const submissionId = text(form, "submission_id");
    if (submissionId) {
      const reviewed = await supabase
        .from("intake_submissions")
        .update({ status: "approved", conference_id: data.id, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq("id", submissionId)
        .select("id");
      if (reviewed.error || reviewed.data.length === 0) {
        return fail(
          `Conference saved, but the submission is still in the review queue${reviewed.error ? `: ${dbMessage(reviewed.error)}` : ""}. Reject it there so nobody adds it twice.`,
        );
      }
      // Values pulled from the page weren't used; take them out of review.
      await supabase
        .from("extraction_suggestions")
        .update({ status: "rejected", reviewed_at: new Date().toISOString() })
        .eq("submission_id", submissionId)
        .eq("status", "pending");
    }

    revalidatePath("/", "layout");
    redirect(`/catalog/${data.id}`);
  });
}

export async function updateConference(id: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("catalog:edit");
    const supabase = await createClient();
    const fields = conferenceFields(form);
    if (form.get("allow_duplicate") !== "on") {
      // Only re-check when the identity changed, so long-standing look-alikes don't block every edit.
      const { data: before } = await supabase.from("conferences").select("name, acronym, official_website").eq("id", id).maybeSingle();
      const changed =
        !before || before.name !== fields.name || before.acronym !== fields.acronym || before.official_website !== fields.official_website;
      const warning = changed ? await duplicateWarning(supabase, fields, id) : null;
      if (warning) return fail(warning);
    }
    const { error } = await supabase.from("conferences").update(fields).eq("id", id);
    if (error) return fail(dbMessage(error));
    const linkError = await saveLinks(supabase, id, form);
    if (linkError) return fail(dbMessage(linkError));
    revalidatePath("/", "layout");
    redirect(`/catalog/${id}`);
  });
}

function editionFields(form: FormData) {
  const year = Number(text(form, "year"));
  if (!Number.isInteger(year) || year < 1950 || year > 2100) throw new FormError("Enter a year between 1950 and 2100.");
  const start = date(form, "start_date");
  const end = date(form, "end_date");
  if (start && end && end < start) throw new FormError("The end date is before the start date.");
  return {
    year,
    edition_label: text(form, "edition_label"),
    start_date: start,
    end_date: end,
    venue: text(form, "venue"),
    city: text(form, "city"),
    region: text(form, "region"),
    country: text(form, "country"),
    format: oneOf(form, "format", FORMATS),
    edition_url: url(form, "edition_url"),
    information_status: oneOf(form, "information_status", INFO_STATUSES) ?? "not_researched",
    notes: text(form, "notes"),
    publication_venue: text(form, "publication_venue"),
    publication_type: oneOf(form, "publication_type", PUB_TYPES),
    publication_charge: amount(form, "publication_charge"),
    page_limit: integer(form, "page_limit") || null,
    page_requirements: text(form, "page_requirements"),
    indexing: all(form, "indexing").filter((i) => (INDEXING_SERVICES as string[]).includes(i)),
    indexing_verified: form.get("indexing_verified") === "on",
    eligibility: all(form, "eligibility").filter((e) => e in ELIGIBILITY_LABELS),
    support_available: text(form, "support_available") == null ? null : text(form, "support_available") === "yes",
  };
}

/** Record where the edition's information came from (FR-08). */
async function saveSource(supabase: Supabase, conferenceId: string, editionId: string, form: FormData) {
  const sourceUrl = url(form, "source_url");
  if (!sourceUrl) return null;
  const { error } = await supabase.from("source_evidence").insert({
    conference_id: conferenceId,
    edition_id: editionId,
    url: sourceUrl,
    source_type: "official",
    last_checked_at: new Date().toISOString(),
  });
  return error;
}

export async function createEdition(conferenceId: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("catalog:edit");
    const supabase = await createClient();
    const fields = editionFields(form);
    const { data, error } = await supabase
      .from("conference_editions")
      .insert({
        ...fields,
        conference_id: conferenceId,
        last_verified_at: fields.information_status === "complete" ? new Date().toISOString() : null,
      })
      .select("id")
      .single();
    if (error) {
      return fail(
        error.code === "23505"
          ? `A ${fields.year} edition already exists. Open it to update it; prior editions are never overwritten.`
          : dbMessage(error),
      );
    }
    const sourceError = await saveSource(supabase, conferenceId, data.id, form);
    if (sourceError) return fail(`Edition saved, but the source wasn't: ${dbMessage(sourceError)}`);
    revalidatePath("/", "layout");
    return ok(`${fields.year} edition added.`);
  });
}

export async function updateEdition(
  conferenceId: string,
  editionId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  return handle(async () => {
    await requirePermission("catalog:edit");
    const supabase = await createClient();
    const fields = editionFields(form);
    const verified = fields.information_status === "complete";
    const { error } = await supabase
      .from("conference_editions")
      .update({ ...fields, ...(verified ? { last_verified_at: new Date().toISOString() } : {}) })
      .eq("id", editionId)
      .eq("conference_id", conferenceId);
    if (error) return fail(dbMessage(error));
    const sourceError = await saveSource(supabase, conferenceId, editionId, form);
    if (sourceError) return fail(`Edition saved, but the source wasn't: ${dbMessage(sourceError)}`);
    revalidatePath("/", "layout");
    redirect(`/catalog/${conferenceId}`);
  });
}

/** Mark a source as checked and correct, or as out of date (FR-08). */
export async function setSourceVerification(id: string, status: "verified" | "stale"): Promise<void> {
  const user = await requirePermission("catalog:edit");
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("source_evidence")
    .update(
      status === "verified"
        ? { verification_status: "verified", verified_by: user.id, verified_at: now, last_checked_at: now }
        : { verification_status: "stale", last_checked_at: now },
    )
    .eq("id", id);
  if (error) throw new Error(dbMessage(error));
  revalidatePath("/", "layout");
}
