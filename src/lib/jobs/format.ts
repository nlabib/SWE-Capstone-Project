// Shared pieces for the job emails. Email clients ignore <style> blocks and
// external CSS, so everything is inline.

export function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** "NeurIPS 2027" style label. Matches editionName() in src/lib/data.ts. */
export function editionLabel(conference: { name: string; acronym: string | null } | null, year: number | null) {
  const name = conference?.acronym || conference?.name || "Unknown conference";
  return year == null ? name : `${name} ${year}`;
}

/** Base URL of the deployed app, for links in emails. */
export function appUrl(env: Record<string, string | undefined> = process.env): string | null {
  const explicit = env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercel ? `https://${vercel}` : null;
}

const CELL = "padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:left;vertical-align:top;font-size:13px;";

export function htmlTable(head: string[], rows: (string | number | null)[][]): string {
  const th = head.map((h) => `<th style="${CELL}color:#6b7280;font-weight:600;">${escapeHtml(h)}</th>`).join("");
  const body = rows
    .map((r) => `<tr>${r.map((c) => `<td style="${CELL}">${escapeHtml(c ?? "—")}</td>`).join("")}</tr>`)
    .join("");
  return `<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;margin:4px 0 16px;">${
    `<thead><tr>${th}</tr></thead>`
  }<tbody>${body}</tbody></table>`;
}

export function emailLayout({ title, intro, body, footer, link }: {
  title: string;
  intro: string;
  body: string;
  footer: string;
  link: string | null;
}): string {
  const open = link
    ? `<p style="margin:16px 0;"><a href="${escapeHtml(link)}" style="color:#1d4ed8;">Open the CCSE conference planner</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f9fafb;font-family:Arial,Helvetica,sans-serif;color:#111827;">
<div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;padding:24px;">
<h1 style="font-size:18px;margin:0 0 8px;">${escapeHtml(title)}</h1>
<p style="font-size:14px;color:#374151;margin:0 0 16px;">${escapeHtml(intro)}</p>
${body}${open}
<p style="font-size:12px;color:#6b7280;margin:16px 0 0;">${escapeHtml(footer)}</p>
</div></body></html>`;
}
