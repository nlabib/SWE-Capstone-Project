"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { QUALITY_CHECKS } from "@/lib/domain";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { amount, dbMessage, fail, FormError, handle, oneOf, ok, text, type FormState } from "@/lib/forms";

const RESULTS = Constants.public.Enums.check_result;
const STATUSES = Constants.public.Enums.conference_status;
const FEE_CATEGORIES = Constants.public.Enums.fee_category;

/** Research office verification checklist and conference status (FR-39, FR-26). */
export async function saveQualityCheck(conferenceId: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("quality:verify");
    const supabase = await createClient();
    const checks = Object.fromEntries(QUALITY_CHECKS.map(([key]) => [key, oneOf(form, key, RESULTS) ?? "unknown"])) as Record<
      (typeof QUALITY_CHECKS)[number][0],
      (typeof RESULTS)[number]
    >;
    const { error } = await supabase.from("conference_quality_checks").upsert({
      conference_id: conferenceId,
      ...checks,
      notes: text(form, "notes"),
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    });
    if (error) return fail(dbMessage(error));

    const status = oneOf(form, "status", STATUSES);
    if (status) {
      const r = await supabase.from("conferences").update({ status }).eq("id", conferenceId);
      if (r.error) return fail(`Checklist saved, but the status wasn't: ${dbMessage(r.error)}`);
    }
    revalidatePath("/", "layout");
    return ok("Verification saved.");
  });
}

/** Registration fee for one participant category (FR-26). Saving again updates it. */
export async function saveFee(editionId: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("catalog:edit");
    const category = oneOf(form, "category", FEE_CATEGORIES);
    const fee = amount(form, "amount");
    if (!category || fee == null) throw new FormError("Choose a category and enter the fee.");
    const currency = (text(form, "currency") ?? "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new FormError("Currency must be a three-letter code such as USD or EUR.");
    const supabase = await createClient();
    const { error } = await supabase.from("edition_fees").upsert(
      {
        edition_id: editionId,
        category,
        is_early_bird: form.get("is_early_bird") === "on",
        amount: fee,
        currency,
        notes: text(form, "notes"),
      },
      { onConflict: "edition_id,category,is_early_bird" },
    );
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Fee saved.");
  });
}

export async function deleteFee(id: string): Promise<void> {
  await requirePermission("catalog:edit");
  const supabase = await createClient();
  const { error } = await supabase.from("edition_fees").delete().eq("id", id);
  if (error) throw new Error(dbMessage(error));
  revalidatePath("/", "layout");
}
