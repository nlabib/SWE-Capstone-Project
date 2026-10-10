-- CCSE-CIPP: escalation reminders (FR-31, SCRUM-90) and calendar
-- subscription feeds (FR-29, SCRUM-91).
--
--   1. Deadlines can be marked done. Done deadlines get no more reminders.
--   2. A new alert kind, 'escalation': when a deadline is close and still
--      not done, the supervisors of the people going and their center
--      coordinators are told. Admins set the windows like other alerts.
--   3. calendar_feeds: one secret subscription link per person, read by
--      calendar apps through public.calendar_feed() without signing in.

-- ===========================================================================
-- 1. Done deadlines
-- ===========================================================================

alter table public.deadlines
  add column completed_at timestamptz,
  add column completed_by uuid references public.profiles (id) on delete set null;
create index deadlines_completed_by_idx on public.deadlines (completed_by);

-- ===========================================================================
-- 2. Escalation alerts
-- ===========================================================================

alter table public.alert_configurations drop constraint alert_configurations_kind_check;
alter table public.alert_configurations add constraint alert_configurations_kind_check
  check (kind in ('deadline', 'new_conference', 'escalation'));

alter table public.alert_events drop constraint alert_events_kind_check;
alter table public.alert_events add constraint alert_events_kind_check
  check (kind in ('deadline', 'new_conference', 'change', 'escalation'));

alter table public.email_deliveries drop constraint email_deliveries_kind_check;
alter table public.email_deliveries add constraint email_deliveries_kind_check
  check (kind in ('deadline_alerts', 'new_conferences', 'director_report', 'escalations'));

-- Default: escalate three days out. Admins can change or switch it off.
insert into public.alert_configurations (name, kind, reminder_days)
select 'Escalate unfinished deadlines', 'escalation', '{3}'
where not exists (select 1 from public.alert_configurations where kind = 'escalation');

-- ===========================================================================
-- 3. Calendar subscription feeds
-- ===========================================================================

create table public.calendar_feeds (
  profile_id   uuid primary key references public.profiles (id) on delete cascade default auth.uid(),
  token        text not null unique check (length(token) >= 32),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);

-- The token is the password to the feed, so only its owner sees it.
-- Calendar apps never touch the table; they go through calendar_feed().
grant select, insert, update, delete on public.calendar_feeds to authenticated;
alter table public.calendar_feeds enable row level security;
create policy "Owner reads" on public.calendar_feeds
  for select to authenticated
  using (profile_id = (select auth.uid()));
create policy "Owner creates" on public.calendar_feeds
  for insert to authenticated
  with check (profile_id = (select auth.uid()) and (select private.is_member()));
create policy "Owner replaces" on public.calendar_feeds
  for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
create policy "Owner deletes" on public.calendar_feeds
  for delete to authenticated
  using (profile_id = (select auth.uid()));

-- What a feed shows: the same deadlines and conference dates a signed-in
-- member downloads, plus which editions the owner is going to. Returns null
-- for an unknown token or an inactive account.
create or replace function public.calendar_feed(feed_token text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  owner uuid;
begin
  if feed_token is null or length(feed_token) < 32 then
    return null;
  end if;
  select f.profile_id into owner
  from public.calendar_feeds f
  join public.profiles p on p.id = f.profile_id
  where f.token = feed_token and p.is_active;
  if owner is null then
    return null;
  end if;

  update public.calendar_feeds set last_used_at = now()
  where profile_id = owner and (last_used_at is null or last_used_at < now() - interval '1 hour');

  return jsonb_build_object(
    'deadlines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'edition_id', d.edition_id,
        'due_date', d.due_date,
        'type', t.label,
        'center', c.code,
        'completed', d.completed_at is not null,
        'conference_id', conf.id,
        'name', conf.name,
        'acronym', conf.acronym,
        'year', e.year))
      from public.deadlines d
      join public.conference_editions e on e.id = d.edition_id and e.deleted_at is null
      join public.conferences conf on conf.id = e.conference_id and conf.deleted_at is null
      left join public.deadline_types t on t.code = d.deadline_type
      left join public.centers c on c.id = d.center_id
      where d.verification_status <> 'rejected'), '[]'::jsonb),
    'editions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'year', e.year,
        'start_date', e.start_date,
        'end_date', e.end_date,
        'city', e.city,
        'country', e.country,
        'edition_url', e.edition_url,
        'conference_id', conf.id,
        'name', conf.name,
        'acronym', conf.acronym,
        'centers', coalesce((
          select jsonb_agg(c.code)
          from public.conference_center_interests i
          join public.centers c on c.id = i.center_id
          where i.conference_id = conf.id), '[]'::jsonb)))
      from public.conference_editions e
      join public.conferences conf on conf.id = e.conference_id and conf.deleted_at is null
      where e.deleted_at is null and e.start_date is not null), '[]'::jsonb),
    'mine', coalesce((
      select jsonb_agg(distinct r.edition_id)
      from public.participation_requests r
      where r.person_id = owner and r.status in ('requested', 'recommended', 'approved', 'attended')), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.calendar_feed(text) from public;
grant execute on function public.calendar_feed(text) to anon, authenticated;

-- ===========================================================================
-- 4. Theme search: which results are already waiting for review (SCRUM-39)
-- ===========================================================================

-- Contributors only see their own submissions, so this answers "is this
-- page already queued?" for any member without showing anyone else's rows.
-- URLs compare without scheme, www., query, fragment or trailing slash.
create or replace function private.url_key(u text)
returns text
language sql immutable set search_path = ''
as $$
  select lower(regexp_replace(regexp_replace(split_part(split_part(u, '#', 1), '?', 1), '^[a-z]+://(www\.)?', '', 'i'), '/+$', ''))
$$;

create or replace function public.queued_urls(urls text[])
returns setof text
language sql stable security definer set search_path = ''
as $$
  select u from unnest(urls[1:50]) as u
  where (select private.is_member())
    and exists (
      select 1 from public.intake_submissions s
      where s.status = 'pending' and s.submitted_url is not null
        and private.url_key(s.submitted_url) = private.url_key(u))
$$;
revoke execute on function public.queued_urls(text[]) from public;
grant execute on function public.queued_urls(text[]) to authenticated;
