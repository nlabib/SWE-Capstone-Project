// Year and center filters shared by the metrics page and its CSV export.
export function metricsFilter(get: (key: string) => string | null | undefined, today = new Date()) {
  const rawYear = get("year");
  const year = rawYear === "all" ? undefined : Number(rawYear) || today.getFullYear();
  const center = get("center") || undefined;
  return { year, center, today };
}
