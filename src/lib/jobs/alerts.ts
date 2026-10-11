import type { SupabaseClient } from "@supabase/supabase-js";
import { daysUntil, formatDate, todayIso } from "@/lib/domain";
import type { EmailSender } from "@/lib/email/sender";
import { DisabledChat, type ChatSender } from "@/lib/messaging/chat";
import type { Database } from "@/lib/supabase/database.types";
import { appUrl, editionLabel, emailLayout, htmlTable } from "./format";
import { fetchAll } from "./paged";
import { addDays, reminderWindow } from "./schedule";

// Daily alert scan (FR-15, FR-16, FR-31). Works out which deadline
// reminders, escalations and new-conference notices are due, records each as an in-app alert_events row,
// and emails a digest to each recipient. Re-running is safe: dedupe_key keeps
// an alert from firing twice, and email_deliveries records who has been
// told, so a later run retries only the recipients a failed or cut-short run
// missed.

export type Db = SupabaseClient<Database>;

/** Participation that still has deadlines to meet; matches ACTIVE_PARTICIPATION. */
const GOING = ["requested", "recommended", "approved", "attended"] as const;

/** New conferences added in the last week get a notice (once each). */
const NEW_CONFERENCE_LOOKBACK_DAYS = 7;

/**
 * An alert raised at least this long ago whose email didn't reach someone is
 * retried on the next run. Longer than any run can last, so a run never
 * re-sends what another run is still sending.
 */
const RETRY_AFTER_MS = 15 * 60 * 1000;

export interface PlannedAlert {
  dedupeKey: string;
  kind: "deadline" | "new_conference" | "escalation";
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
  /** Escalations: who is going, "Name (CENTER)". */
  going?: string[];
}

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

const unique = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];

/** Everything the scan would raise right now that hasn't been raised before. */
export async function planAlerts(db: Db, now = new Date()): Promise<PlannedAlert[]> {
  const due = await planDueAlerts(db, now);
  const raised = await raisedEvents(db, due.map((p) => p.dedupeKey));
  return due.filter((p) => !raised.has(p.dedupeKey));
}

