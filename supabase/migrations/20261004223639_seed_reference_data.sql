-- CCSE-CIPP: reference data from the SDS. These are representative values;
-- final vocabularies are sponsor decisions (SDS Appendix E) and admins can
-- edit them in the app. Safe to re-run.

insert into public.centers (code, name) values
  ('CAC',  'Center for Applied Computing'),
  ('CDSA', 'Center for Data Science and Analytics'),
  ('CCSE', 'College of Computing and Software Engineering (broader interest)')
on conflict (code) do nothing;

insert into public.themes (name, sort_order) values
  ('Artificial Intelligence', 10),
  ('Data Science', 20),
  ('Cybersecurity', 30),
  ('Software Engineering', 40),
  ('Cloud Computing', 50),
  ('Healthcare', 60),
  ('Logistics', 70),
  ('Manufacturing', 80),
  ('Intellectual Property', 90),
  ('FinTech', 100),
  ('Government', 110)
on conflict do nothing;

insert into public.planning_statuses (code, label, sort_order) values
  ('identified',          'Identified',          10),
  ('under_evaluation',    'Under Evaluation',    20),
  ('interested',          'Interested',          30),
  ('tentatively_planned', 'Tentatively Planned', 40),
  ('approved',            'Approved',            50),
  ('not_attending',       'Not Attending',       60),
  ('attended',            'Attended',            70)
on conflict (code) do nothing;

insert into public.deadline_types (code, label, sort_order) values
  ('call_for_papers',         'Call for Papers',            10),
  ('abstract_submission',     'Abstract Submission',        20),
  ('speaking_proposal',       'Speaking Proposal',          30),
  ('early_registration',      'Early Registration',         40),
  ('final_registration',      'Final Registration',         50),
  ('sponsorship_exhibitor',   'Sponsorship / Exhibitor',    60),
  ('internal_travel_approval','Internal Travel Approval',   70),
  ('hotel',                   'Hotel Booking',              80)
on conflict (code) do nothing;

-- Candidate selection criteria from SDS 4.6. Weights stay NULL: students do
-- not invent weights; the sponsor sets them (SCRUM-67).
insert into public.evaluation_criteria (name, sort_order)
select v.name, v.sort_order
from (values
  ('Mission alignment', 10),
  ('Research themes', 20),
  ('Industry participation', 30),
  ('Networking quality', 40),
  ('Sponsored-research potential', 50),
  ('Partnership potential', 60),
  ('Student opportunities', 70),
  ('Speaking / presentation opportunity', 80),
  ('Emerging-technology intelligence', 90),
  ('Geographic accessibility', 100),
  ('Estimated cost', 110),
  ('Prior CCSE outcomes', 120)
) as v(name, sort_order)
where not exists (select 1 from public.evaluation_criteria c where c.name = v.name and c.center_id is null);

insert into public.alert_configurations (name, kind, reminder_days)
select 'Default deadline reminders', 'deadline', '{90,60,30,14,7}'
where not exists (select 1 from public.alert_configurations where name = 'Default deadline reminders');
