"use server";

import { revalidatePath } from "next/cache";
import { requirePermission, requireUser } from "@/lib/auth/session";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { amount, dbMessage, fail, FormError, handle, oneOf, ok, text, type FormState } from "@/lib/forms";

const MEMBER_TYPES = Constants.public.Enums.member_type;
const EVENT_ROLES = Constants.public.Enums.event_role;

/** A member asks to attend an edition (FR-37). */
export async function requestParticipation(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("participation:request");
    const edition_id = text(form, "edition_id");
    const center_id = text(form, "center_id");
    const member_type = oneOf(form, "member_type", MEMBER_TYPES);
    if (!edition_id || !center_id || !member_type) throw new FormError("Choose the edition, your center and whether you're faculty or a student.");
    const supabase = await createClient();
    const { error } = await supabase.from("participation_requests").insert({
      edition_id,
      center_id,
      member_type,
      event_role: oneOf(form, "event_role", EVENT_ROLES) ?? "attendee",
      paper_id: text(form, "paper_id"),
      supervisor_id: text(form, "supervisor_id"),
      shares_travel: form.get("shares_travel") === "on",
      shares_lodging: form.get("shares_lodging") === "on",
      estimated_cost: amount(form, "estimated_cost"),
      notes: text(form, "notes"),
    });
    if (error) {
      return fail(error.code === "23505" ? "You already have a request for this edition." : dbMessage(error));
    }
    revalidatePath("/", "layout");
    return ok("Request sent.");
  });
}

type Step = "recommend" | "decline_recommendation" | "approve" | "decline" | "attended" | "cancel";

/**
 * Moves a request through the workflow. The database decides who may make
 * each move (guard_participation): supervisors recommend, coordinators decide,
 * requesters cancel.
 */
export async function moveParticipation(id: string, step: Step, form: FormData): Promise<void> {
  const user = await requireUser();
  const note = text(form, "note");
  const now = new Date().toISOString();
  const update =
    step === "recommend"
      ? { status: "recommended" as const, supervisor_note: note }
      : step === "decline_recommendation"
        ? { status: "declined" as const, supervisor_note: note }
        : step === "approve"
          ? { status: "approved" as const, decided_by: user.id, decided_at: now, decision_note: note }
          : step === "decline"
            ? { status: "declined" as const, decided_by: user.id, decided_at: now, decision_note: note }
            : step === "attended"
              ? { status: "attended" as const }
              : { status: "cancelled" as const };
  const supabase = await createClient();
  const { data, error } = await supabase.from("participation_requests").update(update).eq("id", id).select("id");
  if (error) throw new Error(dbMessage(error));
  if (data.length === 0) throw new Error("You can't change this request.");
  revalidatePath("/", "layout");
}
