-- CCSE-CIPP v3: Robin Moss's business justification (SDS v3; FR-24, FR-26..FR-40).
--
--   1. Role helpers and policies for the six sponsor roles.
--   2. Catalog fields: keywords, contact, quality tier, status, indexing,
--      publication details, fees by participant category.
--   3. Quality verification checklist; schedule/fee change alerts.
--   4. Budget: sponsor total-cost formula, currency, funding sources,
--      actual expenses and reimbursement status (tracking only).
--   5. Papers, participation requests and joint activities.
--   6. The sponsor's ten milestones as deadline types.

-- ===========================================================================
-- 1. Roles
-- ===========================================================================

create or replace function private.has_role(roles public.app_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_app_role() = any (roles), false)
$$;

-- Everyone except read-only accounts can contribute (recommend conferences,
-- track their papers, request participation, submit outcomes).
create or replace function private.can_contribute()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_app_role() <> 'viewer', false)
$$;

-- Catalog, deadlines, intake review, fees and joint activities.
create or replace function private.can_manage_records()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(array['admin', 'coordinator', 'research_office']::public.app_role[])
$$;

-- Planning costs, actual expenses, reimbursement status, funding sources.
create or replace function private.can_manage_budget()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(array['admin', 'coordinator', 'finance']::public.app_role[])
$$;

-- Quality verification checklist and conference status.
create or replace function private.can_verify()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(array['admin', 'research_office']::public.app_role[])
$$;

-- Center evaluations (selection framework).
create or replace function private.can_evaluate()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(array['admin', 'coordinator', 'research_office', 'supervisor']::public.app_role[])
$$;

-- Approve or decline participation requests.
create or replace function private.can_approve()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_role(array['admin', 'coordinator']::public.app_role[])
$$;

grant execute on function private.has_role(public.app_role[]), private.can_manage_records(),
  private.can_manage_budget(), private.can_verify(), private.can_evaluate(), private.can_approve()
  to authenticated;

-- Replace the admin-only write policies on tables other roles now manage.
do $$
declare
  t text;
  helper text;
begin
  for t, helper in
    select * from (values
      ('conferences',                 'can_manage_records'),
      ('conference_editions',         'can_manage_records'),
      ('conference_themes',           'can_manage_records'),
      ('conference_center_interests', 'can_manage_records'),
      ('extraction_suggestions',      'can_manage_records'),
      ('deadlines',                   'can_manage_records'),
      ('planning_records',            'can_manage_budget'),
      ('edition_evaluations',         'can_evaluate')
    ) as v(t, helper)
  loop
    execute format('drop policy if exists "Admins insert" on public.%I', t);
    execute format('drop policy if exists "Admins update" on public.%I', t);
    execute format('drop policy if exists "Admins delete" on public.%I', t);
    execute format(
      'create policy "Managers insert" on public.%I for insert to authenticated with check ((select private.%I()))',
      t, helper);
    execute format(
      'create policy "Managers update" on public.%I for update to authenticated using ((select private.%I())) with check ((select private.%I()))',
      t, helper, helper);
    -- History is soft-deleted: conferences and editions keep no delete policy.
    if t not in ('conferences', 'conference_editions') then
      execute format(
        'create policy "Managers delete" on public.%I for delete to authenticated using ((select private.%I()))',
        t, helper);
    end if;
  end loop;
end
$$;

-- Soft-deleted rows stay visible to record managers so they can restore them.
drop policy "Members read" on public.conferences;
create policy "Members read" on public.conferences
  for select to authenticated
  using ((select private.is_member()) and (deleted_at is null or (select private.can_manage_records())));
drop policy "Members read" on public.conference_editions;
create policy "Members read" on public.conference_editions
  for select to authenticated
  using ((select private.is_member()) and (deleted_at is null or (select private.can_manage_records())));

drop policy "Contributors insert own, admins any" on public.source_evidence;
drop policy "Admins update" on public.source_evidence;
drop policy "Admins delete" on public.source_evidence;
create policy "Contributors insert own, managers any" on public.source_evidence
  for insert to authenticated
  with check ((select private.can_manage_records()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and verification_status = 'unverified'));
create policy "Managers update" on public.source_evidence
  for update to authenticated
  using ((select private.can_manage_records())) with check ((select private.can_manage_records()));
