"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { FUNDING_KIND_LABELS, RATINGS } from "@/lib/domain";
import { Constants } from "@/lib/supabase/database.types";

const REIMBURSEMENT = Constants.public.Enums.reimbursement_status;
const FUNDING_KINDS = Constants.public.Enums.funding_kind;
import { amount, dbMessage, fail, FormError, handle, integer, oneOf, ok, text, type FormState } from "@/lib/forms";

export async function savePlanningRecord(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("planning:edit");
    const edition_id = text(form, "edition_id");
    const center_id = text(form, "center_id");
    const status_code = text(form, "status_code");
    if (!edition_id || !center_id || !status_code) throw new FormError("Choose an edition, a center and a status.");

    const currency = (text(form, "currency") ?? "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new FormError("Currency must be a three-letter code such as USD or EUR.");
    const rate = amount(form, "exchange_rate") ?? 1;
    if (rate <= 0) throw new FormError("The exchange rate must be more than 0.");

    const supabase = await createClient();
    // One planning record per edition and center; saving again updates it.
    const { error } = await supabase.from("planning_records").upsert(
      {
        edition_id,
        center_id,
        status_code,
        registration_cost: amount(form, "registration"),
        airfare_mileage_cost: amount(form, "travel"),
        lodging_cost: amount(form, "lodging"),
        other_cost: amount(form, "other"),
        visa_cost: amount(form, "visa"),
        local_transport_cost: amount(form, "local_transport"),
        publication_cost: amount(form, "publication"),
        discount_amount: amount(form, "discount"),
        discount_note: text(form, "discount_note"),
        funding_amount: amount(form, "funding_amount"),
        currency,
        exchange_rate: currency === "USD" ? 1 : rate,
        funding_source_id: text(form, "funding_source_id"),
        actual_total: amount(form, "actual_total"),
        reimbursement_status: oneOf(form, "reimbursement_status", REIMBURSEMENT) ?? "not_started",
        expected_attendees: integer(form, "attendees"),
        funding_source: text(form, "funding"),
        budget_period: text(form, "period"),
      },
      { onConflict: "edition_id,center_id" },
    );
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Planning record saved.");
  });
}

/** One evaluation row per center that got at least one rating. */
export async function saveEvaluation(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("evaluation:edit");
    const edition_id = text(form, "edition_id");
    if (!edition_id) throw new FormError("Choose an edition to evaluate.");

    const supabase = await createClient();
    const [centers, criteria] = await Promise.all([
      supabase.from("centers").select("id, code").eq("is_active", true),
      supabase.from("evaluation_criteria").select("id, name, weight, center_id").eq("is_active", true).order("sort_order"),
    ]);
    if (centers.error) return fail(dbMessage(centers.error));
    if (criteria.error) return fail(dbMessage(criteria.error));

    const rows = centers.data
      .map((center) => {
        // A criterion with a center_id applies to that center only.
        const snapshot = criteria.data
          .filter((c) => c.center_id == null || c.center_id === center.id)
          .map((c) => ({
            criterion_id: c.id,
            name: c.name,
            weight: c.weight,
            score: oneOf(form, `${center.id}:${c.id}`, RATINGS) ?? "not_rated",
          }));
        const assessment = text(form, `assessment:${center.id}`);
        const rated = snapshot.some((s) => s.score !== "not_rated");
        return rated || assessment
          ? { edition_id, center_id: center.id, criteria_snapshot: snapshot, assessment }
          : null;
      })
      .filter((r) => r != null);

    if (rows.length === 0) throw new FormError("Rate at least one criterion for a center before saving.");
    const { error } = await supabase.from("edition_evaluations").insert(rows);
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok(`Evaluation saved for ${rows.length === 1 ? "1 center" : `${rows.length} centers`}.`);
  });
}

/** Funding pools with limits, for the utilization metric (FR-33). */
export async function saveFundingSource(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("funding:manage");
    const name = text(form, "name");
    if (!name) throw new FormError("Name the funding source.");
    const kind = oneOf(form, "kind", FUNDING_KINDS) ?? "department";
    const supabase = await createClient();
    const { error } = await supabase.from("funding_sources").insert({
      name,
      kind,
      center_id: text(form, "center_id"),
      period: text(form, "period"),
      limit_amount: amount(form, "limit_amount"),
      notes: text(form, "notes"),
    });
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok(`${FUNDING_KIND_LABELS[kind]} "${name}" added.`);
  });
}
