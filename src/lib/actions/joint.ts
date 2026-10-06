"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { all, dbMessage, fail, FormError, handle, oneOf, ok, text, type FormState } from "@/lib/forms";

const KINDS = Constants.public.Enums.joint_activity_kind;
const STATUSES = Constants.public.Enums.joint_activity_status;

/** Record an inter-center activity (FR-38). */
export async function createJointActivity(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requirePermission("joint:manage");
    const kind = oneOf(form, "kind", KINDS);
    const title = text(form, "title");
    const centerIds = all(form, "centers");
    if (!kind || !title) throw new FormError("Choose the kind of activity and give it a title.");
    if (centerIds.length < 2) throw new FormError("A joint activity involves at least two centers.");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("joint_activities")
      .insert({
        kind,
        title,
        edition_id: text(form, "edition_id"),
        status: oneOf(form, "status", STATUSES) ?? "proposed",
        notes: text(form, "notes"),
      })
      .select("id")
      .single();
    if (error) return fail(dbMessage(error));
    const links = await supabase
      .from("joint_activity_centers")
      .insert(centerIds.map((center_id) => ({ activity_id: data.id, center_id })));
    if (links.error) return fail(`Activity saved, but its centers weren't: ${dbMessage(links.error)}`);
    revalidatePath("/", "layout");
    return ok("Joint activity recorded.");
  });
}

export async function setJointActivityStatus(id: string, form: FormData): Promise<void> {
  await requirePermission("joint:manage");
  const status = oneOf(form, "status", STATUSES);
  if (!status) return;
  const supabase = await createClient();
  const { error } = await supabase.from("joint_activities").update({ status }).eq("id", id);
  if (error) throw new Error(dbMessage(error));
  revalidatePath("/", "layout");
}
