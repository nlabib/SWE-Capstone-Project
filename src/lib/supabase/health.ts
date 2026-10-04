export type SupabaseHealth = { ok: boolean; detail: string };

// Pings the Supabase Auth health endpoint with the project's key. This needs
// no tables, so it works on a brand-new Supabase project.
export async function checkSupabase(): Promise<SupabaseHealth> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return {
      ok: false,
      detail: "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not set.",
    };
  }

  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return { ok: true, detail: `Connected to ${new URL(url).host}` };
    return { ok: false, detail: `Supabase responded with HTTP ${res.status}.` };
  } catch (err) {
    return {
      ok: false,
      detail: `Could not reach Supabase: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
