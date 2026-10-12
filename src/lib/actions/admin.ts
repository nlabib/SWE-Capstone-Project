"use server";

import { revalidatePath } from "next/cache";
import { codeFromLabel, isLookupList, parseReminderDays, parseWeight, passwordProblem } from "@/lib/admin/lists";
import { isRole } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { dbMessage, fail, FormError, handle, integer, ok, text, type FormState } from "@/lib/forms";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function role(form: FormData) {
  const r = text(form, "role");
  if (!isRole(r)) throw new FormError("Choose a role.");
  return r;
}

// ---------------------------------------------------------------------------
// Users (SCRUM-26)
// ---------------------------------------------------------------------------

export async function addUser(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const admin = createAdminClient();
    if (!admin) return fail("Adding users needs SUPABASE_SERVICE_ROLE_KEY on the server.");

    const email = text(form, "email")?.toLowerCase();
    const full_name = text(form, "full_name");
    const password = String(form.get("password") ?? "");
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new FormError("Enter a valid email address.");
    const problem = passwordProblem(password, password);
    if (problem) throw new FormError(`Temporary password: ${problem}`);
    const newRole = role(form);
    const center_id = text(form, "center_id");

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: full_name ? { full_name } : undefined,
    });
    if (error || !data.user) {
      return fail(error?.code === "email_exists" ? "An account with that email already exists." : (error?.message ?? "Couldn't create the account."));
    }

    // The database trigger created the profile as a viewer; set the chosen
    // role and center as the signed-in admin so the audit log records who.
    const supabase = await createClient();
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ role: newRole, center_id, full_name, is_active: true, pending_approval: false })
      .eq("id", data.user.id);
    if (profileError) return fail(`Account created, but setting the role failed: ${dbMessage(profileError)}`);

    revalidatePath("/admin", "layout");
    return ok(`Added ${email}. Share the temporary password with them privately and ask them to change it.`);
  });
}

export async function updateUser(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const me = await requireRole("admin");
    const id = text(form, "id");
    if (!id) throw new FormError("Missing user.");
    const newRole = role(form);
    const is_active = form.get("is_active") === "on";

    // Stop admins locking themselves (and possibly everyone) out.
    if (id === me.id && (newRole !== "admin" || !is_active)) {
      throw new FormError("You can't remove your own admin role or deactivate yourself. Ask another admin.");
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: text(form, "full_name"), role: newRole, center_id: text(form, "center_id"), is_active, pending_approval: false })
      .eq("id", id);
    if (error) return fail(dbMessage(error));

    revalidatePath("/admin", "layout");
    return ok("Saved.");
  });
}

/** Approve a self sign-up: give them a role (and center) and let them in. */
export async function approveUser(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const id = text(form, "id");
    if (!id) throw new FormError("Missing user.");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({ role: role(form), center_id: text(form, "center_id"), is_active: true, pending_approval: false })
      .eq("id", id)
      .eq("pending_approval", true)
      .select("id");
    if (error) return fail(dbMessage(error));
    revalidatePath("/admin", "layout");
    if (data.length === 0) return fail("That account isn't waiting for approval anymore. Another admin may have handled it.");
    return ok("Approved. They can sign in now.");
  });
}

/** Reject a self sign-up. The account stays deactivated; an admin can turn it on later. */
export async function rejectUser(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const id = text(form, "id");
    if (!id) throw new FormError("Missing user.");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({ is_active: false, pending_approval: false })
      .eq("id", id)
      .eq("pending_approval", true)
      .select("id");
    if (error) return fail(dbMessage(error));
    revalidatePath("/admin", "layout");
    if (data.length === 0) return fail("That account isn't waiting for approval anymore. Another admin may have handled it.");
    return ok("Rejected.");
  });
}

// ---------------------------------------------------------------------------
// Lookup lists (SCRUM-65)
// ---------------------------------------------------------------------------

