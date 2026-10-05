"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { REPORT_SECTIONS } from "@/lib/domain";
import { nextSendAt } from "@/lib/jobs/schedule";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { all, dbMessage, fail, FormError, handle, integer, oneOf, ok, text, type FormState } from "@/lib/forms";

export async function addReportSubscription(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("reports:configure");
    const email = text(form, "recipient_email");
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new FormError("Enter the recipient's email address.");
    const sections = all(form, "sections").filter((s) => s in REPORT_SECTIONS);
    if (sections.length === 0) throw new FormError("Pick at least one section for the report.");

    const supabase = await createClient();
    const { error } = await supabase.from("report_subscriptions").insert({
      recipient_email: email,
      recipient_name: text(form, "recipient_name"),
      center_id: text(form, "center_id"),
      frequency: oneOf(form, "frequency", Constants.public.Enums.report_frequency) ?? "weekly",
      reporting_period_days: integer(form, "period_days") || 30,
      sections,
    });
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok(`Subscription saved for ${email}. It goes out with the next daily run.`);
  });
}

export async function setSubscriptionEnabled(id: string, enabled: boolean): Promise<void> {
  await requirePermission("reports:configure");
  const supabase = await createClient();
  const { error } = await supabase.from("report_subscriptions").update({ is_enabled: enabled }).eq("id", id);
  if (error) throw new Error(dbMessage(error));
  revalidatePath("/", "layout");
}

/** Change how often a report goes out; the next send moves to match. */
export async function setSubscriptionFrequency(id: string, form: FormData): Promise<void> {
  await requirePermission("reports:configure");
  const frequency = oneOf(form, "frequency", Constants.public.Enums.report_frequency);
  if (!frequency) return;
  const supabase = await createClient();
  const { data: sub, error: readError } = await supabase.from("report_subscriptions").select("last_sent_at").eq("id", id).maybeSingle();
  if (readError) throw new Error(dbMessage(readError));
  if (!sub) return;
  const { error } = await supabase
    .from("report_subscriptions")
    .update({
      frequency,
      // Never sent: due at the next daily run. Otherwise count from the last send.
      next_send_at: sub.last_sent_at ? nextSendAt(frequency, new Date(sub.last_sent_at)).toISOString() : null,
    })
    .eq("id", id);
  if (error) throw new Error(dbMessage(error));
  revalidatePath("/", "layout");
}
