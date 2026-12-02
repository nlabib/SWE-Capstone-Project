-- Row level security regression checks, run by scripts/ci/check-migrations.sh
-- after every migration has been applied and the two test users exist
-- (first@example.com = admin, second@example.com = pending viewer).
--
-- Each block switches to the Supabase API role and user the app would use,
-- tries what that person is or isn't allowed to do, and raises an exception
-- (failing CI) when the database answers differently.

-- Supabase grants table privileges to its API roles by default; RLS is what
-- actually limits them. Mirror that so these checks exercise the policies.
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- An active viewer and one catalog record to read.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000003', 'viewer@example.com');
update public.profiles set is_active = true, pending_approval = false
 where id = '00000000-0000-0000-0000-000000000003';
insert into public.conferences (id, name, acronym)
values ('00000000-0000-0000-0000-0000000000c1', 'RLS Check Conference', 'RLSC');

-- 1. Signed out (anon) sees nothing.
begin;
set local role anon;
do $$
begin
  if (select count(*) from public.conferences) <> 0 then
    raise exception 'RLS: anon can read conferences';
  end if;
  if (select count(*) from public.profiles) <> 0 then
    raise exception 'RLS: anon can read profiles';
  end if;
end $$;
rollback;

-- 2. A pending (inactive) account gets no data.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from public.conferences) <> 0 then
    raise exception 'RLS: an inactive account can read conferences';
  end if;
end $$;
rollback;

-- 3. An active viewer reads the catalog but can't write it, can't read the
--    audit log and can't promote themselves.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$
begin
  if (select count(*) from public.conferences) <> 1 then
    raise exception 'RLS: an active viewer cannot read the catalog';
  end if;
  if (select count(*) from public.audit_log) <> 0 then
    raise exception 'RLS: a viewer can read the audit log';
  end if;
  begin
    insert into public.conferences (name) values ('Viewer insert');
    raise exception 'RLS: a viewer could add a conference';
  exception when insufficient_privilege then null;
  end;
  update public.conferences set name = 'Viewer edit' where acronym = 'RLSC';
  if exists (select 1 from public.conferences where name = 'Viewer edit') then
    raise exception 'RLS: a viewer could edit a conference';
  end if;
  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    raise exception 'RLS: a viewer could make themselves admin';
  exception when insufficient_privilege then null;
  end;
  -- Allowed: changing their own name.
  update public.profiles set full_name = 'Viewer Person' where id = auth.uid();
  if not found then
    raise exception 'RLS: a viewer cannot change their own name';
  end if;
end $$;
rollback;

-- 4. The admin can add and edit conferences and reads the audit log.
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
begin
  insert into public.conferences (name) values ('Admin insert');
  update public.conferences set notes = 'checked' where acronym = 'RLSC';
  if not found then
    raise exception 'RLS: the admin cannot edit a conference';
  end if;
  if (select count(*) from public.audit_log where table_name = 'conferences') = 0 then
    raise exception 'RLS: the admin cannot read the audit trail of conference changes';
  end if;
end $$;
rollback;

-- 5. Calendar feeds: an unknown token returns nothing to a signed-out caller.
begin;
set local role anon;
do $$
begin
  if public.calendar_feed('not-a-real-token') is not null then
    raise exception 'RLS: calendar_feed returned data for an unknown token';
  end if;
end $$;
rollback;

delete from public.conferences where id = '00000000-0000-0000-0000-0000000000c1';
