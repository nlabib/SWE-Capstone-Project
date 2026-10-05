import type { SupabaseClient } from "@supabase/supabase-js";
import { daysUntil, formatDate, todayIso } from "@/lib/domain";
import type { EmailSender } from "@/lib/email/sender";
import type { Database } from "@/lib/supabase/database.types";
import { appUrl, editionLabel, emailLayout, htmlTable } from "./format";
import { addDays, reminderWindow } from "./schedule";

// Daily alert scan (FR-15, FR-16). Works out which deadline reminders and
// new-conference notices are due, records each as an in-app alert_events row,
// and emails a digest to each recipient. Re-running is safe: dedupe_key keeps
// an alert from firing twice.

export type Db = SupabaseClient<Database>;

/** New conferences added in the last week get a notice (once each). */
const NEW_CONFERENCE_LOOKBACK_DAYS = 7;

export interface PlannedAlert {
  dedupeKey: string;
  kind: "deadline" | "new_conference";
  configId: string;
  configName: string;
  conferenceId: string;
  editionId: string | null;
  deadlineId: string | null;
  centerId: string | null;
  centerCode: string | null;
  windowDays: number | null;
  dueDate: string | null;
  daysLeft: number | null;
  title: string;
  detail: string;
  recipients: string[];
}

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const unique = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];

