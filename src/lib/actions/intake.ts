"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, fail, FormError, handle, ok, text, url, type FormState } from "@/lib/forms";

// Intake paths from SDS 4.4. Nothing here touches verified catalog records:
// a submission waits in the review queue until an admin acts on it.

/** Known-conference check: queue an official URL for review. */
export async function submitConferenceUrl(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("conference:recommend");
    const submitted = url(form, "url");
    if (!submitted) throw new FormError("Paste the conference's official web address.");
    const supabase = await createClient();
    const { error } = await supabase
      .from("intake_submissions")
      .insert({ kind: "known_conference", submitted_url: submitted });
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok(
      `Added ${new URL(submitted).host} to the review queue. Automatic extraction isn't built yet, so a reviewer fills in the details.`,
    );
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
  await requirePermission("extraction:review");
  const supabase = await createClient();
  const { error } = await supabase
    .from("intake_submissions")
    .update({ status: "rejected", reviewed_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(dbMessage(error));
  revalidatePath("/", "layout");
}
