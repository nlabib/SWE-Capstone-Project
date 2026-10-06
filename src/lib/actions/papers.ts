"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { INDEXING_SERVICES, todayIso, type PaperStatus } from "@/lib/domain";
import { Constants } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { all, dbMessage, fail, FormError, handle, oneOf, ok, text, type FormState } from "@/lib/forms";

const STATUSES = Constants.public.Enums.paper_status;

/** The milestone date a status records, set to today the first time it's reached. */
const MILESTONE: Partial<Record<PaperStatus, "submitted_on" | "decision_on" | "presented_on" | "published_on" | "indexed_on">> = {
  submitted: "submitted_on",
  accepted: "decision_on",
  rejected: "decision_on",
  presented: "presented_on",
  published: "published_on",
  indexed: "indexed_on",
};

export async function createPaper(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("papers:submit");
    const edition_id = text(form, "edition_id");
    const title = text(form, "title");
    const centerIds = all(form, "centers");
    if (!edition_id || !title) throw new FormError("Choose the conference edition and enter the paper title.");
    if (centerIds.length === 0) throw new FormError("Tick at least one center the authors belong to.");
    const status = oneOf(form, "status", STATUSES) ?? "planned";
    const milestone = MILESTONE[status];

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("papers")
      .insert({
        edition_id,
        title,
        abstract: text(form, "abstract"),
        authors: text(form, "authors"),
        theme_id: text(form, "theme_id"),
        status,
        lead_author_id: user.id,
        ...(milestone ? { [milestone]: todayIso() } : {}),
      })
      .select("id")
      .single();
    if (error) return fail(dbMessage(error));
    const links = await supabase.from("paper_centers").insert(centerIds.map((center_id) => ({ paper_id: data.id, center_id })));
    if (links.error) return fail(`Paper saved, but its centers weren't: ${dbMessage(links.error)}`);
    revalidatePath("/", "layout");
    return ok("Paper added.");
  });
}

export async function updatePaperStatus(id: string, form: FormData): Promise<void> {
  await requirePermission("papers:submit");
  const status = oneOf(form, "status", STATUSES);
  if (!status) return;
  const supabase = await createClient();
  const current = await supabase.from("papers").select("submitted_on, decision_on, presented_on, published_on, indexed_on").eq("id", id).single();
  if (current.error) throw new Error(dbMessage(current.error));
  const milestone = MILESTONE[status];
  const indexedIn = all(form, "indexed_in").filter((i) => (INDEXING_SERVICES as string[]).includes(i));
  const { data, error } = await supabase
    .from("papers")
    .update({
      status,
      ...(milestone && !current.data[milestone] ? { [milestone]: todayIso() } : {}),
      indexed_in: indexedIn, // the status form always sends the full list
    })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(dbMessage(error));
  if (data.length === 0) throw new Error("Only the paper's authors or a coordinator can update it.");
  revalidatePath("/", "layout");
}