/** Everything the scan would raise right now that hasn't been raised before. */
export async function planAlerts(db: Db, now = new Date()): Promise<PlannedAlert[]> {
  const today = todayIso(now);
  const configs = check(
    await db
      .from("alert_configurations")
      .select("id, name, kind, reminder_days, center_id, theme_id, deadline_type")
      .eq("is_enabled", true),
  );
  const deadlineConfigs = configs.filter((c) => c.kind === "deadline" && c.reminder_days.length > 0);
  const conferenceConfigs = configs.filter((c) => c.kind === "new_conference");
  if (deadlineConfigs.length === 0 && conferenceConfigs.length === 0) return [];

  const people = check(
    await db.from("profiles").select("id, email, role, center_id").eq("is_active", true).not("email", "is", null),
  );
  const admins = unique(people.filter((p) => p.role === "admin").map((p) => p.email));
  const centerMembers = (centerIds: string[]) =>
    unique(people.filter((p) => p.center_id && centerIds.includes(p.center_id)).map((p) => p.email));

  const planned: PlannedAlert[] = [];

  if (deadlineConfigs.length > 0) {
    const horizon = Math.max(...deadlineConfigs.flatMap((c) => c.reminder_days));
    const deadlines = check(
      await db
        .from("deadlines")
        .select(
          "id, due_date, deadline_type, center_id, owner_id, deadline_types(label), centers(code), conference_editions!inner(id, year, deleted_at, conferences!inner(id, name, acronym, deleted_at, conference_themes(theme_id), conference_center_interests(center_id)))",
        )
        .gte("due_date", today)
        .lte("due_date", addDays(today, horizon))
        .neq("verification_status", "rejected")
        .is("conference_editions.deleted_at", null)
        .is("conference_editions.conferences.deleted_at", null),
    );

    for (const config of deadlineConfigs) {
      for (const d of deadlines) {
        const edition = d.conference_editions;
        const conference = edition.conferences;
        if (config.deadline_type && d.deadline_type !== config.deadline_type) continue;
        if (config.theme_id && !conference.conference_themes.some((t) => t.theme_id === config.theme_id)) continue;
        if (config.center_id) {
          const forCenter =
            d.center_id === config.center_id ||
            (d.center_id == null && conference.conference_center_interests.some((i) => i.center_id === config.center_id));
          if (!forCenter) continue;
        }
        const daysLeft = daysUntil(d.due_date, now);
        const windowDays = reminderWindow(daysLeft, config.reminder_days);
        if (windowDays == null) continue;

        const owner = d.owner_id ? people.find((p) => p.id === d.owner_id)?.email : null;
        const type = d.deadline_types?.label ?? "Deadline";
        planned.push({
          dedupeKey: `deadline:${config.id}:${d.id}:${windowDays}:${d.due_date}`,
          kind: "deadline",
          configId: config.id,
          configName: config.name,
          conferenceId: conference.id,
          editionId: edition.id,
          deadlineId: d.id,
          centerId: d.center_id,
          centerCode: d.centers?.code ?? null,
          windowDays,
          dueDate: d.due_date,
          daysLeft,
          title: `${editionLabel(conference, edition.year)}: ${type}`,
          detail: `${type} on ${formatDate(d.due_date)}, ${daysLeft === 0 ? "today" : `${daysLeft} days left`} (${d.centers?.code ?? "all centers"})`,
          recipients: unique([owner, ...admins]),
        });
      }
    }
  }

  if (conferenceConfigs.length > 0) {
    const since = new Date(now.getTime() - NEW_CONFERENCE_LOOKBACK_DAYS * 86_400_000).toISOString();
    const conferences = check(
      await db
        .from("conferences")
        .select("id, name, acronym, created_at, conference_themes(theme_id), conference_center_interests(center_id, centers(code))")
        .is("deleted_at", null)
        .gte("created_at", since),
    );
    for (const config of conferenceConfigs) {
      for (const c of conferences) {
        const interests = c.conference_center_interests;
        if (config.theme_id && !c.conference_themes.some((t) => t.theme_id === config.theme_id)) continue;
        if (config.center_id && !interests.some((i) => i.center_id === config.center_id)) continue;
        const centerIds = config.center_id ? [config.center_id] : interests.map((i) => i.center_id);
        const codes = interests.map((i) => i.centers?.code).filter((x): x is string => !!x);
        planned.push({
          dedupeKey: `new_conference:${config.id}:${c.id}`,
          kind: "new_conference",
          configId: config.id,
          configName: config.name,
          conferenceId: c.id,
          editionId: null,
          deadlineId: null,
          centerId: config.center_id,
          centerCode: config.center_id ? (interests.find((i) => i.center_id === config.center_id)?.centers?.code ?? null) : null,
          windowDays: null,
          dueDate: null,
          daysLeft: null,
          title: `New conference: ${editionLabel(c, null)}${c.acronym && c.acronym !== c.name ? ` (${c.name})` : ""}`,
          detail: `Added ${formatDate(c.created_at)}${codes.length ? `, relevant to ${codes.join(", ")}` : ""}`,
          recipients: centerMembers(centerIds),
        });
      }
    }
  }

  if (planned.length === 0) return [];

  // Drop anything already raised.
  const seen = new Set<string>();
  const keys = planned.map((p) => p.dedupeKey);
  for (let i = 0; i < keys.length; i += 100) {
    const rows = check(await db.from("alert_events").select("dedupe_key").in("dedupe_key", keys.slice(i, i + 100)));
    rows.forEach((r) => seen.add(r.dedupe_key));
  }
  return planned.filter((p) => !seen.has(p.dedupeKey));
}

export interface AlertEmail {
  to: string;
  kind: "deadline_alerts" | "new_conferences";
  subject: string;
  html: string;
  text: string;
  alerts: PlannedAlert[];
}

