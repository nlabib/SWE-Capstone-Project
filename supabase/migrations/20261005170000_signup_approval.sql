-- Self sign-up with admin approval.
--
-- New accounts start inactive and pending. An admin approves them (sets
-- is_active and clears pending_approval) on Admin > Users. Kept separate
-- from private.handle_new_user so it works with either version of that
-- function: it relies on column defaults plus a BEFORE INSERT trigger.

alter table public.profiles
  add column pending_approval boolean not null default false;  -- existing accounts are not pending

alter table public.profiles alter column is_active set default false;
alter table public.profiles alter column pending_approval set default true;

comment on column public.profiles.pending_approval is
  'True from self sign-up until an admin approves or rejects the account.';

create or replace function private.profile_signup_defaults()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Only the very first profile may bootstrap as admin. Once anyone exists,
  -- a sign-up can never land as admin, even if every admin was demoted.
  if new.role = 'admin' and exists (select 1 from public.profiles) then
    new.role := 'viewer';
  end if;

  -- The bootstrap admin is active immediately; everyone else waits.
  if new.role = 'admin' then
    new.is_active := true;
    new.pending_approval := false;
  end if;
  return new;
end;
$$;

create trigger profile_signup_defaults before insert on public.profiles
  for each row execute function private.profile_signup_defaults();

-- pending_approval is admin-only, like role and is_active.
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
