-- Bug-hunt fixes (2026-10-11).
--
-- Participation workflow:
--   1. Nobody can name themselves as their own supervisor, so a request can't
--      be self-recommended. Existing self-supervised rows lose the supervisor.
--   2. Requesters can change the details only while the request is still
--      waiting for review. Before, cost, edition or role could be changed
--      after a coordinator approved it.
--   3. Coordinators can't approve, decline or confirm their own request;
--      another coordinator or an admin decides it.

update public.participation_requests set supervisor_id = null where supervisor_id = person_id;
alter table public.participation_requests
  add constraint participation_requests_not_own_supervisor
  check (supervisor_id is distinct from person_id);

create or replace function private.guard_participation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  -- Approvers decide other people's requests. Their own request follows the
  -- same rules as anyone's (admins excepted).
  if private.can_approve() and (auth.uid() <> old.person_id or private.is_admin()) then
    return new;
  end if;
  if private.can_approve() and new.status is distinct from old.status
     and new.status in ('recommended', 'approved', 'declined', 'attended') then
    raise exception 'Another coordinator has to decide your own request' using errcode = '42501';
  end if;
  if new.person_id is distinct from old.person_id
     or new.decided_by is distinct from old.decided_by
     or new.decided_at is distinct from old.decided_at
     or new.decision_note is distinct from old.decision_note then
    raise exception 'Only a coordinator can record a decision' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if auth.uid() = old.supervisor_id and auth.uid() <> old.person_id
       and old.status = 'requested' and new.status in ('recommended', 'declined') then
      new.recommended_at := now();
    elsif auth.uid() = old.person_id and new.status = 'cancelled' then
      null;
    else
      raise exception 'You can''t move this request to %', new.status using errcode = '42501';
    end if;
  end if;
  -- Only the requester edits the request details, and only before review.
  if (new.edition_id, new.center_id, new.member_type, new.event_role, new.paper_id, new.supervisor_id,
      new.shares_travel, new.shares_lodging, new.estimated_cost, new.notes)
     is distinct from (
      old.edition_id, old.center_id, old.member_type, old.event_role, old.paper_id, old.supervisor_id,
      old.shares_travel, old.shares_lodging, old.estimated_cost, old.notes) then
    if auth.uid() <> old.person_id then
      raise exception 'Only the requester can change the request details' using errcode = '42501';
    end if;
    if old.status <> 'requested' then
      raise exception 'This request has been reviewed; ask a coordinator to change it' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Calendar feed: all-centers deadlines carry the conference's centers, so a
-- center-scoped feed still shows them when the edition has no dates yet.
-- Same function as 20261010120000 plus 'centers' on each deadline.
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
        'year', e.year,
        'centers', coalesce((
          select jsonb_agg(ic.code)
          from public.conference_center_interests i
          join public.centers ic on ic.id = i.center_id
          where i.conference_id = conf.id), '[]'::jsonb)))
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
