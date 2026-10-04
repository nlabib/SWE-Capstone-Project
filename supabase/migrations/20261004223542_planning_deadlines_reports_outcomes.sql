-- CCSE-CIPP: evaluation, planning/budget, deadlines/alerts, director
-- reports, outcomes and follow-up (SDS 4.6-4.10; FR-10..23).
--
-- Status vocabularies the sponsor still has to finalise (planning statuses,
-- deadline types) are lookup tables so admins can edit them without a
-- migration. Selection criteria weights stay NULL until the sponsor sets them.

create type public.report_frequency as enum ('weekly', 'biweekly', 'monthly', 'quarterly');
create type public.follow_up_status as enum ('open', 'in_progress', 'done', 'cancelled');
create type public.attend_again as enum ('yes', 'no', 'maybe');

-- ---------------------------------------------------------------------------
-- Selection framework (FR-10)
-- ---------------------------------------------------------------------------
create table public.evaluation_criteria (
  id          uuid primary key default gen_random_uuid(),
  center_id   uuid references public.centers (id) on delete cascade,  -- NULL = applies to all centers
  name        text not null,
  description text,
  weight      numeric(6, 3) check (weight >= 0),   -- NULL until sponsor-approved
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index evaluation_criteria_center_idx on public.evaluation_criteria (center_id);

create table public.edition_evaluations (
  id                uuid primary key default gen_random_uuid(),
  edition_id        uuid not null references public.conference_editions (id) on delete cascade,
  center_id         uuid not null references public.centers (id) on delete restrict,
  criteria_snapshot jsonb not null default '[]'::jsonb,  -- [{criterion_id, name, weight, score, note}]
  strategic_fit     text,
  assessment        text,
  rationale         text,
  reviewer_id       uuid references public.profiles (id) on delete set null default auth.uid(),
  evaluated_at      timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index edition_evaluations_edition_idx on public.edition_evaluations (edition_id);
create index edition_evaluations_center_idx on public.edition_evaluations (center_id);
create index edition_evaluations_reviewer_idx on public.edition_evaluations (reviewer_id);

-- ---------------------------------------------------------------------------
-- Planning & budget (FR-12, FR-13). Planning, not accounting.
-- ---------------------------------------------------------------------------
create table public.planning_statuses (
  code        text primary key,
  label       text not null,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.planning_records (
  id                     uuid primary key default gen_random_uuid(),
  edition_id             uuid not null references public.conference_editions (id) on delete cascade,
  center_id              uuid not null references public.centers (id) on delete restrict,
  status_code            text not null default 'identified' references public.planning_statuses (code) on update cascade,
  registration_cost      numeric(10, 2) check (registration_cost >= 0),
  airfare_mileage_cost   numeric(10, 2) check (airfare_mileage_cost >= 0),
  lodging_cost           numeric(10, 2) check (lodging_cost >= 0),
  other_cost             numeric(10, 2) check (other_cost >= 0),
  estimated_total        numeric(12, 2) generated always as (
    coalesce(registration_cost, 0) + coalesce(airfare_mileage_cost, 0)
    + coalesce(lodging_cost, 0) + coalesce(other_cost, 0)
  ) stored,
  funding_source         text,
  expected_attendees     integer check (expected_attendees >= 0),
  budget_period          text,          -- e.g. 'FY2027'
  notes                  text,
  created_by             uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_by             uuid references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (edition_id, center_id)
);
create index planning_records_center_idx on public.planning_records (center_id);
create index planning_records_status_idx on public.planning_records (status_code);
create index planning_records_created_by_idx on public.planning_records (created_by);
create index planning_records_updated_by_idx on public.planning_records (updated_by);

-- ---------------------------------------------------------------------------
-- Deadlines & alerts (FR-14, FR-15, FR-16)
-- ---------------------------------------------------------------------------
create table public.deadline_types (
  code        text primary key,
  label       text not null,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.deadlines (
  id                  uuid primary key default gen_random_uuid(),
  edition_id          uuid not null references public.conference_editions (id) on delete cascade,
  deadline_type       text not null references public.deadline_types (code) on update cascade,
  due_date            date not null,
  center_id           uuid references public.centers (id) on delete set null,
  owner_id            uuid references public.profiles (id) on delete set null,
  verification_status public.verification_status not null default 'unverified',
  source_evidence_id  uuid references public.source_evidence (id) on delete set null,
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index deadlines_due_date_idx on public.deadlines (due_date);
create index deadlines_edition_idx on public.deadlines (edition_id);
create index deadlines_type_idx on public.deadlines (deadline_type);
create index deadlines_center_idx on public.deadlines (center_id);
create index deadlines_owner_idx on public.deadlines (owner_id);
create index deadlines_source_idx on public.deadlines (source_evidence_id);

create table public.alert_configurations (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  kind           text not null default 'deadline' check (kind in ('deadline', 'new_conference')),
  reminder_days  integer[] not null default '{90,60,30,14,7}',
  center_id      uuid references public.centers (id) on delete cascade,     -- NULL = all centers
  theme_id       uuid references public.themes (id) on delete cascade,      -- NULL = all themes
  deadline_type  text references public.deadline_types (code) on update cascade,  -- NULL = all types
  is_enabled     boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index alert_configurations_center_idx on public.alert_configurations (center_id);
create index alert_configurations_theme_idx on public.alert_configurations (theme_id);
create index alert_configurations_deadline_type_idx on public.alert_configurations (deadline_type);

-- ---------------------------------------------------------------------------
-- Director reports (FR-17, FR-18)
-- ---------------------------------------------------------------------------
create table public.report_subscriptions (
  id                    uuid primary key default gen_random_uuid(),
  recipient_name        text,
  recipient_email       extensions.citext not null,
  center_id             uuid references public.centers (id) on delete cascade,  -- NULL = all centers
  frequency             public.report_frequency not null default 'monthly',
  reporting_period_days integer not null default 30 check (reporting_period_days > 0),
  sections              text[] not null default '{new_conferences,under_evaluation,upcoming_deadlines,decisions_required,planned,budget,recent_outcomes,follow_ups}',
  include_csv           boolean not null default true,
  is_enabled            boolean not null default true,
  last_sent_at          timestamptz,
  next_send_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index report_subscriptions_center_idx on public.report_subscriptions (center_id);
create index report_subscriptions_next_send_idx on public.report_subscriptions (next_send_at) where is_enabled;

-- ---------------------------------------------------------------------------
-- Outcomes & follow-up (FR-20..23)
-- ---------------------------------------------------------------------------
create table public.outcome_reports (
  id                         uuid primary key default gen_random_uuid(),
  edition_id                 uuid not null references public.conference_editions (id) on delete restrict,
  center_id                  uuid references public.centers (id) on delete set null,
  attendees                  text[],
  contacts                   text,
  organizations_engaged      text,
  partnership_opportunities  text,
  research_leads             text,
  student_opportunities      text,
  speaking_invitations       text,
  insights                   text,
  recommended_follow_up      text,
  responsible_person         text,
  follow_up_due_date         date,
  overall_assessment         text,
  attend_again               public.attend_again,
  custom_fields              jsonb not null default '{}'::jsonb,  -- sponsor-defined measures (FR-21)
  submitted_by               uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index outcome_reports_edition_idx on public.outcome_reports (edition_id);
create index outcome_reports_center_idx on public.outcome_reports (center_id);
create index outcome_reports_submitted_by_idx on public.outcome_reports (submitted_by);

create table public.follow_up_actions (
  id                uuid primary key default gen_random_uuid(),
  outcome_report_id uuid not null references public.outcome_reports (id) on delete cascade,
  action            text not null,
  owner_id          uuid references public.profiles (id) on delete set null,
  owner_name        text,          -- for owners without an app account
  due_date          date,
  status            public.follow_up_status not null default 'open',
  notes             text,
  created_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index follow_up_actions_outcome_idx on public.follow_up_actions (outcome_report_id);
create index follow_up_actions_owner_idx on public.follow_up_actions (owner_id);
create index follow_up_actions_created_by_idx on public.follow_up_actions (created_by);
create index follow_up_actions_open_due_idx on public.follow_up_actions (due_date) where status in ('open', 'in_progress');
