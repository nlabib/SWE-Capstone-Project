-- Fixes from the PR #3 review: first-admin race, profile self-edits,
-- no hard delete of conference history, follow-up access, composite audit keys.

-- 1. First-admin bootstrap must be atomic: two concurrent sign-ups could both
--    see "no admin yet". Serialise the decision with a transaction lock.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('ccse_cipp.first_admin'));
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    case
      when exists (select 1 from public.profiles where role = 'admin') then 'viewer'
      else 'admin'
    end::public.app_role
  );
  return new;
end;
$$;

-- 2. Non-admins may only edit their own full_name. Everything else on the
--    row (email, timestamps, role, center, active flag) is admin-only.
create or replace function private.guard_profile_privileges()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.is_admin()
     and (to_jsonb(new) - 'full_name' - 'updated_at') is distinct from (to_jsonb(old) - 'full_name' - 'updated_at')
  then
    raise exception 'You can only change your own name; other profile fields are admin-only'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- 3. History is soft-deleted only: no hard DELETE on conferences or editions
--    (a delete would also cascade into planning, deadlines and evidence).
drop policy "Admins delete" on public.conferences;
drop policy "Admins delete" on public.conference_editions;

-- 4. Follow-ups: created_by defaults to auth.uid(), so it can't be used to
--    authorise. Contributors add follow-ups only on their own outcome
--    reports; an assigned owner can update theirs but not move it.
drop policy "Contributors insert on own reports, admins any" on public.follow_up_actions;
drop policy "Contributors update own, admins any" on public.follow_up_actions;
drop policy "Contributors delete own, admins any" on public.follow_up_actions;

create or replace function private.owns_outcome_report(report_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.outcome_reports r
    where r.id = report_id and r.submitted_by = auth.uid()
  )
$$;
grant execute on function private.owns_outcome_report(uuid) to authenticated;

create policy "Contributors insert on own reports, admins any" on public.follow_up_actions
  for insert to authenticated
  with check ((select private.is_admin()) or ((select private.can_contribute()) and private.owns_outcome_report(outcome_report_id)));
create policy "Contributors update own or assigned, admins any" on public.follow_up_actions
  for update to authenticated
  using ((select private.is_admin()) or ((select private.can_contribute()) and (
    private.owns_outcome_report(outcome_report_id) or owner_id = (select auth.uid()))))
  with check ((select private.is_admin()) or ((select private.can_contribute()) and (
    private.owns_outcome_report(outcome_report_id) or owner_id = (select auth.uid()))));
create policy "Contributors delete on own reports, admins any" on public.follow_up_actions
  for delete to authenticated
  using ((select private.is_admin()) or ((select private.can_contribute()) and private.owns_outcome_report(outcome_report_id)));

create or replace function private.guard_follow_up_report()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.is_admin()
     and new.outcome_report_id is distinct from old.outcome_report_id then
    raise exception 'Only an admin can move a follow-up to another outcome report'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger guard_follow_up_report before update on public.follow_up_actions
  for each row execute function private.guard_follow_up_report();

-- 5. Audit rows for tables without an "id" column: pass the key columns as
--    a trigger argument, e.g. audit_row_change('conference_id,center_id').
create or replace function private.audit_row_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  diff jsonb;
  rec  jsonb;
  rid  text;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(n.key, jsonb_build_object('old', to_jsonb(old) -> n.key, 'new', n.value))
      into diff
      from jsonb_each(to_jsonb(new)) n
     where n.value is distinct from to_jsonb(old) -> n.key
       and n.key not in ('updated_at');
    if diff is null then
      return new;
    end if;
    rec := to_jsonb(new);
  elsif tg_op = 'INSERT' then
    rec := to_jsonb(new);
    diff := rec;
  else
    rec := to_jsonb(old);
    diff := rec;
  end if;

  if tg_nargs > 0 then
    select string_agg(rec ->> btrim(k), ':' order by ord)
      into rid
      from unnest(string_to_array(tg_argv[0], ',')) with ordinality as t(k, ord);
  else
    rid := rec ->> 'id';
  end if;

  insert into public.audit_log (actor_id, table_name, record_id, action, changed_fields)
  values (
    (select id from public.profiles where id = auth.uid()),
    tg_table_name,
    rid,
    tg_op,
    diff
  );
  return coalesce(new, old);
end;
$$;

drop trigger audit_conference_center_interests on public.conference_center_interests;
create trigger audit_conference_center_interests
  after insert or update or delete on public.conference_center_interests
  for each row execute function private.audit_row_change('conference_id,center_id');
