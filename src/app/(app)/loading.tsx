// Shown while a signed-in page loads its data, so a click always gets an
// immediate response.
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Loading…</span>
      <div className="h-7 w-64 rounded-md bg-zinc-200" />
      <div className="mt-2 h-4 w-96 max-w-full rounded bg-zinc-200/70" />
      <div className="mt-8 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-28 rounded-xl border border-line bg-white" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="h-80 rounded-xl border border-line bg-white" />
        <div className="h-80 rounded-xl border border-line bg-white" />
      </div>
    </div>
  );
}
