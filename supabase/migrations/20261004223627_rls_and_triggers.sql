-- CCSE-CIPP: row level security, updated_at and audit triggers.
--
-- Policy summary (FR-24):
--   * anon: no access to anything.
--   * Any active profile (admin, contributor, viewer) can read the catalog,
--     planning, deadlines, outcomes and follow-ups.
--   * Admins can write everything.
--   * Contributors can submit intake requests and source URLs, write their
--     own outcome reports, and manage follow-ups on their reports or
--     assigned to them.
--   * Report subscriptions (recipient emails) and the audit log are
--     admin-only.
-- Role helpers live in the 'private' schema (see identity migration).


-- themes
alter table public.themes enable row level security;
create policy "Members read" on public.themes
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.themes
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.themes
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.themes
  for delete to authenticated
  using ((select private.is_admin()));

-- conference_themes
alter table public.conference_themes enable row level security;
create policy "Members read" on public.conference_themes
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.conference_themes
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.conference_themes
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.conference_themes
  for delete to authenticated
  using ((select private.is_admin()));

-- conference_center_interests
alter table public.conference_center_interests enable row level security;
create policy "Members read" on public.conference_center_interests
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.conference_center_interests
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.conference_center_interests
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.conference_center_interests
  for delete to authenticated
  using ((select private.is_admin()));

-- extraction_suggestions
alter table public.extraction_suggestions enable row level security;
create policy "Members read" on public.extraction_suggestions
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.extraction_suggestions
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.extraction_suggestions
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.extraction_suggestions
  for delete to authenticated
  using ((select private.is_admin()));

-- evaluation_criteria
alter table public.evaluation_criteria enable row level security;
create policy "Members read" on public.evaluation_criteria
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.evaluation_criteria
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.evaluation_criteria
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.evaluation_criteria
  for delete to authenticated
  using ((select private.is_admin()));

-- edition_evaluations
alter table public.edition_evaluations enable row level security;
create policy "Members read" on public.edition_evaluations
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.edition_evaluations
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.edition_evaluations
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.edition_evaluations
  for delete to authenticated
  using ((select private.is_admin()));

-- planning_statuses
alter table public.planning_statuses enable row level security;
create policy "Members read" on public.planning_statuses
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.planning_statuses
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.planning_statuses
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.planning_statuses
  for delete to authenticated
  using ((select private.is_admin()));

-- planning_records
alter table public.planning_records enable row level security;
create policy "Members read" on public.planning_records
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.planning_records
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.planning_records
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.planning_records
  for delete to authenticated
  using ((select private.is_admin()));

-- deadline_types
alter table public.deadline_types enable row level security;
create policy "Members read" on public.deadline_types
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.deadline_types
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.deadline_types
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.deadline_types
  for delete to authenticated
  using ((select private.is_admin()));

-- deadlines
alter table public.deadlines enable row level security;
create policy "Members read" on public.deadlines
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.deadlines
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.deadlines
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.deadlines
  for delete to authenticated
  using ((select private.is_admin()));

-- alert_configurations
alter table public.alert_configurations enable row level security;
create policy "Members read" on public.alert_configurations
  for select to authenticated
  using ((select private.is_member()));
create policy "Admins insert" on public.alert_configurations
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.alert_configurations
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.alert_configurations
  for delete to authenticated
  using ((select private.is_admin()));

-- conferences
alter table public.conferences enable row level security;
create policy "Members read" on public.conferences
  for select to authenticated
  using ((select private.is_member()) and (deleted_at is null or (select private.is_admin())));
create policy "Admins insert" on public.conferences
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.conferences
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.conferences
  for delete to authenticated
  using ((select private.is_admin()));

-- conference_editions
alter table public.conference_editions enable row level security;
create policy "Members read" on public.conference_editions
  for select to authenticated
  using ((select private.is_member()) and (deleted_at is null or (select private.is_admin())));
create policy "Admins insert" on public.conference_editions
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.conference_editions
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.conference_editions
  for delete to authenticated
  using ((select private.is_admin()));

-- source_evidence: contributors can attach source URLs they submit
alter table public.source_evidence enable row level security;
create policy "Members read" on public.source_evidence
  for select to authenticated
  using ((select private.is_member()));
create policy "Contributors insert own, admins any" on public.source_evidence
  for insert to authenticated
  with check ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and verification_status = 'unverified'));
create policy "Admins update" on public.source_evidence
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.source_evidence
  for delete to authenticated
  using ((select private.is_admin()));

-- intake_submissions: review queue. Contributors see and edit their own pending
-- submissions; only admins review.
alter table public.intake_submissions enable row level security;
create policy "Admins read all, contributors own" on public.intake_submissions
  for select to authenticated
  using ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid())));
create policy "Contributors insert own pending, admins any" on public.intake_submissions
  for insert to authenticated
  with check ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and status = 'pending' and reviewed_by is null));
