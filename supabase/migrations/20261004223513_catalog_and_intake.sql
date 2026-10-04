-- CCSE-CIPP: conference catalog, editions, themes, center interest,
-- provenance and the intake / review queue (SDS 4.2-4.5, 5; FR-01..09, 25).
--
-- Key rule: a Conference is a stable identity; each ConferenceEdition is one
-- occurrence (usually one year). New-year data creates a new edition and
-- never overwrites a prior one. Unknown values stay NULL, with
-- information_status saying why.

create type public.information_status as enum (
  'not_researched', 'not_yet_published', 'partial', 'complete', 'needs_verification'
);
create type public.conference_format as enum ('in_person', 'virtual', 'hybrid');
create type public.verification_status as enum ('unverified', 'verified', 'rejected', 'stale');
create type public.relevance_level as enum ('high', 'medium', 'low', 'potential');
create type public.source_type as enum ('official', 'secondary', 'human');
create type public.intake_kind as enum ('known_conference', 'theme_search', 'manual_recommendation');
create type public.review_status as enum ('pending', 'approved', 'rejected', 'superseded');
create type public.extraction_method as enum ('structured', 'ai', 'manual');

-- ---------------------------------------------------------------------------
-- Themes (configurable taxonomy, FR-09)
-- ---------------------------------------------------------------------------
create table public.themes (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index themes_name_key on public.themes (lower(name));

-- ---------------------------------------------------------------------------
-- Conference (stable identity)
-- ---------------------------------------------------------------------------
create table public.conferences (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (btrim(name) <> ''),
  normalized_name  text generated always as (lower(btrim(regexp_replace(name, '\s+', ' ', 'g')))) stored,
  acronym          text,
  organizer        text,
  official_website text,
  official_domain  text,          -- e.g. 'neurips.cc', used for duplicate detection
  description      text,
  is_recurring     boolean not null default true,
  audience         text,          -- target audience
  orientation      text,          -- academic / industry / mixed, etc.
  notes            text,
  is_active        boolean not null default true,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz    -- soft delete; history is never hard-deleted
);
comment on table public.conferences is 'Stable conference identity that persists across years (e.g. NeurIPS).';
create unique index conferences_normalized_name_key on public.conferences (normalized_name) where deleted_at is null;
create index conferences_acronym_idx on public.conferences (lower(acronym));
create index conferences_official_domain_idx on public.conferences (official_domain);

create table public.conference_themes (
  conference_id uuid not null references public.conferences (id) on delete cascade,
  theme_id      uuid not null references public.themes (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (conference_id, theme_id)
);
create index conference_themes_theme_idx on public.conference_themes (theme_id);

create table public.conference_center_interests (
  conference_id uuid not null references public.conferences (id) on delete cascade,
  center_id     uuid not null references public.centers (id) on delete cascade,
  relevance     public.relevance_level not null default 'potential',
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (conference_id, center_id)
);
create index conference_center_interests_center_idx on public.conference_center_interests (center_id);

-- ---------------------------------------------------------------------------
-- Conference Edition (one occurrence / year)
-- ---------------------------------------------------------------------------
create table public.conference_editions (
  id                          uuid primary key default gen_random_uuid(),
  conference_id               uuid not null references public.conferences (id) on delete restrict,
  year                        integer not null check (year between 1950 and 2100),
  edition_label               text,     -- e.g. 'NeurIPS 2027'
  start_date                  date,
  end_date                    date,
  venue                       text,
  city                        text,
  region                      text,
  country                     text,
  format                      public.conference_format,
  edition_url                 text,
  information_status          public.information_status not null default 'not_researched',
  last_verified_at            timestamptz,
  registration_cost           numeric(10, 2) check (registration_cost >= 0),
  estimated_travel_cost       numeric(10, 2) check (estimated_travel_cost >= 0),
  estimated_lodging_cost      numeric(10, 2) check (estimated_lodging_cost >= 0),
  estimated_total_cost        numeric(10, 2) check (estimated_total_cost >= 0),
  participating_organizations text[],
  notes                       text,
  created_by                  uuid references public.profiles (id) on delete set null,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  deleted_at                  timestamptz,
  check (end_date is null or start_date is null or end_date >= start_date)
);
comment on table public.conference_editions is 'A specific occurrence of a conference (e.g. NeurIPS 2027). Prior editions are never overwritten.';
create unique index conference_editions_conference_year_key
  on public.conference_editions (conference_id, year) where deleted_at is null;
create index conference_editions_conference_idx on public.conference_editions (conference_id);
create index conference_editions_year_idx on public.conference_editions (year);
create index conference_editions_start_date_idx on public.conference_editions (start_date);
create index conference_editions_information_status_idx on public.conference_editions (information_status);

-- ---------------------------------------------------------------------------
-- Provenance (FR-08)
-- ---------------------------------------------------------------------------
create table public.source_evidence (
  id                  uuid primary key default gen_random_uuid(),
  conference_id       uuid references public.conferences (id) on delete cascade,
  edition_id          uuid references public.conference_editions (id) on delete cascade,
  url                 text not null,
  source_type         public.source_type not null default 'official',
  title               text,
  last_checked_at     timestamptz,
  verification_status public.verification_status not null default 'unverified',
  verified_by         uuid references public.profiles (id) on delete set null,
  verified_at         timestamptz,
  metadata            jsonb not null default '{}'::jsonb,   -- fetch headers, JSON-LD, etc.
  submitted_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index source_evidence_conference_idx on public.source_evidence (conference_id);
create index source_evidence_edition_idx on public.source_evidence (edition_id);
create index source_evidence_submitted_by_idx on public.source_evidence (submitted_by);
create index source_evidence_verified_by_idx on public.source_evidence (verified_by);

-- ---------------------------------------------------------------------------
-- Intake / review queue (FR-05..07, FR-25)
-- A submission is one intake request (known-conference check, theme search
-- hit, or a human recommendation). Extraction produces field-level
-- suggestions that a reviewer approves before they touch verified records.
-- ---------------------------------------------------------------------------
create table public.intake_submissions (
  id               uuid primary key default gen_random_uuid(),
  kind             public.intake_kind not null,
  submitted_url    text,
  conference_name  text,
  search_criteria  jsonb,          -- theme/year/geography/industry/center for theme_search
  notes            text,
  status           public.review_status not null default 'pending',
  conference_id    uuid references public.conferences (id) on delete set null,
  edition_id       uuid references public.conference_editions (id) on delete set null,
  submitted_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  review_notes     text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (submitted_url is not null or conference_name is not null or search_criteria is not null)
);
create index intake_submissions_status_idx on public.intake_submissions (status, created_at desc);
create index intake_submissions_submitted_by_idx on public.intake_submissions (submitted_by);
create index intake_submissions_reviewed_by_idx on public.intake_submissions (reviewed_by);
create index intake_submissions_conference_idx on public.intake_submissions (conference_id);
create index intake_submissions_edition_idx on public.intake_submissions (edition_id);

create table public.extraction_suggestions (
  id                 uuid primary key default gen_random_uuid(),
  submission_id      uuid references public.intake_submissions (id) on delete cascade,
  conference_id      uuid references public.conferences (id) on delete cascade,
  edition_id         uuid references public.conference_editions (id) on delete cascade,
  target_table       text not null check (target_table in ('conferences', 'conference_editions', 'deadlines')),
  field_name         text not null,
  current_value      jsonb,        -- verified value at extraction time, if any
  proposed_value     jsonb,
  method             public.extraction_method not null,
  confidence         numeric(4, 3) check (confidence between 0 and 1),
  source_evidence_id uuid references public.source_evidence (id) on delete set null,
  status             public.review_status not null default 'pending',
  reviewed_by        uuid references public.profiles (id) on delete set null,
  reviewed_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index extraction_suggestions_status_idx on public.extraction_suggestions (status);
create index extraction_suggestions_submission_idx on public.extraction_suggestions (submission_id);
create index extraction_suggestions_conference_idx on public.extraction_suggestions (conference_id);
create index extraction_suggestions_edition_idx on public.extraction_suggestions (edition_id);
create index extraction_suggestions_source_idx on public.extraction_suggestions (source_evidence_id);
create index extraction_suggestions_reviewed_by_idx on public.extraction_suggestions (reviewed_by);

create index conferences_created_by_idx on public.conferences (created_by);
create index conference_editions_created_by_idx on public.conference_editions (created_by);