create policy "Managers delete" on public.source_evidence
  for delete to authenticated using ((select private.can_manage_records()));

drop policy "Admins read all, contributors own" on public.intake_submissions;
drop policy "Contributors insert own pending, admins any" on public.intake_submissions;
drop policy "Contributors edit own pending, admins any" on public.intake_submissions;
drop policy "Contributors delete own pending, admins any" on public.intake_submissions;
create policy "Managers read all, contributors own" on public.intake_submissions
  for select to authenticated
  using ((select private.can_manage_records()) or ((select private.can_contribute()) and submitted_by = (select auth.uid())));
create policy "Contributors insert own pending, managers any" on public.intake_submissions
  for insert to authenticated
  with check ((select private.can_manage_records()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and status = 'pending' and reviewed_by is null));
create policy "Contributors edit own pending, managers any" on public.intake_submissions
  for update to authenticated
  using ((select private.can_manage_records()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and status = 'pending'))
  with check ((select private.can_manage_records()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and status = 'pending' and reviewed_by is null));
create policy "Contributors delete own pending, managers any" on public.intake_submissions
  for delete to authenticated
  using ((select private.can_manage_records()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and status = 'pending'));

-- Profiles: member type and research interests (participation metrics,
-- complementary expertise). Users may edit these on their own row.
create type public.member_type as enum ('faculty', 'student', 'staff');
alter table public.profiles
  add column member_type        public.member_type,
  add column research_interests text[] not null default '{}';

create or replace function private.guard_profile_privileges()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.is_admin()
     and (to_jsonb(new) - 'full_name' - 'member_type' - 'research_interests' - 'updated_at')
         is distinct from (to_jsonb(old) - 'full_name' - 'member_type' - 'research_interests' - 'updated_at')
  then
    raise exception 'You can only change your own name, member type and research interests; other profile fields are admin-only'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ===========================================================================
-- 2. Catalog fields (FR-26)
-- ===========================================================================

create type public.conference_status as enum ('proposed', 'verified', 'approved', 'completed', 'blacklisted');
create type public.quality_tier as enum ('a_star', 'a', 'b', 'c', 'unranked');
create type public.publication_type as enum ('proceedings', 'journal', 'abstract_only', 'poster', 'none');
create type public.fee_category as enum ('student', 'faculty', 'member', 'non_member', 'virtual', 'other');

alter table public.conferences
  add column keywords       text[] not null default '{}',
  add column contact_name   text,
  add column contact_email  text,
  add column quality_tier   public.quality_tier,
  add column ranking_source text,          -- e.g. 'CORE 2023'
  add column status         public.conference_status not null default 'proposed';
create index conferences_status_idx on public.conferences (status);

alter table public.conference_editions
  add column indexing              text[] not null default '{}',   -- claimed: scopus, wos, ei, dblp, ieee_xplore, acm_dl, other
  add column indexing_verified     boolean not null default false,
  add column publication_venue     text,                           -- e.g. 'IEEE Xplore proceedings'
  add column publication_type      public.publication_type,
  add column page_limit            integer check (page_limit > 0),
  add column page_requirements     text,
  add column publication_charge    numeric(10, 2) check (publication_charge >= 0),
  add column eligibility           text[] not null default '{}'
    check (eligibility <@ array['student', 'faculty']::text[]),
  add column support_available     boolean,                        -- NULL = unknown
  add column schedule_change_count integer not null default 0;

create table public.edition_fees (
  id           uuid primary key default gen_random_uuid(),
  edition_id   uuid not null references public.conference_editions (id) on delete cascade,
  category     public.fee_category not null,
  is_early_bird boolean not null default false,
  amount       numeric(10, 2) not null check (amount >= 0),
  currency     text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (edition_id, category, is_early_bird)
);
comment on table public.edition_fees is 'Registration fee per participant category (FR-26).';

-- ===========================================================================
-- 3. Quality verification (FR-39) and change alerts (FR-30)
-- ===========================================================================

create type public.check_result as enum ('unknown', 'pass', 'fail');

