-- CCSE-CIPP: scheduled jobs for deadline alerts, new-conference notices and
-- director report emails (SDS 4.8, 4.9; FR-15..18).
--
-- The jobs run from Vercel Cron with the service role, so they bypass RLS.
-- Users only ever read these tables.
--
--   alert_events     In-app alerts the daily scan raised. One row per
--                    (configuration, deadline, reminder window, due date) or
--                    (configuration, new conference); dedupe_key enforces it,
--                    so a re-run never alerts twice.
--   email_deliveries One row per email the jobs tried to send.
--   job_runs         One row per job run, for the Admin status card.

-- Report cadence is an open sponsor decision (SDS Appendix E). Default to
-- weekly; admins pick per subscription.
alter table public.report_subscriptions alter column frequency set default 'weekly';

create table public.alert_events (
  id                     uuid primary key default gen_random_uuid(),
  dedupe_key             text not null unique,
  kind                   text not null check (kind in ('deadline', 'new_conference')),
  alert_configuration_id uuid references public.alert_configurations (id) on delete cascade,
  deadline_id            uuid references public.deadlines (id) on delete cascade,
  conference_id          uuid references public.conferences (id) on delete cascade,
  edition_id             uuid references public.conference_editions (id) on delete cascade,
  center_id              uuid references public.centers (id) on delete set null,
  window_days            integer,          -- reminder window that fired (deadline alerts)
  due_date               date,             -- deadline date when it fired
  title                  text not null,    -- "NeurIPS 2027: Call for Papers"
  detail                 text,
  created_at             timestamptz not null default now()
);
create index alert_events_created_at_idx on public.alert_events (created_at desc);
create index alert_events_configuration_idx on public.alert_events (alert_configuration_id);
create index alert_events_deadline_idx on public.alert_events (deadline_id);
create index alert_events_conference_idx on public.alert_events (conference_id);
create index alert_events_edition_idx on public.alert_events (edition_id);
create index alert_events_center_idx on public.alert_events (center_id);

create table public.email_deliveries (
  id                     uuid primary key default gen_random_uuid(),
  kind                   text not null check (kind in ('deadline_alerts', 'new_conferences', 'director_report')),
  recipient_email        extensions.citext not null,
  subject                text not null,
  status                 text not null check (status in ('sent', 'skipped', 'failed')),
  provider               text,
  provider_message_id    text,
  error                  text,
  report_subscription_id uuid references public.report_subscriptions (id) on delete set null,
  alert_event_ids        uuid[] not null default '{}',
  created_at             timestamptz not null default now()
);
create index email_deliveries_created_at_idx on public.email_deliveries (created_at desc);
create index email_deliveries_subscription_idx on public.email_deliveries (report_subscription_id);

create table public.job_runs (
  id          uuid primary key default gen_random_uuid(),
  job         text not null check (job in ('deadline_alerts', 'director_reports')),
  trigger     text not null default 'cron' check (trigger in ('cron', 'manual')),
  status      text not null default 'running' check (status in ('running', 'ok', 'failed')),
  summary     jsonb not null default '{}'::jsonb,
  error       text,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index job_runs_job_started_idx on public.job_runs (job, started_at desc);

-- RLS: members see in-app alerts; delivery and run logs hold recipient
-- emails, so they are admin-only. No write policies: only the service role
-- (the scheduled jobs) writes.
alter table public.alert_events enable row level security;
create policy "Members read" on public.alert_events
  for select to authenticated
  using ((select private.is_member()));

alter table public.email_deliveries enable row level security;
create policy "Admins read" on public.email_deliveries
  for select to authenticated
  using ((select private.is_admin()));

alter table public.job_runs enable row level security;
create policy "Admins read" on public.job_runs
  for select to authenticated
  using ((select private.is_admin()));

-- New-conference notices (FR-16) for every center that shows interest.
-- Admins can scope or disable it.
insert into public.alert_configurations (name, kind, reminder_days)
select 'New conferences (all centers)', 'new_conference', '{}'
where not exists (select 1 from public.alert_configurations where kind = 'new_conference');
