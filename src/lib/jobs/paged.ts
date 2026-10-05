// PostgREST caps each response (1,000 rows by default on Supabase), so a plain
// select silently drops everything past the first page. fetchAll() keeps
// asking for the next range until a short page comes back. The query must
// have a stable order (end it with .order("id")) or pages can overlap.

const PAGE = 1000;

export async function fetchAll<T>(
  query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}
