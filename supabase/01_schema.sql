-- FunRun Tracker, step 1 of 5: tables, constraints, and indexes.
-- Run in the Supabase SQL editor. Requirements: proposal Sections 9.2 and 9.4.
--
-- Status and size values are plain text with check constraints (not enums),
-- so they are easy to read and to change later.

-- ---------------------------------------------------------------------------
-- profiles: one row per account. Email and password stay in Supabase Auth.
-- The row is created by a trigger on sign-up (see 02_triggers.sql).
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  contact_number text,
  emergency_contact_name text,
  emergency_contact_number text,
  role text not null default 'runner' check (role in ('runner', 'organizer')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- events: coordinates are stored so the map and weather need no address lookup.
-- organizer_id defaults to the signed-in user, so the app never sends it.
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null default auth.uid()
    references public.profiles (id) on delete restrict,
  name text not null check (length(trim(name)) > 0),
  description text,
  start_at timestamptz not null,
  venue_name text not null check (length(trim(venue_name)) > 0),
  venue_address text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  registration_deadline timestamptz not null,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'closed', 'completed', 'cancelled')),
  results_published boolean not null default false,
  created_at timestamptz not null default now(),
  constraint events_deadline_before_start check (registration_deadline <= start_at)
);

-- ---------------------------------------------------------------------------
-- event_categories: one row per race category (for example 5K and 10K).
-- unique (id, event_id) lets registrations check that their category
-- belongs to the same event.
-- ---------------------------------------------------------------------------
create table public.event_categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  distance_km numeric(6, 2) not null check (distance_km > 0),
  slot_limit integer not null check (slot_limit > 0),
  fee numeric(10, 2) not null default 0 check (fee >= 0),
  constraint event_categories_unique_name unique (event_id, name),
  constraint event_categories_id_event_id_key unique (id, event_id)
);

-- ---------------------------------------------------------------------------
-- registrations: rows are created and changed only through the functions in
-- 04_functions.sql. Cancelling sets status = 'cancelled'; rows are never deleted
-- (except when the runner deletes their account).
-- ---------------------------------------------------------------------------
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete restrict,
  category_id uuid not null,
  shirt_size text not null check (shirt_size in ('XS', 'S', 'M', 'L', 'XL', 'XXL')),
  bib_number integer not null check (bib_number > 0),
  -- Random UUID shown in the QR code. Never the bib, the row id, or personal data.
  ticket_token uuid not null default gen_random_uuid(),
  status text not null default 'registered' check (status in ('registered', 'cancelled')),
  payment_status text not null check (payment_status in ('not_required', 'unpaid', 'paid')),
  kit_claimed_at timestamptz,
  checked_in_at timestamptz,
  scanned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint registrations_category_in_event
    foreign key (category_id, event_id)
    references public.event_categories (id, event_id) on delete restrict,
  -- Bib numbers are unique per event and are never reused.
  constraint registrations_unique_bib unique (event_id, bib_number),
  constraint registrations_unique_ticket_token unique (ticket_token),
  constraint registrations_cancelled_at_matches_status
    check ((status = 'cancelled') = (cancelled_at is not null))
);

-- One active registration per runner per event. Cancelled rows do not count,
-- so a runner can register again after cancelling.
create unique index registrations_one_active_per_event
  on public.registrations (user_id, event_id)
  where status = 'registered';

-- ---------------------------------------------------------------------------
-- results: one result per registration, written only by the event's organizer
-- through save_result() in 04_functions.sql.
-- ---------------------------------------------------------------------------
create table public.results (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete cascade,
  finish_time interval,
  result_status text not null
    check (result_status in ('finished', 'did_not_finish', 'did_not_start')),
  encoded_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint results_one_per_registration unique (registration_id),
  -- A finish time is required for finishers and must be empty for DNF/DNS.
  constraint results_finish_time_matches_status check (
    case
      when result_status = 'finished'
        then finish_time is not null
         and finish_time > interval '0'
         and finish_time < interval '24 hours'
      else finish_time is null
    end
  )
);

-- ---------------------------------------------------------------------------
-- Indexes for the lookups the app and the security rules make most often.
-- ---------------------------------------------------------------------------
create index events_organizer_id_idx on public.events (organizer_id);
create index events_status_start_at_idx on public.events (status, start_at);
create index registrations_user_id_idx on public.registrations (user_id);
create index registrations_category_id_idx on public.registrations (category_id, event_id);
create index registrations_scanned_by_idx on public.registrations (scanned_by);
create index results_encoded_by_idx on public.results (encoded_by);

-- ---------------------------------------------------------------------------
-- Row-level security on every table. With RLS on and no policies yet, nothing
-- is readable through the API until 03_security.sql adds the policies.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_categories enable row level security;
alter table public.registrations enable row level security;
alter table public.results enable row level security;