export async function addListItem(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const list = text(form, "list");
    if (!isLookupList(list)) throw new FormError("Unknown list.");
    const label = text(form, "label");
    if (!label) throw new FormError("Enter a name.");
    const sort_order = integer(form, "sort_order") ?? 100;

    const supabase = await createClient();
    let error;
    if (list === "themes") {
      ({ error } = await supabase.from("themes").insert({ name: label, description: text(form, "description"), sort_order }));
    } else {
      const code = codeFromLabel(label);
      if (!code) throw new FormError("Use some letters or numbers in the name.");
      ({ error } = await supabase.from(list).insert({ code, label, sort_order }));
    }
    if (error) return fail(dbMessage(error));

    revalidatePath("/", "layout");
    return ok(`Added ${label}.`);
  });
}

export async function updateListItem(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const list = text(form, "list");
    const key = text(form, "key");
    if (!isLookupList(list) || !key) throw new FormError("Unknown list item.");
    const label = text(form, "label");
    if (!label) throw new FormError("Enter a name.");
    const sort_order = integer(form, "sort_order") ?? 0;
    const is_active = form.get("is_active") === "on";

    // Items are switched off rather than deleted, because existing
    // conferences, plans and deadlines still point at them.
    const supabase = await createClient();
    let error;
    if (list === "themes") {
      ({ error } = await supabase
        .from("themes")
        .update({ name: label, description: text(form, "description"), sort_order, is_active })
        .eq("id", key));
    } else {
      ({ error } = await supabase.from(list).update({ label, sort_order, is_active }).eq("code", key));
    }
    if (error) return fail(dbMessage(error));

    revalidatePath("/", "layout");
    return ok("Saved.");
  });
}

// ---------------------------------------------------------------------------
// Selection criteria and alert windows (SCRUM-65, SCRUM-48)
// ---------------------------------------------------------------------------

function criterionFields(form: FormData) {
  const name = text(form, "name");
  if (!name) throw new FormError("Enter the criterion's name.");
  const weight = parseWeight(String(form.get("weight") ?? ""));
  if (weight === "invalid") throw new FormError("Weight must be a number from 0 to 100, or blank until the sponsor sets it.");
  return {
    name,
    description: text(form, "description"),
    center_id: text(form, "center_id"),
    weight,
    sort_order: integer(form, "sort_order") ?? 100,
  };
}

export async function addCriterion(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const fields = criterionFields(form);
    const supabase = await createClient();
    const { error } = await supabase.from("evaluation_criteria").insert(fields);
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok(`Added ${fields.name}.`);
  });
}

export async function updateCriterion(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const id = text(form, "id");
    if (!id) throw new FormError("Missing criterion.");
    const supabase = await createClient();
    // Retired rather than deleted: past evaluations keep their scores.
    const { error } = await supabase
      .from("evaluation_criteria")
      .update({ ...criterionFields(form), is_active: form.get("is_active") === "on" })
      .eq("id", id);
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Saved.");
  });
}

function alertFields(form: FormData) {
  const name = text(form, "name");
  if (!name) throw new FormError("Enter a name for this alert.");
  const raw = text(form, "kind");
  const kind = raw === "new_conference" || raw === "escalation" ? raw : "deadline";
  const timed = kind !== "new_conference";
  const days = timed ? parseReminderDays(String(form.get("reminder_days") ?? "")) : [];
  if (!days) throw new FormError("List the reminder days as whole numbers from 1 to 365, e.g. 90, 60, 30, 14, 7.");
  return {
    name,
    kind,
    reminder_days: days,
    center_id: text(form, "center_id"),
    theme_id: kind === "new_conference" ? text(form, "theme_id") : null,
    deadline_type: timed ? text(form, "deadline_type") : null,
    is_enabled: form.get("is_enabled") === "on",
  };
}

export async function addAlertConfiguration(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const fields = alertFields(form);
    const supabase = await createClient();
    const { error } = await supabase.from("alert_configurations").insert(fields);
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok(`Added ${fields.name}.`);
  });
}

export async function updateAlertConfiguration(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    await requireRole("admin");
    const id = text(form, "id");
    if (!id) throw new FormError("Missing alert.");
    const supabase = await createClient();
    const { error } = await supabase.from("alert_configurations").update(alertFields(form)).eq("id", id);
    if (error) return fail(dbMessage(error));
    revalidatePath("/", "layout");
    return ok("Saved.");
  });
}
