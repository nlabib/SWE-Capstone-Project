import { connection } from "next/server";

type Status =
  | { ok: true; detail: string }
  | { ok: false; detail: string };

// Pings the Supabase Auth health endpoint with the project's key. This needs
// no tables, so it works on a brand-new Supabase project.
async function checkSupabase(): Promise<Status> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return {
      ok: false,
      detail:
        "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not set.",
    };
  }

  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: key },
      cache: "no-store",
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

export default async function Home() {
  await connection(); // render per request, not at build time
  const status = await checkSupabase();

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 p-8 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold">CCSE CIPP</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Conference Intelligence &amp; Planning Platform
        </p>
        <div className="mt-6 flex items-center gap-3">
          <span
            className={`h-3 w-3 rounded-full ${status.ok ? "bg-green-500" : "bg-red-500"}`}
          />
          <span className="font-medium">
            Supabase {status.ok ? "connected" : "not connected"}
          </span>
        </div>
        <p className="mt-2 text-sm text-zinc-500">{status.detail}</p>
      </div>
    </main>
  );
}
