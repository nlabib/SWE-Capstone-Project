"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { approveCandidates, closeUnchanged, IntakeProblem, pullCandidates } from "@/lib/intake/pipeline";
import { Constants, type Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, fail, FormError, handle, ok, oneOf, text, url, type FormState } from "@/lib/forms";

// Intake paths from SDS 4.4. Nothing here touches verified catalog records:
// a submission waits in the review queue until an admin acts on it.

/** Known-conference check: queue an official URL for review. */
export async function submitConferenceUrl(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("conference:recommend");
    const submitted = url(form, "url");
    if (!submitted) throw new FormError("Paste the conference's official web address.");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("intake_submissions")
      .insert({ kind: "known_conference", submitted_url: submitted })
      .select("id")
      .single();
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    // Reviewers go straight to the candidates; anyone else's submission waits
    // for a reviewer, who pulls the page from the review screen.
    if (can(user.role, "extraction:review")) {
      let problem = "";
      try {
        await pullCandidates(supabase, data.id);
      } catch (err) {
        if (!(err instanceof IntakeProblem)) throw err;
        problem = `?problem=${encodeURIComponent(err.message)}`;
      }
      redirect(`/discover/review/${data.id}${problem}`);
    }
    return ok(`Added ${new URL(submitted).host} to the review queue. A reviewer will check the page and approve what's correct.`);
  });
}

/** Theme search (FR-06, SCRUM-39): send one search result to the review queue. */
export async function queueSearchResult(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("conference:recommend");
    const submitted = url(form, "url");
    if (!submitted) throw new FormError("Missing the result's web address.");
    let criteria: Record<string, unknown> = {};
    try {
      const raw = String(form.get("criteria") ?? "{}");
      const parsed = raw.length <= 2000 ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) criteria = parsed;
    } catch {}
    const supabase = await createClient();
    const { error } = await supabase.from("intake_submissions").insert({
      kind: "theme_search",
      submitted_url: submitted,
      conference_name: text(form, "title")?.slice(0, 200) ?? null,
      search_criteria: criteria as Json,
      notes: text(form, "query") ? `Found by theme search: ${text(form, "query")!.slice(0, 300)}` : null,
    });
    if (error) return fail(dbMessage(error));
    revalidatePath("/discover");
    return ok("Sent to the review queue.");
  });
}

/** Manual recommendation from faculty or other human sources. */
export async function submitRecommendation(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("conference:recommend");
    const submitted = url(form, "url");
    const name = text(form, "name");
    if (!submitted && !name) throw new FormError("Enter a conference name, a web address, or both.");
    const supabase = await createClient();
    const { error } = await supabase.from("intake_submissions").insert({
      kind: "manual_recommendation",
      submitted_url: submitted,
      conference_name: name,
      notes: text(form, "reason"),
    });
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Thanks. Your recommendation is in the review queue.");
  });
}

export async function rejectSubmission(id: string): Promise<void> {
  const user = await requirePermission("extraction:review");
  const supabase = await createClient();
  const { error } = await supabase
    .from("intake_submissions")
    .update({ status: "rejected", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(dbMessage(error));
  // Unreviewed candidates go with it.
  await supabase.from("extraction_suggestions").update({ status: "rejected" }).eq("submission_id", id).eq("status", "pending");
  revalidatePath("/", "layout");
  redirect("/discover#review");
}

/** Fetch the submission's page again and store fresh candidate values. */
export async function pullSubmission(submissionId: string): Promise<FormState> {
  return handle(async () => {
    await requirePermission("extraction:review");
    const supabase = await createClient();
    try {
      const r = await pullCandidates(supabase, submissionId);
      revalidatePath(`/discover/review/${submissionId}`);
      const matched = r.matched ? ` It matches ${r.matched} in the catalog.` : "";
      const same = r.unchanged ? ` ${r.unchanged} already match the catalog.` : "";
      const ai =
        r.ai.status === "used"
          ? r.ai.found
            ? ` ${r.ai.found} of them are AI suggestions; check each against the page.`
            : ""
          : r.ai.status === "failed"
            ? ` AI-assisted extraction didn't run: ${r.ai.message}`
            : "";
      return r.found
        ? ok(`Found ${r.found} candidate value${r.found === 1 ? "" : "s"} on ${r.host}.${ai}${same}${matched}`)
        : ok(`Checked ${r.host} but found nothing new to review.${same}${matched}${r.ai.status === "failed" ? ai : ""}`);
    } catch (err) {
      if (err instanceof IntakeProblem) return fail(err.message);
      throw err;
    }
  });
}

/** Apply the values the reviewer accepted; everything else is rejected. */
export async function approveSubmission(submissionId: string, _: FormState, form: FormData): Promise<FormState> {
  let conferenceId: string;
  const result = await handle(async () => {
    const user = await requirePermission("extraction:review");
    const supabase = await createClient();
    const accepted = new Set(form.getAll("accept").filter((v): v is string => typeof v === "string"));
    const values = new Map<string, string>();
    for (const [key, value] of form.entries()) {
      if (key.startsWith("value:") && typeof value === "string") values.set(key.slice(6), value);
    }
    try {
      const r = await approveCandidates(supabase, submissionId, {
        accepted,
        values,
        informationStatus: oneOf(form, "information_status", Constants.public.Enums.information_status),
        reviewerId: user.id,
      });
      conferenceId = r.conferenceId;
    } catch (err) {
      if (err instanceof IntakeProblem) return fail(err.message);
      throw err;
    }
    return undefined;
  });
  if (result) return result;
  revalidatePath("/", "layout");
  redirect(`/catalog/${conferenceId!}`);
}

/** The page matched the catalog: confirm the source and close the submission. */
export async function closeSubmissionUnchanged(submissionId: string): Promise<FormState> {
  let conferenceId: string;
  const result = await handle(async () => {
    const user = await requirePermission("extraction:review");
    try {
      conferenceId = (await closeUnchanged(await createClient(), submissionId, user.id)).conferenceId;
    } catch (err) {
      if (err instanceof IntakeProblem) return fail(err.message);
      throw err;
    }
    return undefined;
  });
  if (result) return result;
  revalidatePath("/", "layout");
  redirect(`/catalog/${conferenceId!}`);
}
