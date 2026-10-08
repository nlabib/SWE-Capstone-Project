-- Scheduled recheck of known conference websites (FR-05, SCRUM-41) logs its
-- runs in job_runs like the other scheduled jobs.
alter table public.job_runs drop constraint if exists job_runs_job_check;
alter table public.job_runs
  add constraint job_runs_job_check check (job in ('deadline_alerts', 'director_reports', 'site_recheck'));
