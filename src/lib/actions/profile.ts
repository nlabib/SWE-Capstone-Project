"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, fail, handle, list, oneOf, ok, text, type FormState } from "@/lib/forms";

/** Name, member type and research interests on the user's own profile. */
export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requireUser();
    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: text(form, "full_name"),
        member_type: oneOf(form, "member_type", Constants.public.Enums.member_type),
        research_interests: list(form, "research_interests"),
      })
      .eq("id", user.id);
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Profile saved.");
  });
}
