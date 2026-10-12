// Helpers for server actions that read FormData.

export type FormState = { ok: boolean; message: string } | undefined;

export const ok = (message: string): FormState => ({ ok: true, message });
export const fail = (message: string): FormState => ({ ok: false, message });

/** Trimmed text, or null when blank. */
export function text(form: FormData, name: string): string | null {
  const v = form.get(name);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

/** Non-negative number, or null when blank. Throws on junk. */
export function amount(form: FormData, name: string): number | null {
  const t = text(form, name);
  if (t == null) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) throw new FormError(`${name} must be a number of 0 or more.`);
  return n;
}

export function integer(form: FormData, name: string): number | null {
  const n = amount(form, name);
  if (n != null && !Number.isInteger(n)) throw new FormError(`${name} must be a whole number.`);
  return n;
}

/** YYYY-MM-DD, or null when blank. */
export function date(form: FormData, name: string): string | null {
  const t = text(form, name);
  if (t == null) return null;
  // Date.parse rolls 2026-02-31 over to March 3, so round-trip to catch impossible days.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || !isRealDate(t)) throw new FormError(`${name} must be a date.`);
  return t;
}

export function isRealDate(iso: string): boolean {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === iso;
}

/** An http(s) URL, or null when blank. */
export function url(form: FormData, name: string): string | null {
  const t = text(form, name);
  if (t == null) return null;
  try {
    const u = new URL(t);
    if (u.protocol === "http:" || u.protocol === "https:") return u.toString();
  } catch {}
  throw new FormError("Enter a full web address starting with http:// or https://.");
}

/** Value that must be one of the allowed options. */
export function oneOf<T extends string>(form: FormData, name: string, allowed: readonly T[]): T | null {
  const t = text(form, name);
  if (t == null) return null;
  if (!(allowed as readonly string[]).includes(t)) throw new FormError(`Choose a valid ${name}.`);
  return t as T;
}

/** Comma- or newline-separated text as a list of trimmed, de-duplicated items. */
export function list(form: FormData, name: string): string[] {
  const t = text(form, name);
  if (!t) return [];
  return [...new Set(t.split(/[,\n]/).map((v) => v.trim()).filter(Boolean))];
}

export function all(form: FormData, name: string): string[] {
  return form.getAll(name).filter((v): v is string => typeof v === "string" && v !== "");
}

/** A validation problem to show the user, rather than a crash. */
export class FormError extends Error {}

/** Runs a server action body and turns FormErrors and DB errors into messages. */
export async function handle(run: () => Promise<FormState>): Promise<FormState> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof FormError) return fail(err.message);
    throw err;
  }
}

/** Friendly text for common Postgres errors from Supabase. */
export function dbMessage(error: { code?: string; message: string }): string {
  if (error.code === "23505") return "That already exists. Check for a duplicate before adding it again.";
  if (error.code === "42501") return "Your role isn't allowed to make this change.";
  if (error.code === "23514") return "One of the values isn't allowed. Check the dates and amounts.";
  return error.message;
}
