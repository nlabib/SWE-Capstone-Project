-- Covering index for profiles.center_id (flagged by the Supabase performance advisor).
create index if not exists profiles_center_idx on public.profiles (center_id);
