#!/usr/bin/env bash
# Applies supabase/migrations in order to an empty Postgres, on top of
# scripts/ci/supabase-stubs.sql, and fails on the first error.
# Connection comes from the standard PG* environment variables.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
psql_cmd=(psql -v ON_ERROR_STOP=1 --quiet --no-psqlrc)

echo "Applying Supabase stubs"
"${psql_cmd[@]}" -f "$root/scripts/ci/supabase-stubs.sql"

shopt -s nullglob
migrations=("$root"/supabase/migrations/*.sql)
if [ ${#migrations[@]} -eq 0 ]; then
  echo "No migrations found"
  exit 0
fi

for file in "${migrations[@]}"; do
  echo "Applying $(basename "$file")"
  "${psql_cmd[@]}" --single-transaction -f "$file"
done

echo "Signing up two users to exercise the auth.users trigger"
"${psql_cmd[@]}" <<'SQL'
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'first@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'second@example.com');
SQL
"${psql_cmd[@]}" <<'SQL'
do $$
declare
  got text;
begin
  select string_agg(email || ':' || role, ',' order by email) into got
  from public.profiles;
  if got is distinct from 'first@example.com:admin,second@example.com:viewer' then
    raise exception 'profile trigger check failed: expected first@example.com:admin,second@example.com:viewer, got %', coalesce(got, '(no profiles)');
  end if;
end
$$;
SQL
echo "Profile trigger made the first user admin and the second viewer"

echo "Checking row level security by role"
"${psql_cmd[@]}" -f "$root/scripts/ci/rls-checks.sql"
echo "Row level security checks passed"

echo "All ${#migrations[@]} migrations applied cleanly"