/** Every alert that is due right now, whether or not an earlier run raised it. */
async function planDueAlerts(db: Db, now: Date): Promise<PlannedAlert[]> {
  const today = todayIso(now);
  const configs = check(
    await db
      .from("alert_configurations")
      .select("id, name, kind, reminder_days, center_id, theme_id, deadline_type")
      .eq("is_enabled", true),
  );
  const deadlineConfigs = configs.filter((c) => c.kind === "deadline" && c.reminder_days.length > 0);
  const escalationConfigs = configs.filter((c) => c.kind === "escalation" && c.reminder_days.length > 0);
  const conferenceConfigs = configs.filter((c) => c.kind === "new_conference");
  if (deadlineConfigs.length === 0 && escalationConfigs.length === 0 && conferenceConfigs.length === 0) return [];

  const people = await fetchAll((from, to) =>
    db
      .from("profiles")
      .select("id, email, full_name, role, center_id")
      .eq("is_active", true)
      .not("email", "is", null)
      .order("id")
      .range(from, to),
  );
  const admins = unique(people.filter((p) => p.role === "admin").map((p) => p.email));
  const centerMembers = (centerIds: string[]) =>
    unique(people.filter((p) => p.center_id && centerIds.includes(p.center_id)).map((p) => p.email));

  const planned: PlannedAlert[] = [];

  const timedConfigs = [...deadlineConfigs, ...escalationConfigs];
  if (timedConfigs.length > 0) {
    const horizon = Math.max(...timedConfigs.flatMap((c) => c.reminder_days));
    const deadlines = await fetchAll((from, to) =>
      db
        .from("deadlines")
        .select(
          "id, due_date, deadline_type, center_id, owner_id, deadline_types(label), centers(code), conference_editions!inner(id, year, deleted_at, conferences!inner(id, name, acronym, deleted_at, conference_themes(theme_id), conference_center_interests(center_id)))",
        )
        .gte("due_date", today)
        .lte("due_date", addDays(today, horizon))
        .neq("verification_status", "rejected")
        .is("completed_at", null)
        .is("conference_editions.deleted_at", null)
        .is("conference_editions.conferences.deleted_at", null)
        .order("id")
        .range(from, to),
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

    const escalationHorizon = addDays(today, Math.max(0, ...escalationConfigs.flatMap((c) => c.reminder_days)));
    const soon = escalationConfigs.length ? deadlines.filter((d) => d.due_date <= escalationHorizon) : [];
    if (soon.length > 0) {
      const requests = await fetchAll((from, to) =>
        db
          .from("participation_requests")
          .select("edition_id, person_id, supervisor_id, center_id, centers(code)")
          .in("status", [...GOING])
          .in("edition_id", unique(soon.map((d) => d.conference_editions.id)))
          .order("id")
          .range(from, to),
      );
      planned.push(...planEscalations(escalationConfigs, soon, requests, people, now));
    }
  }

  if (conferenceConfigs.length > 0) {
    const since = new Date(now.getTime() - NEW_CONFERENCE_LOOKBACK_DAYS * 86_400_000).toISOString();
    const conferences = await fetchAll((from, to) =>
      db
        .from("conferences")
        .select("id, name, acronym, created_at, conference_themes(theme_id), conference_center_interests(center_id, centers(code))")
        .is("deleted_at", null)
        .gte("created_at", since)
        .order("id")
        .range(from, to),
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

  return planned;
}

type Config = { id: string; name: string; reminder_days: number[]; center_id: string | null; deadline_type: string | null };
type Person = { id: string; email: string | null; full_name: string | null; role: string; center_id: string | null };
type Request = { edition_id: string; person_id: string; supervisor_id: string | null; center_id: string; centers: { code: string } | null };
type DueDeadline = {
  id: string;
  due_date: string;
  deadline_type: string;
  center_id: string | null;
  deadline_types: { label: string } | null;
  centers: { code: string } | null;
  conference_editions: { id: string; year: number; conferences: { id: string; name: string; acronym: string | null } };
};

/**
 * Escalations (FR-31): a deadline inside an escalation window that nobody
 * has marked done goes to the supervisors of the people going and to the
 * coordinators of their centers. A deadline nobody is going for is skipped,
 * unless it belongs to one center, whose coordinators still hear about it.
 */
export function planEscalations(
  configs: Config[],
  deadlines: DueDeadline[],
  requests: Request[],
  people: Person[],
  now: Date,
): PlannedAlert[] {
  const planned: PlannedAlert[] = [];
  const name = (id: string) => {
    const p = people.find((x) => x.id === id);
    return p?.full_name || p?.email || "Someone";
  };
  for (const config of configs) {
    for (const d of deadlines) {
      if (config.deadline_type && d.deadline_type !== config.deadline_type) continue;
      const edition = d.conference_editions;
      const going = requests.filter(
        (r) =>
          r.edition_id === edition.id &&
          (!d.center_id || r.center_id === d.center_id) &&
          (!config.center_id || r.center_id === config.center_id),
      );
      const centers = d.center_id ? [d.center_id] : unique(going.map((r) => r.center_id));
      if (config.center_id && !centers.includes(config.center_id)) continue;
      if (going.length === 0 && !d.center_id) continue;
      const daysLeft = daysUntil(d.due_date, now);
      const windowDays = reminderWindow(daysLeft, config.reminder_days);
      if (windowDays == null) continue;

      const forCenters = config.center_id ? [config.center_id] : centers;
      const supervisors = going.map((r) => (r.supervisor_id ? people.find((p) => p.id === r.supervisor_id)?.email : null));
      const coordinators = people.filter((p) => p.role === "coordinator" && p.center_id && forCenters.includes(p.center_id)).map((p) => p.email);
      const type = d.deadline_types?.label ?? "Deadline";
      const goingNames = going.map((r) => `${name(r.person_id)} (${r.centers?.code ?? "?"})`).sort();
      const when = daysLeft === 0 ? "due today" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`;
      planned.push({
        dedupeKey: `escalation:${config.id}:${d.id}:${windowDays}:${d.due_date}`,
        kind: "escalation",
        configId: config.id,
        configName: config.name,
        conferenceId: edition.conferences.id,
        editionId: edition.id,
        deadlineId: d.id,
        centerId: d.center_id,
        centerCode: d.centers?.code ?? null,
        windowDays,
        dueDate: d.due_date,
        daysLeft,
        title: `${editionLabel(edition.conferences, edition.year)}: ${type} not done`,
        detail: `${type} on ${formatDate(d.due_date)}, ${when}, not marked done.${goingNames.length ? ` Going: ${goingNames.join(", ")}.` : ""}`,
        recipients: unique([...supervisors, ...coordinators]),
        going: goingNames,
      });
    }
  }
  return planned;
}

/** The alert_events rows already raised for these dedupe keys. */
async function raisedEvents(db: Db, keys: string[]): Promise<Map<string, { id: string; createdAt: string }>> {
  const raised = new Map<string, { id: string; createdAt: string }>();
  for (let i = 0; i < keys.length; i += 100) {
    const rows = check(await db.from("alert_events").select("id, dedupe_key, created_at").in("dedupe_key", keys.slice(i, i + 100)));
    rows.forEach((r) => raised.set(r.dedupe_key, { id: r.id, createdAt: r.created_at }));
  }
  return raised;
}

/** "recipient|alert event id" pairs that already got an email (or were skipped for lack of a key). */
async function deliveredPairs(db: Db, eventIds: string[]): Promise<Set<string>> {
  const done = new Set<string>();
  for (let i = 0; i < eventIds.length; i += 100) {
    const rows = check(
      await db
        .from("email_deliveries")
        .select("recipient_email, alert_event_ids")
        .in("status", ["sent", "skipped"])
        .overlaps("alert_event_ids", eventIds.slice(i, i + 100)),
    );
    for (const r of rows) for (const id of r.alert_event_ids) done.add(`${r.recipient_email.toLowerCase()}|${id}`);
  }
  return done;
}

export interface AlertEmail {
  to: string;
  kind: "deadline_alerts" | "new_conferences" | "escalations";
  subject: string;
  html: string;
  text: string;
  alerts: PlannedAlert[];
}

const EMAIL_KIND = { deadline: "deadline_alerts", escalation: "escalations", new_conference: "new_conferences" } as const;

/** One digest email per recipient per kind. */
export function buildAlertEmails(alerts: PlannedAlert[], env?: Record<string, string | undefined>): AlertEmail[] {
  const link = appUrl(env);
  const byKey = new Map<string, AlertEmail>();
  for (const alert of alerts) {
    for (const to of alert.recipients) {
      const kind = EMAIL_KIND[alert.kind];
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
    } else if (email.kind === "escalations") {
      const rows = [...email.alerts].sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
      email.subject = n === 1 ? `Not done yet: ${email.alerts[0].title.replace(/ not done$/, "")}` : `${n} conference deadlines not done yet`;
      email.html = emailLayout({
        title: "Conference deadlines that aren't done yet",
        intro: `${n} deadline${n === 1 ? " is" : "s are"} close and not marked done. Please check in with the people going.`,
        body: htmlTable(
          ["Conference", "Deadline", "Date", "Days left", "Going"],
          rows.map((a) => [
            a.title.split(": ")[0],
            a.title.split(": ").slice(1).join(": ").replace(/ not done$/, ""),
            formatDate(a.dueDate),
            a.daysLeft === 0 ? "Today" : a.daysLeft,
            a.going?.length ? a.going.join(", ") : (a.centerCode ?? "—"),
          ]),
        ),
        footer: "You get these because you supervise someone going to the conference or coordinate their center. A coordinator or the research office marks the deadline done on the Deadlines page to stop them.",
        link: link && `${link}/deadlines`,
      });
      email.text = [
        "Conference deadlines that aren't done yet",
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

/**
 * Earlier alerts narrowed to the recipients who haven't had them yet; alerts
 * everyone already got are dropped. `delivered` holds "recipient|event id".
 */
export function owedRetries(
  stale: PlannedAlert[],
  raised: Map<string, { id: string }>,
  delivered: Set<string>,
): PlannedAlert[] {
  const out: PlannedAlert[] = [];
  for (const p of stale) {
    const id = raised.get(p.dedupeKey)?.id;
    if (!id) continue;
    const owed = p.recipients.filter((to) => !delivered.has(`${to.toLowerCase()}|${id}`));
    if (owed.length) out.push({ ...p, recipients: owed });
  }
  return out;
}

export interface AlertRunSummary {
  alertsRaised: number;
  /** Alerts from earlier runs re-sent to recipients those runs missed. */
  alertsRetried: number;
  emailsSent: number;
  emailsSkipped: number;
  emailsFailed: number;
  emailNote?: string;
  /** Team chat digest of the new alerts: sent, skipped (no webhook) or failed. */
  chat?: "sent" | "skipped" | "failed";
  chatNote?: string;
}

/** The team-chat digest for a run's new alerts, or null when there are none. */
export function alertChatMessage(alerts: PlannedAlert[], env?: Record<string, string | undefined>) {
  if (alerts.length === 0) return null;
  const order = { escalation: 0, deadline: 1, new_conference: 2 } as const;
  const sorted = [...alerts].sort((a, b) => order[a.kind] - order[b.kind] || (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
  const link = appUrl(env);
  return {
    title: `CCSE conference alerts: ${alerts.length} new`,
    lines: sorted.map((a) => `${a.title}. ${a.detail}`),
    link: link && `${link}/deadlines`,
  };
}

/**
 * Raise and email everything due, and retry earlier alerts for anyone whose
 * email failed or was never attempted. Needs the service-role client.
 */
export async function runAlerts(
  db: Db,
  sender: EmailSender,
  now = new Date(),
  chat: ChatSender = new DisabledChat(),
): Promise<AlertRunSummary> {
  const due = await planDueAlerts(db, now);
  const summary: AlertRunSummary = { alertsRaised: 0, alertsRetried: 0, emailsSent: 0, emailsSkipped: 0, emailsFailed: 0 };
  if (due.length === 0) return summary;

  const earlier = await raisedEvents(db, due.map((p) => p.dedupeKey));
  const fresh = due.filter((p) => !earlier.has(p.dedupeKey));

  // ignoreDuplicates returns only rows this run inserted, so a concurrent run
  // can't email the same new alert twice.
  const inserted = fresh.length
    ? check(
        await db
          .from("alert_events")
          .upsert(
            fresh.map((p) => ({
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
      )
    : [];
  const ids = new Map(inserted.map((r) => [r.dedupe_key, r.id]));
  const raised = fresh.filter((p) => ids.has(p.dedupeKey));
  summary.alertsRaised = raised.length;

  // Earlier alerts, old enough that their run has finished, still owed to someone.
  const stale = due.filter((p) => {
    const e = earlier.get(p.dedupeKey);
    return e && now.getTime() - Date.parse(e.createdAt) >= RETRY_AFTER_MS;
  });
  const delivered = await deliveredPairs(db, stale.map((p) => earlier.get(p.dedupeKey)!.id));
  const retries = owedRetries(stale, earlier, delivered);
  for (const p of retries) ids.set(p.dedupeKey, earlier.get(p.dedupeKey)!.id);
  summary.alertsRetried = retries.length;

  for (const email of buildAlertEmails([...raised, ...retries])) {
    const result = await sender.send({ to: email.to, subject: email.subject, html: email.html, text: email.text });
    if (result.status === "sent") summary.emailsSent++;
    else if (result.status === "skipped") {
      summary.emailsSkipped++;
      summary.emailNote = result.reason;
    } else summary.emailsFailed++;
    // Record each send as it happens, so a run cut short still knows who was told.
    check(
      await db
        .from("email_deliveries")
        .insert({
          kind: email.kind,
          recipient_email: email.to,
          subject: email.subject,
          status: result.status,
          provider: sender.provider,
          provider_message_id: result.status === "sent" ? result.id : null,
          error: result.status === "failed" ? result.error : result.status === "skipped" ? result.reason : null,
          alert_event_ids: email.alerts.map((a) => ids.get(a.dedupeKey)!),
        })
        .select("id"),
    );
  }

  // New alerts only, so a re-run or retry never posts the same alert twice.
  const message = alertChatMessage(raised);
  if (message) {
    const result = await chat.post(message);
    summary.chat = result.status;
    if (result.status === "skipped") summary.chatNote = result.reason;
    if (result.status === "failed") summary.chatNote = result.error;
  }
  return summary;
}
