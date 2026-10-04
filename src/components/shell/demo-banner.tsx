import { USING_DEMO_DATA } from "@/lib/data";

export function DemoBanner() {
  if (!USING_DEMO_DATA) return null;
  return (
    <div role="note" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 sm:px-8">
      Demo data: these screens show placeholder records until the database is connected. Names come from
      the sponsor&apos;s list; dates, costs and statuses are not real.
    </div>
  );
}
