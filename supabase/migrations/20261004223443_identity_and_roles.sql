-- CCSE-CIPP: identity, roles and shared helpers (SDS 4.1, FR-24).
--
-- Roles:
--   admin       Program Coordinator / Administrator. Full read/write.
--   contributor Faculty / Conference Contributor. Reads everything, submits
--               recommendations, URLs, outcome reports and follow-ups.
--   viewer      Optional read-only access (e.g. center directors).
--
-- Every auth.users row gets a public.profiles row. The first account to sign
-- up becomes admin so a fresh project can be bootstrapped; later sign-ups
-- start as viewer until an admin promotes them.

create extension if not exists citext with schema extensions;

-- Helpers live in a schema PostgREST does not expose, so they can't be
-- called as RPCs, but RLS policies can still use them.
create schema if not exists private;
grant usage on schema private to authenticated, anon;

create type public.app_role as enum ('admin', 'contributor', 'viewer');

-- ---------------------------------------------------------------------------
-- Centers are referenced by profiles, so they are created here.
-- ---------------------------------------------------------------------------
create table public.centers (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,            -- 'CAC', 'CDSA', 'CCSE'
  name        text not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.centers is 'Research centers (CAC, CDSA) and broader CCSE/KSU units.';

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       extensions.citext,
  full_name   text,
  role        public.app_role not null default 'viewer',
  center_id   uuid references public.centers (id) on delete set null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'App user (SDS "User"): identity and role, one row per auth.users row.';
create index profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------------
-- Role helpers for RLS. security definer so they can read profiles without
-- recursing through profiles' own policies.
-- ---------------------------------------------------------------------------
create or replace function private.current_app_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p
  where p.id = auth.uid() and p.is_active
$$;

create or replace function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'admin', false)
$$;

create or replace function private.can_contribute()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_app_role() in ('admin', 'contributor'), false)
$$;

create or replace function private.is_member()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.current_app_role() is not null
$$;

grant execute on function private.current_app_role(), private.is_admin(),
  private.can_contribute(), private.is_member() to authenticated, anon;

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at before update on public.centers
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Create a profile for each new auth user.
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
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

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Backfill accounts created before this migration (oldest becomes admin).
insert into public.profiles (id, email, full_name, role)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
  case when row_number() over (order by u.created_at, u.id) = 1 then 'admin' else 'viewer' end::public.app_role
from auth.users u
on conflict (id) do nothing;

-- Only admins may change role, center or active flag. Requests without a
-- user (service role, SQL editor, migrations) are allowed.
create or replace function private.guard_profile_privileges()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.is_admin() and (
       new.role is distinct from old.role
    or new.center_id is distinct from old.center_id
    or new.is_active is distinct from old.is_active
    or new.id is distinct from old.id
  ) then
    raise exception 'Only an admin can change role, center or active status'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_profile_privileges before update on public.profiles
  for each row execute function private.guard_profile_privileges();

-- ---------------------------------------------------------------------------
-- Audit log (SDS AuditLog, FR-08/FR-25): actor, entity/action, timestamp and
-- changed-field summary. Written only by the audit trigger.
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id              bigint generated always as identity primary key,
  actor_id        uuid references public.profiles (id) on delete set null,
  table_name      text not null,
  record_id       text,
  action          text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  changed_fields  jsonb,
  created_at      timestamptz not null default now()
);
create index audit_log_record_idx on public.audit_log (table_name, record_id);
create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id);

create or replace function private.audit_row_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  diff jsonb;
  rec  jsonb;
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

  insert into public.audit_log (actor_id, table_name, record_id, action, changed_fields)
  values (
    (select id from public.profiles where id = auth.uid()),
    tg_table_name,
    rec ->> 'id',
    tg_op,
    diff
  );
  return coalesce(new, old);
end;
$$;

create trigger audit_profiles after update on public.profiles
  for each row execute function private.audit_row_change();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.centers   enable row level security;
alter table public.profiles  enable row level security;
alter table public.audit_log enable row level security;

create policy "Members can read centers" on public.centers
  for select to authenticated using ((select private.is_member()));
create policy "Admins insert centers" on public.centers
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins update centers" on public.centers
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete centers" on public.centers
  for delete to authenticated using ((select private.is_admin()));

-- Everyone signed in can see names/roles (needed to show owners and
-- reviewers). Users edit their own name; admins edit anyone.
create policy "Members can read profiles" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_member()));
-- Privileged columns are protected by guard_profile_privileges above.
create policy "Users update own profile, admins any" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

create policy "Admins read audit log" on public.audit_log
  for select to authenticated using ((select private.is_admin()));
