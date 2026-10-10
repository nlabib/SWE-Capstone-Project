"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

// Calendar subscription link (FR-29, SCRUM-91). One secret link per person;
// making a new one stops the old one working.

export async function createCalendarFeed(): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("calendar_feeds")
    .upsert({ profile_id: user.id, token: randomBytes(32).toString("base64url"), created_at: new Date().toISOString(), last_used_at: null });
  if (error) throw new Error(error.message);
  revalidatePath("/deadlines");
}

export async function removeCalendarFeed(): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("calendar_feeds").delete().eq("profile_id", user.id);
  if (error) throw new Error(error.message);
  revalidatePath("/deadlines");
}