create table public.conference_quality_checks (
  conference_id         uuid primary key references public.conferences (id) on delete cascade,
  organizer_legit       public.check_result not null default 'unknown',
  indexing_valid        public.check_result not null default 'unknown',
  publication_history   public.check_result not null default 'unknown',
  institution_approved  public.check_result not null default 'unknown',
  previous_editions_ok  public.check_result not null default 'unknown',
  no_predatory_signs    public.check_result not null default 'unknown',
  notes                 text,
  reviewed_by           uuid references public.profiles (id) on delete set null default auth.uid(),
  reviewed_at           timestamptz not null default now(),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table public.conference_quality_checks is 'Research-office verification checklist per conference (SDS v3 4.13).';

alter table public.alert_events drop constraint alert_events_kind_check;
alter table public.alert_events add constraint alert_events_kind_check
  check (kind in ('deadline', 'new_conference', 'change'));

-- Count and announce date/venue/fee changes once a value was recorded.
create or replace function private.track_edition_changes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  label   text;
  changes text[] := '{}';
begin
  if (old.start_date is not null and new.start_date is distinct from old.start_date)
     or (old.end_date is not null and new.end_date is distinct from old.end_date) then
    changes := array_append(changes, 'dates');
  end if;
  if (coalesce(old.venue, old.city, old.country) is not null)
     and (new.venue, new.city, new.country) is distinct from (old.venue, old.city, old.country) then
    changes := array_append(changes, 'venue');
  end if;
  if old.registration_cost is not null and new.registration_cost is distinct from old.registration_cost then
    changes := array_append(changes, 'registration fee');
  end if;
  if cardinality(changes) = 0 then
    return new;
  end if;

  if 'dates' = any (changes) or 'venue' = any (changes) then
    new.schedule_change_count := old.schedule_change_count + 1;
  end if;

  select coalesce(c.acronym, c.name) || ' ' || new.year into label
    from public.conferences c where c.id = new.conference_id;
  insert into public.alert_events (dedupe_key, kind, conference_id, edition_id, title, detail)
  values (
    'change:' || new.id || ':' || gen_random_uuid(),
    'change',
    new.conference_id,
    new.id,
    coalesce(label, 'Conference') || ': ' || array_to_string(changes, ', ') || ' changed',
    'Check the edition page; plans and deadlines may need updating.'
  );
  return new;
end;
$$;

create trigger track_edition_changes before update on public.conference_editions
  for each row execute function private.track_edition_changes();

create or replace function private.track_fee_changes()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  e     record;
  label text;
begin
  if tg_op = 'UPDATE' and new.amount is not distinct from old.amount and new.currency = old.currency then
    return new;
  end if;
  select ed.id, ed.year, ed.conference_id, coalesce(c.acronym, c.name) as name into e
    from public.conference_editions ed join public.conferences c on c.id = ed.conference_id
   where ed.id = old.edition_id;
  label := coalesce(e.name || ' ' || e.year, 'Conference');
  insert into public.alert_events (dedupe_key, kind, conference_id, edition_id, title, detail)
  values (
    'change:' || old.id || ':' || gen_random_uuid(),
    'change',
    e.conference_id,
    e.id,
    label || ': ' || replace(old.category::text, '_', '-') || ' fee ' || case when tg_op = 'DELETE' then 'removed' else 'changed' end,
    case when tg_op = 'DELETE' then null
         else 'Was ' || old.amount || ' ' || old.currency || ', now ' || new.amount || ' ' || new.currency || '.' end
  );
  return coalesce(new, old);
end;
$$;

create trigger track_fee_changes after update or delete on public.edition_fees
  for each row execute function private.track_fee_changes();

-- ===========================================================================
-- 4. Budget (FR-32..FR-35)
-- ===========================================================================

create type public.funding_kind as enum ('college', 'department', 'faculty_development', 'student_grant', 'external', 'other');
create type public.reimbursement_status as enum ('not_started', 'submitted', 'approved', 'paid', 'denied');

create table public.funding_sources (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (btrim(name) <> ''),
  kind         public.funding_kind not null default 'department',
  center_id    uuid references public.centers (id) on delete set null,  -- NULL = college-wide
  period       text,                                                    -- e.g. 'FY2027'
  limit_amount numeric(12, 2) check (limit_amount >= 0),                -- USD; NULL = no set limit
  is_active    boolean not null default true,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index funding_sources_name_period_key on public.funding_sources (lower(name), coalesce(period, ''));

-- Sponsor formula: Registration + Travel + Accommodation + Visa + Local
-- Transport + Publication Charges - Funding or Discount. other_cost stays
-- for anything outside those buckets.
alter table public.planning_records drop column estimated_total;
alter table public.planning_records
  add column visa_cost             numeric(10, 2) check (visa_cost >= 0),
  add column local_transport_cost  numeric(10, 2) check (local_transport_cost >= 0),
  add column publication_cost      numeric(10, 2) check (publication_cost >= 0),
  add column discount_amount       numeric(10, 2) check (discount_amount >= 0),   -- early-bird, group registration
  add column funding_amount        numeric(10, 2) check (funding_amount >= 0),    -- external funding / grants
  add column discount_note         text,
  add column currency              text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  add column exchange_rate         numeric(12, 6) not null default 1 check (exchange_rate > 0),  -- to USD
  add column funding_source_id     uuid references public.funding_sources (id) on delete set null,
  add column actual_total          numeric(12, 2) check (actual_total >= 0),
  add column reimbursement_status  public.reimbursement_status not null default 'not_started';

alter table public.planning_records
  add column gross_total numeric(12, 2) generated always as (
    coalesce(registration_cost, 0) + coalesce(airfare_mileage_cost, 0) + coalesce(lodging_cost, 0)
    + coalesce(visa_cost, 0) + coalesce(local_transport_cost, 0) + coalesce(publication_cost, 0)
    + coalesce(other_cost, 0)
  ) stored,
  add column estimated_total numeric(12, 2) generated always as (
    greatest(
      coalesce(registration_cost, 0) + coalesce(airfare_mileage_cost, 0) + coalesce(lodging_cost, 0)
      + coalesce(visa_cost, 0) + coalesce(local_transport_cost, 0) + coalesce(publication_cost, 0)
      + coalesce(other_cost, 0) - coalesce(discount_amount, 0) - coalesce(funding_amount, 0),
      0)
  ) stored;
alter table public.planning_records
  add column estimated_total_usd numeric(12, 2) generated always as (round(greatest(
      coalesce(registration_cost, 0) + coalesce(airfare_mileage_cost, 0) + coalesce(lodging_cost, 0)
      + coalesce(visa_cost, 0) + coalesce(local_transport_cost, 0) + coalesce(publication_cost, 0)
      + coalesce(other_cost, 0) - coalesce(discount_amount, 0) - coalesce(funding_amount, 0),
      0) * exchange_rate, 2)) stored,
  add column actual_total_usd    numeric(12, 2) generated always as (round(actual_total * exchange_rate, 2)) stored;
create index planning_records_funding_source_idx on public.planning_records (funding_source_id);

-- ===========================================================================
-- 5. Papers, participation, joint activities (FR-36..FR-38)
-- ===========================================================================

create type public.paper_status as enum
  ('planned', 'submitted', 'accepted', 'rejected', 'presented', 'published', 'indexed', 'withdrawn');
create type public.participation_status as enum
  ('requested', 'recommended', 'approved', 'declined', 'attended', 'cancelled');
create type public.event_role as enum ('presenter', 'attendee', 'session_chair', 'organizer');
create type public.joint_activity_kind as enum
  ('joint_paper', 'shared_travel', 'group_registration', 'workshop', 'special_session', 'collaboration', 'other');
create type public.joint_activity_status as enum ('proposed', 'planned', 'done', 'cancelled');

create table public.papers (
  id              uuid primary key default gen_random_uuid(),
  edition_id      uuid not null references public.conference_editions (id) on delete restrict,
  title           text not null check (btrim(title) <> ''),
  abstract        text,
  theme_id        uuid references public.themes (id) on delete set null,     -- research area
  lead_author_id  uuid references public.profiles (id) on delete set null default auth.uid(),
  authors         text,                                                     -- full author list as written
  status          public.paper_status not null default 'planned',
  submitted_on    date,
  decision_on     date,
  presented_on    date,
  published_on    date,
  indexed_on      date,
  indexed_in      text[] not null default '{}',
  notes           text,
  created_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index papers_edition_idx on public.papers (edition_id);
create index papers_status_idx on public.papers (status);
create index papers_theme_idx on public.papers (theme_id);
create index papers_lead_author_idx on public.papers (lead_author_id);
create index papers_created_by_idx on public.papers (created_by);

-- Centers of a paper's authors. Two or more centers = joint paper.
create table public.paper_centers (
  paper_id   uuid not null references public.papers (id) on delete cascade,
  center_id  uuid not null references public.centers (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (paper_id, center_id)
);
create index paper_centers_center_idx on public.paper_centers (center_id);

create table public.participation_requests (
  id              uuid primary key default gen_random_uuid(),
  edition_id      uuid not null references public.conference_editions (id) on delete restrict,
  person_id       uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  center_id       uuid not null references public.centers (id) on delete restrict,
  member_type     public.member_type not null,
  event_role      public.event_role not null default 'attendee',
  paper_id        uuid references public.papers (id) on delete set null,
  supervisor_id   uuid references public.profiles (id) on delete set null,
  status          public.participation_status not null default 'requested',
  shares_travel   boolean not null default false,
  shares_lodging  boolean not null default false,
  estimated_cost  numeric(10, 2) check (estimated_cost >= 0),
  notes           text,
  supervisor_note text,
  recommended_at  timestamptz,
  decision_note   text,
  decided_by      uuid references public.profiles (id) on delete set null,
  decided_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (edition_id, person_id)
);
create index participation_requests_person_idx on public.participation_requests (person_id);
create index participation_requests_center_idx on public.participation_requests (center_id);
create index participation_requests_status_idx on public.participation_requests (status);
create index participation_requests_supervisor_idx on public.participation_requests (supervisor_id);
create index participation_requests_paper_idx on public.participation_requests (paper_id);
create index participation_requests_decided_by_idx on public.participation_requests (decided_by);

create table public.joint_activities (
  id          uuid primary key default gen_random_uuid(),
  edition_id  uuid references public.conference_editions (id) on delete set null,
  kind        public.joint_activity_kind not null,
  title       text not null check (btrim(title) <> ''),
  status      public.joint_activity_status not null default 'proposed',
  notes       text,
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index joint_activities_edition_idx on public.joint_activities (edition_id);
create index joint_activities_created_by_idx on public.joint_activities (created_by);

create table public.joint_activity_centers (
  activity_id uuid not null references public.joint_activities (id) on delete cascade,
  center_id   uuid not null references public.centers (id) on delete cascade,
  primary key (activity_id, center_id)
);
create index joint_activity_centers_center_idx on public.joint_activity_centers (center_id);

-- Who may edit a paper: its lead author, its creator, or a record manager.
create or replace function private.can_edit_paper(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.can_manage_records() or exists (
    select 1 from public.papers p
    where p.id = target and private.can_contribute()
      and (p.lead_author_id = auth.uid() or p.created_by = auth.uid())
  )
$$;
grant execute on function private.can_edit_paper(uuid) to authenticated;

-- Participation workflow: the assigned supervisor recommends or declines a
-- new request, the requester can cancel, approvers do the rest.
create or replace function private.guard_participation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or private.can_approve() then
    return new;
  end if;
  if new.person_id is distinct from old.person_id
     or new.decided_by is distinct from old.decided_by
     or new.decided_at is distinct from old.decided_at
     or new.decision_note is distinct from old.decision_note then
    raise exception 'Only a coordinator can record a decision' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if auth.uid() = old.supervisor_id and old.status = 'requested' and new.status in ('recommended', 'declined') then
      new.recommended_at := now();
    elsif auth.uid() = old.person_id and new.status = 'cancelled' then
      null;
    else
      raise exception 'You can''t move this request to %', new.status using errcode = '42501';
    end if;
  end if;
  -- Only the requester edits the request details.
  if auth.uid() <> old.person_id and (
       new.edition_id, new.center_id, new.member_type, new.event_role, new.paper_id, new.supervisor_id,
       new.shares_travel, new.shares_lodging, new.estimated_cost, new.notes)
     is distinct from (
       old.edition_id, old.center_id, old.member_type, old.event_role, old.paper_id, old.supervisor_id,
       old.shares_travel, old.shares_lodging, old.estimated_cost, old.notes) then
    raise exception 'Only the requester can change the request details' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger guard_participation before update on public.participation_requests
  for each row execute function private.guard_participation();

-- ===========================================================================
-- RLS for the new tables
-- ===========================================================================

alter table public.edition_fees              enable row level security;
alter table public.conference_quality_checks enable row level security;
alter table public.funding_sources           enable row level security;
alter table public.papers                    enable row level security;
alter table public.paper_centers             enable row level security;
alter table public.participation_requests    enable row level security;
alter table public.joint_activities          enable row level security;
alter table public.joint_activity_centers    enable row level security;

do $$
declare
  t text;
  helper text;
begin
  for t, helper in
    select * from (values
      ('edition_fees',              'can_manage_records'),
      ('conference_quality_checks', 'can_verify'),
      ('funding_sources',           'can_manage_budget'),
      ('joint_activities',          'can_manage_records'),
      ('joint_activity_centers',    'can_manage_records')
    ) as v(t, helper)
  loop
    execute format('create policy "Members read" on public.%I for select to authenticated using ((select private.is_member()))', t);
    execute format('create policy "Managers insert" on public.%I for insert to authenticated with check ((select private.%I()))', t, helper);
    execute format('create policy "Managers update" on public.%I for update to authenticated using ((select private.%I())) with check ((select private.%I()))', t, helper, helper);
    execute format('create policy "Managers delete" on public.%I for delete to authenticated using ((select private.%I()))', t, helper);
  end loop;
end
$$;

create policy "Members read" on public.papers
  for select to authenticated using ((select private.is_member()));
create policy "Contributors insert own, managers any" on public.papers
  for insert to authenticated
  with check ((select private.can_manage_records()) or ((select private.can_contribute()) and created_by = (select auth.uid())));
create policy "Authors and managers update" on public.papers
  for update to authenticated
  using (private.can_edit_paper(id)) with check (private.can_edit_paper(id));
create policy "Authors and managers delete" on public.papers
  for delete to authenticated using (private.can_edit_paper(id));

create policy "Members read" on public.paper_centers
  for select to authenticated using ((select private.is_member()));
create policy "Authors and managers insert" on public.paper_centers
  for insert to authenticated with check (private.can_edit_paper(paper_id));
create policy "Authors and managers delete" on public.paper_centers
  for delete to authenticated using (private.can_edit_paper(paper_id));

-- Everyone sees who is going where (joint planning).
create policy "Members read" on public.participation_requests
  for select to authenticated using ((select private.is_member()));
create policy "Members request for themselves, approvers any" on public.participation_requests
  for insert to authenticated
  with check ((select private.can_approve()) or (
    (select private.can_contribute()) and person_id = (select auth.uid())
    and status = 'requested' and decided_by is null));
create policy "Requester, supervisor and approvers update" on public.participation_requests
  for update to authenticated
  using ((select private.can_approve()) or ((select private.can_contribute())
    and (person_id = (select auth.uid()) or supervisor_id = (select auth.uid()))))
  with check ((select private.can_approve()) or ((select private.can_contribute())
    and (person_id = (select auth.uid()) or supervisor_id = (select auth.uid()))));
create policy "Requester deletes own open request, approvers any" on public.participation_requests
  for delete to authenticated
  using ((select private.can_approve()) or (person_id = (select auth.uid()) and status = 'requested'));

-- ===========================================================================
-- Triggers: updated_at and audit
-- ===========================================================================

do $$
declare
  t text;
begin
  foreach t in array array['edition_fees', 'conference_quality_checks', 'funding_sources', 'papers',
                           'participation_requests', 'joint_activities']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
  end loop;
  foreach t in array array['edition_fees', 'funding_sources', 'papers', 'participation_requests', 'joint_activities']
  loop
    execute format('create trigger audit_%s after insert or update or delete on public.%I for each row execute function private.audit_row_change()', t, t);
  end loop;
end
$$;
create trigger audit_conference_quality_checks
  after insert or update or delete on public.conference_quality_checks
  for each row execute function private.audit_row_change('conference_id');

-- ===========================================================================
-- 6. Sponsor milestones as deadline types (FR-29)
-- ===========================================================================

insert into public.deadline_types (code, label, sort_order) values
  ('full_paper_submission',   'Full-Paper Submission',                   25),
  ('acceptance_notification', 'Notification of Acceptance',              27),
  ('camera_ready',            'Camera-Ready Submission',                 55),
  ('conference_dates',        'Conference Dates',                        85),
  ('reimbursement_submission','Reimbursement Submission',                90),
  ('publication_indexing',    'Final Publication / Indexing Confirmation', 95)
on conflict (code) do nothing;
update public.deadline_types set label = 'Registration Deadline' where code = 'final_registration' and label = 'Final Registration';
update public.deadline_types set label = 'Travel Approval' where code = 'internal_travel_approval' and label = 'Internal Travel Approval';
