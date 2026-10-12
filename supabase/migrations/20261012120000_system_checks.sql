-- System checks (Admin > System checks): which database updates are live.
--
-- schema_migrations isn't reliable on the live project, because most updates
-- were pasted into the SQL Editor. So this function looks at the schema
-- itself: for each migration, one thing only that migration adds. It returns
-- true/false per migration file version and nothing else, and only admins
-- may call it.

create or replace function public.system_schema_status()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can run system checks' using errcode = '42501';
  end if;
  return jsonb_build_object(
    '20261004223443', to_regclass('public.profiles') is not null,
    '20261004223513', to_regclass('public.conferences') is not null,
    '20261004223542', to_regclass('public.planning_records') is not null,
    '20261004223627', exists (
      select 1 from pg_policies where schemaname = 'public' and tablename = 'themes' and policyname = 'Members read'),
    '20261004223639', exists (select 1 from public.centers where code = 'CAC'),
    '20261004223656', to_regclass('public.profiles_center_idx') is not null,
    '20261004224500', to_regprocedure('private.owns_outcome_report(uuid)') is not null,
    '20261005170000', exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'profiles' and column_name = 'pending_approval'),
    '20261005180000', to_regclass('public.job_runs') is not null,
    '20261006170000', exists (
      select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
      join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' and t.typname = 'app_role' and e.enumlabel = 'finance'),
    '20261006170100', to_regclass('public.edition_fees') is not null,
    '20261007120000', exists (
      select 1 from pg_constraint
      where conname = 'job_runs_job_check' and pg_get_constraintdef(oid) like '%site_recheck%'),
    '20261010120000', to_regclass('public.calendar_feeds') is not null,
    '20261011120000', exists (
      select 1 from pg_constraint where conname = 'participation_requests_not_own_supervisor')
  );
end;
$$;

revoke execute on function public.system_schema_status() from public;
grant execute on function public.system_schema_status() to authenticated;

notify pgrst, 'reload schema';
