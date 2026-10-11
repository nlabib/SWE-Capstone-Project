"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { date, dbMessage, fail, FormError, handle, oneOf, ok, text, type FormState } from "@/lib/forms";

export async function addDeadline(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("deadlines:edit");
    const edition_id = text(form, "edition_id");
    const deadline_type = text(form, "deadline_type");
    const due_date = date(form, "due_date");
    if (!edition_id || !deadline_type || !due_date) throw new FormError("Choose an edition and type, and enter a date.");

    const supabase = await createClient();
    const { error } = await supabase.from("deadlines").insert({
      edition_id,
      deadline_type,
      due_date,
      center_id: text(form, "center_id"),
      verification_status:
        oneOf(form, "verification_status", Constants.public.Enums.verification_status) ?? "unverified",
      notes: text(form, "notes"),
    });
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Deadline added.");
  });
}

/** Mark a deadline done, or not done (FR-31). Done deadlines get no more reminders or escalations. */
export async function setDeadlineDone(id: string, done: boolean): Promise<void> {
  const user = await requirePermission("deadlines:edit");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deadlines")
    .update(done ? { completed_at: new Date().toISOString(), completed_by: user.id } : { completed_at: null, completed_by: null })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(dbMessage(error));
  if (!data.length) throw new Error("That deadline is gone or you can't change it.");
  revalidatePath("/", "layout");
}
