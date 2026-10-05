"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { OUTCOME_TEXT_FIELDS } from "@/lib/domain";
import { date, dbMessage, fail, FormError, handle, oneOf, ok, text, type FormState } from "@/lib/forms";

export async function saveOutcomeReport(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("outcomes:submit");
    const edition_id = text(form, "edition_id");
    if (!edition_id) throw new FormError("Choose the conference edition you attended.");

    const fields = Object.fromEntries(OUTCOME_TEXT_FIELDS.map(([key]) => [key, text(form, key)]));
    const attendees = (text(form, "attendees") ?? "")
      .split(/[,\n]/)
      .map((a) => a.trim())
      .filter(Boolean);

    const supabase = await createClient();
    const { error } = await supabase.from("outcome_reports").insert({
      edition_id,
      center_id: text(form, "center_id"),
      attendees: attendees.length ? attendees : null,
      responsible_person: text(form, "responsible_person"),
      follow_up_due_date: date(form, "follow_up_due_date"),
      attend_again: oneOf(form, "attend_again", Constants.public.Enums.attend_again),
      ...fields,
    });
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Outcome report saved.");
  });
}

export async function addFollowUp(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("followups:submit");
    const outcome_report_id = text(form, "outcome_report_id");
    const action = text(form, "action");
    if (!outcome_report_id || !action) throw new FormError("Choose an outcome report and describe the action.");

    const supabase = await createClient();
    const { error } = await supabase.from("follow_up_actions").insert({
      outcome_report_id,
      action,
      owner_name: text(form, "owner"),
      due_date: date(form, "due_date"),
      notes: text(form, "notes"),
    });
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Follow-up added.");
  });
}

export async function setFollowUpStatus(id: string, form: FormData): Promise<void> {
  await requirePermission("followups:submit");
  const status = oneOf(form, "status", Constants.public.Enums.follow_up_status);
  if (!status) return;
  const supabase = await createClient();
  const { data, error } = await supabase.from("follow_up_actions").update({ status }).eq("id", id).select("id");
  if (error) throw new Error(dbMessage(error));
  // RLS skips rows you may not change instead of raising an error.
  if (data.length === 0) throw new Error("You can only update follow-ups you own or that belong to your outcome report.");
  revalidatePath("/", "layout");
}