/** One digest email per recipient per kind. */
export function buildAlertEmails(alerts: PlannedAlert[], env?: Record<string, string | undefined>): AlertEmail[] {
  const link = appUrl(env);
  const byKey = new Map<string, AlertEmail>();
  for (const alert of alerts) {
    for (const to of alert.recipients) {
      const kind = alert.kind === "deadline" ? "deadline_alerts" : "new_conferences";
      const key = `${kind}:${to.toLowerCase()}`;
      const email = byKey.get(key) ?? { to, kind, subject: "", html: "", text: "", alerts: [] };
      email.alerts.push(alert);
      byKey.set(key, email);
    }
  }

  for (const email of byKey.values()) {
    const n = email.alerts.length;
    if (email.kind === "deadline_alerts") {
      const rows = [...email.alerts].sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
      email.subject = `Conference deadline reminder${n === 1 ? "" : `s (${n})`}`;
      email.html = emailLayout({
        title: "Upcoming conference deadlines",
        intro: `${n} deadline${n === 1 ? " has" : "s have"} reached a reminder window.`,
        body: htmlTable(
          ["Conference", "Deadline", "Date", "Days left", "Center"],
          rows.map((a) => [a.title.split(": ")[0], a.title.split(": ").slice(1).join(": "), formatDate(a.dueDate), a.daysLeft === 0 ? "Today" : a.daysLeft, a.centerCode ?? "All"]),
        ),
        footer: "You get these because you own the deadline or administer the CCSE conference planner.",
        link: link && `${link}/deadlines`,
      });
      email.text = [
        "Upcoming conference deadlines",
        "",
        ...rows.map((a) => `- ${a.title}: ${a.detail}`),
        ...(link ? ["", `${link}/deadlines`] : []),
      ].join("\n");
    } else {
      email.subject = n === 1 ? email.alerts[0].title : `${n} new conferences in the catalog`;
      email.html = emailLayout({
        title: "New conferences in the catalog",
        intro: `${n} conference${n === 1 ? " was" : "s were"} added that may interest your center.`,
        body: htmlTable(["Conference", "Details"], email.alerts.map((a) => [a.title.replace(/^New conference: /, ""), a.detail])),
        footer: "You get these because your account is linked to a center that showed interest.",
        link: link && `${link}/catalog`,
      });
      email.text = [
        "New conferences in the catalog",
        "",
        ...email.alerts.map((a) => `- ${a.title.replace(/^New conference: /, "")}: ${a.detail}`),
        ...(link ? ["", `${link}/catalog`] : []),
      ].join("\n");
    }
  }
  return [...byKey.values()];
}

export interface AlertRunSummary {
  alertsRaised: number;
  emailsSent: number;
  emailsSkipped: number;
  emailsFailed: number;
  emailNote?: string;
}

/** Raise and email everything planAlerts finds. Needs the service-role client. */
export async function runAlerts(db: Db, sender: EmailSender, now = new Date()): Promise<AlertRunSummary> {
  const planned = await planAlerts(db, now);
  const summary: AlertRunSummary = { alertsRaised: 0, emailsSent: 0, emailsSkipped: 0, emailsFailed: 0 };
  if (planned.length === 0) return summary;

  // ignoreDuplicates returns only rows this run inserted, so a concurrent run
  // can't email the same alert twice.
  const inserted = check(
    await db
      .from("alert_events")
      .upsert(
        planned.map((p) => ({
          dedupe_key: p.dedupeKey,
          kind: p.kind,
          alert_configuration_id: p.configId,
          deadline_id: p.deadlineId,
          conference_id: p.conferenceId,
          edition_id: p.editionId,
          center_id: p.centerId,
          window_days: p.windowDays,
          due_date: p.dueDate,
          title: p.title,
          detail: p.detail,
        })),
        { onConflict: "dedupe_key", ignoreDuplicates: true },
      )
      .select("id, dedupe_key"),
  );
  const ids = new Map(inserted.map((r) => [r.dedupe_key, r.id]));
  const raised = planned.filter((p) => ids.has(p.dedupeKey));
  summary.alertsRaised = raised.length;

  const deliveries: Database["public"]["Tables"]["email_deliveries"]["Insert"][] = [];
  for (const email of buildAlertEmails(raised)) {
    const result = await sender.send({ to: email.to, subject: email.subject, html: email.html, text: email.text });
    if (result.status === "sent") summary.emailsSent++;
    else if (result.status === "skipped") {
      summary.emailsSkipped++;
      summary.emailNote = result.reason;
    } else summary.emailsFailed++;
    deliveries.push({
      kind: email.kind,
      recipient_email: email.to,
      subject: email.subject,
      status: result.status,
      provider: sender.provider,
      provider_message_id: result.status === "sent" ? result.id : null,
      error: result.status === "failed" ? result.error : result.status === "skipped" ? result.reason : null,
      alert_event_ids: email.alerts.map((a) => ids.get(a.dedupeKey)!),
    });
  }
  if (deliveries.length) check(await db.from("email_deliveries").insert(deliveries).select("id"));
  return summary;
}
