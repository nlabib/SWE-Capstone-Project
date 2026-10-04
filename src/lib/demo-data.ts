import type {
  ActionItem,
  Conference,
  ConferenceEdition,
  Deadline,
  FollowUpAction,
  PlanningRecord,
  ReportSubscription,
} from "./domain";

// Placeholder records so the screens can be reviewed before the database
// tables exist. Conference names come from the sponsor's list of previously
// attended conferences; every date, cost and status below is made up for the
// demo and is labelled as such in the UI. Replace with Supabase queries in
// src/lib/data.ts once the schema lands.

/** ISO date `days` from today, so demo deadlines always look upcoming. */
function fromToday(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const conferences: Conference[] = [
  {
    id: "mit-urtc",
    name: "MIT Undergraduate Research Technology Conference",
    acronym: "MIT URTC",
    organizer: null,
    officialWebsite: null,
    description: "Previously attended conference listed in sponsor materials.",
    recurring: true,
    themes: ["Software Engineering", "AI"],
    centers: "CAC",
    active: true,
  },
  {
    id: "asa-sdss",
    name: "ASA Symposium on Data Science and Statistics",
    acronym: "SDSS",
    organizer: "American Statistical Association",
    officialWebsite: null,
    description: "Previously attended conference listed in sponsor materials.",
    recurring: true,
    themes: ["Data Science", "Statistics"],
    centers: "CDSA",
    active: true,
  },
  {
    id: "ncur",
    name: "National Conference on Undergraduate Research",
    acronym: "NCUR",
    organizer: null,
    officialWebsite: null,
    description: "Previously attended conference listed in sponsor materials.",
    recurring: true,
    themes: ["Undergraduate Research"],
    centers: "Both",
    active: true,
  },
  {
    id: "neurips",
    name: "Conference on Neural Information Processing Systems",
    acronym: "NeurIPS",
    organizer: null,
    officialWebsite: null,
    description: null,
    recurring: true,
    themes: ["AI", "Data Science"],
    centers: "Both",
    active: true,
  },
];

export const editions: ConferenceEdition[] = [
  {
    id: "mit-urtc-2026",
    conferenceId: "mit-urtc",
    year: 2026,
    startDate: null,
    endDate: null,
    location: null,
    format: "Unknown",
    editionWebsite: null,
    informationStatus: "Needs Verification",
    sourceUrl: null,
    lastVerifiedAt: null,
  },
  {
    id: "asa-sdss-2026",
    conferenceId: "asa-sdss",
    year: 2026,
    startDate: null,
    endDate: null,
    location: null,
    format: "In Person",
    editionWebsite: null,
    informationStatus: "Complete",
    sourceUrl: null,
    lastVerifiedAt: null,
  },
  {
    id: "asa-sdss-2027",
    conferenceId: "asa-sdss",
    year: 2027,
    startDate: null,
    endDate: null,
    location: null,
    format: "Unknown",
    editionWebsite: null,
    informationStatus: "Partial Information Available",
    sourceUrl: null,
    lastVerifiedAt: null,
  },
  {
    id: "ncur-2026",
    conferenceId: "ncur",
    year: 2026,
    startDate: null,
    endDate: null,
    location: null,
    format: "In Person",
    editionWebsite: null,
    informationStatus: "Complete",
    sourceUrl: null,
    lastVerifiedAt: null,
  },
  {
    id: "ncur-2027",
    conferenceId: "ncur",
    year: 2027,
    startDate: null,
    endDate: null,
    location: null,
    format: "Unknown",
    editionWebsite: null,
    informationStatus: "Information Not Yet Published",
    sourceUrl: null,
    lastVerifiedAt: null,
  },
  {
    id: "neurips-2027",
    conferenceId: "neurips",
    year: 2027,
    startDate: null,
    endDate: null,
    location: null,
    format: "Unknown",
    editionWebsite: null,
    informationStatus: "Information Not Yet Published",
    sourceUrl: null,
    lastVerifiedAt: null,
  },
];

export const deadlines: Deadline[] = [
  {
    id: "d1",
    editionId: "asa-sdss-2027",
    type: "Call for Papers",
    date: fromToday(60),
    center: "CDSA",
    verification: "Needs Verification",
    alertWindowsDays: [90, 60, 30, 14, 7],
  },
  {
    id: "d2",
    editionId: "mit-urtc-2026",
    type: "Abstract Submission",
    date: fromToday(30),
    center: "CAC",
    verification: "Verified",
    alertWindowsDays: [30, 14, 7],
  },
  {
    id: "d3",
    editionId: "asa-sdss-2027",
    type: "Early Registration",
    date: fromToday(14),
    center: "CDSA",
    verification: "Verified",
    alertWindowsDays: [30, 14],
  },
  {
    id: "d4",
    editionId: "mit-urtc-2026",
    type: "Internal Travel Approval",
    date: fromToday(7),
    center: "Both",
    verification: "Internal",
    alertWindowsDays: [30, 14, 7],
  },
];

export const planningRecords: PlanningRecord[] = [
  {
    id: "p1",
    editionId: "mit-urtc-2026",
    center: "CAC",
    status: "Tentatively Planned",
    registration: 450,
    travel: 600,
    lodging: 750,
    other: 100,
    fundingSource: null,
    expectedAttendees: 3,
  },
  {
    id: "p2",
    editionId: "asa-sdss-2027",
    center: "CDSA",
    status: "Under Evaluation",
    registration: null,
    travel: null,
    lodging: null,
    other: null,
    fundingSource: null,
    expectedAttendees: null,
  },
  {
    id: "p3",
    editionId: "ncur-2026",
    center: "CAC",
    status: "Attended",
    registration: 300,
    travel: 900,
    lodging: 1200,
    other: 150,
    fundingSource: null,
    expectedAttendees: 4,
  },
];

export const reportSubscriptions: ReportSubscription[] = [
  {
    id: "r1",
    recipient: "CAC Director",
    center: "CAC",
    frequency: "Monthly",
    period: "Next 90 days",
    enabled: true,
  },
  {
    id: "r2",
    recipient: "CDSA Director",
    center: "CDSA",
    frequency: "Monthly",
    period: "Next 90 days",
    enabled: true,
  },
];

export const followUps: FollowUpAction[] = [
  {
    id: "f1",
    editionId: "ncur-2026",
    action: "Share student research contacts with faculty mentors",
    owner: "Program Coordinator",
    dueDate: fromToday(21),
    status: "Open",
  },
];

export const actionQueue: ActionItem[] = [
  {
    id: "a1",
    label: "NeurIPS 2027 edition check",
    center: "Both",
    informationStatus: "Information Not Yet Published",
    nextAction: "Recheck official site later",
    href: "/catalog/neurips",
  },
  {
    id: "a2",
    label: "MIT URTC 2026",
    center: "CAC",
    informationStatus: "Needs Verification",
    nextAction: "Review candidate information",
    href: "/catalog/mit-urtc",
  },
  {
    id: "a3",
    label: "ASA SDSS 2027",
    center: "CDSA",
    informationStatus: "Partial Information Available",
    nextAction: "Verify next edition",
    href: "/catalog/asa-sdss",
  },
];
