-- Sponsor roles (SDS v3 section 4.1, FR-24): the six roles from Robin Moss's
-- business justification. Existing values keep their meaning:
--   admin        System Administrator (and Program Coordinator)
--   contributor  Student or Faculty Member
--   viewer       Read-only
-- New values:
--   supervisor       Research Supervisor: recommends participation requests
--   coordinator      Department Coordinator: manages records and approvals
--   research_office  College Research Office: verifies conferences, reports
--   finance          Finance Officer: budgets, expenses, reimbursements
--
-- Kept in its own migration because a new enum value can't be used in the
-- transaction that adds it.

alter type public.app_role add value if not exists 'supervisor';
alter type public.app_role add value if not exists 'coordinator';
alter type public.app_role add value if not exists 'research_office';
alter type public.app_role add value if not exists 'finance';