create policy "Contributors edit own pending, admins any" on public.intake_submissions
  for update to authenticated
  using ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and status = 'pending'))
  with check ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and status = 'pending' and reviewed_by is null));
create policy "Contributors delete own pending, admins any" on public.intake_submissions
  for delete to authenticated
  using ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid()) and status = 'pending'));

-- outcome_reports: contributors write their own outcome reports
alter table public.outcome_reports enable row level security;
create policy "Members read" on public.outcome_reports
  for select to authenticated
  using ((select private.is_member()));
create policy "Contributors insert own, admins any" on public.outcome_reports
  for insert to authenticated
  with check ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid())));
create policy "Contributors update own, admins any" on public.outcome_reports
  for update to authenticated
  using ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid())))
  with check ((select private.is_admin()) or ((select private.can_contribute()) and submitted_by = (select auth.uid())));
create policy "Admins delete" on public.outcome_reports
  for delete to authenticated
  using ((select private.is_admin()));

-- follow_up_actions: contributors manage follow-ups on their reports or assigned
-- to them
alter table public.follow_up_actions enable row level security;
create policy "Members read" on public.follow_up_actions
  for select to authenticated
  using ((select private.is_member()));
create policy "Contributors insert on own reports, admins any" on public.follow_up_actions
  for insert to authenticated
  with check ((select private.is_admin()) or ((select private.can_contribute()) and (
      owner_id = (select auth.uid())
      or created_by = (select auth.uid())
      or exists (select 1 from public.outcome_reports r
                 where r.id = outcome_report_id and r.submitted_by = (select auth.uid()))
    )));
create policy "Contributors update own, admins any" on public.follow_up_actions
  for update to authenticated
  using ((select private.is_admin()) or ((select private.can_contribute()) and (
      owner_id = (select auth.uid())
      or created_by = (select auth.uid())
      or exists (select 1 from public.outcome_reports r
                 where r.id = outcome_report_id and r.submitted_by = (select auth.uid()))
    )))
  with check ((select private.is_admin()) or ((select private.can_contribute()) and (
      owner_id = (select auth.uid())
      or created_by = (select auth.uid())
      or exists (select 1 from public.outcome_reports r
                 where r.id = outcome_report_id and r.submitted_by = (select auth.uid()))
    )));
create policy "Contributors delete own, admins any" on public.follow_up_actions
  for delete to authenticated
  using ((select private.is_admin()) or ((select private.can_contribute()) and created_by = (select auth.uid())));

-- report_subscriptions: admin only (holds director emails)
alter table public.report_subscriptions enable row level security;
create policy "Admins read" on public.report_subscriptions
  for select to authenticated
  using ((select private.is_admin()));
create policy "Admins insert" on public.report_subscriptions
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update" on public.report_subscriptions
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "Admins delete" on public.report_subscriptions
  for delete to authenticated
  using ((select private.is_admin()));

-- updated_at
create trigger set_updated_at before update on public.themes
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.conferences
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.conference_center_interests
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.conference_editions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.source_evidence
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.intake_submissions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.extraction_suggestions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.evaluation_criteria
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.edition_evaluations
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.planning_statuses
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.planning_records
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.deadline_types
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.deadlines
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.alert_configurations
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.report_subscriptions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.outcome_reports
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.follow_up_actions
  for each row execute function private.set_updated_at();

-- audit log (actor, action, changed fields)
create trigger audit_conferences after insert or update or delete on public.conferences
  for each row execute function private.audit_row_change();
create trigger audit_conference_editions after insert or update or delete on public.conference_editions
  for each row execute function private.audit_row_change();
create trigger audit_conference_center_interests after insert or update or delete on public.conference_center_interests
  for each row execute function private.audit_row_change();
create trigger audit_source_evidence after insert or update or delete on public.source_evidence
  for each row execute function private.audit_row_change();
create trigger audit_intake_submissions after insert or update or delete on public.intake_submissions
  for each row execute function private.audit_row_change();
create trigger audit_extraction_suggestions after insert or update or delete on public.extraction_suggestions
  for each row execute function private.audit_row_change();
create trigger audit_evaluation_criteria after insert or update or delete on public.evaluation_criteria
  for each row execute function private.audit_row_change();
create trigger audit_edition_evaluations after insert or update or delete on public.edition_evaluations
  for each row execute function private.audit_row_change();
create trigger audit_planning_records after insert or update or delete on public.planning_records
  for each row execute function private.audit_row_change();
create trigger audit_deadlines after insert or update or delete on public.deadlines
  for each row execute function private.audit_row_change();
create trigger audit_alert_configurations after insert or update or delete on public.alert_configurations
  for each row execute function private.audit_row_change();
create trigger audit_report_subscriptions after insert or update or delete on public.report_subscriptions
  for each row execute function private.audit_row_change();
create trigger audit_outcome_reports after insert or update or delete on public.outcome_reports
  for each row execute function private.audit_row_change();
create trigger audit_follow_up_actions after insert or update or delete on public.follow_up_actions
  for each row execute function private.audit_row_change();
