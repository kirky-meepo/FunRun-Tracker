-- FunRun Tracker, step 1 of 5: tables, constraints, and indexes.
-- Run in the Supabase SQL editor. Requirements: proposal Sections 9.2 and 9.4.
--
-- Status and size values are plain text with check constraints (not enums),
-- so they are easy to read and to change later.

-- ---------------------------------------------------------------------------
-- profiles: one row per account. Email and password stay in Supabase Auth.
-- The row is created by a trigger on sign-up (see 02_triggers.sql).
-- ---------------------------------------------------------------------------
-- Phone numbers are Philippine mobile numbers stored as +639XXXXXXXXX (the app
-- shows them as 0917 123 4567). The emergency contact must be someone else:
-- a different number and a different name. Each mobile number can belong to
-- only one account (index below), so one person cannot register twice for an
-- event with two accounts.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  contact_number text
    constraint profiles_contact_number_format check (contact_number ~ '^\+639[0-9]{9}$'),
  emergency_contact_name text,
  emergency_contact_number text
    constraint profiles_emergency_number_format check (emergency_contact_number ~ '^\+639[0-9]{9}$'),
  role text not null default 'runner' check (role in ('runner', 'organizer')),
  created_at timestamptz not null default now(),
  constraint profiles_emergency_number_differs check (emergency_contact_number <> contact_number),
  constraint profiles_emergency_name_differs check (
    nullif(lower(regexp_replace(btrim(emergency_contact_name), '\s+', ' ', 'g')), '')
      <> lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g'))
  ),
  -- Text limits match LIMITS in lib/validation.js.
  constraint profiles_text_length check (
    length(full_name) <= 100 and length(emergency_contact_name) <= 100
  )
);

create unique index profiles_unique_contact_number on public.profiles (contact_number);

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
  -- Optional finish line when it is not the start line.
  finish_name text,
  finish_address text,
  finish_latitude double precision,
  finish_longitude double precision,
  -- Stations on the course: [{ type, latitude, longitude, name? }] with type
  -- water, aid, kit, toilet or parking (at most 20).
  stations jsonb not null default '[]'::jsonb,
  -- How to pay (GCash number, booth, deadline) and what to know on race day.
  payment_instructions text,
  race_day_info text,
  constraint events_deadline_before_start check (registration_deadline <= start_at),
  constraint events_text_length check (
    length(name) <= 120
    and length(description) <= 2000
    and length(venue_name) <= 120
    and length(venue_address) <= 250
  ),
  constraint events_extra_text_length check (
    length(finish_name) <= 120
    and length(finish_address) <= 250
    and length(payment_instructions) <= 500
    and length(race_day_info) <= 1000
  ),
  constraint events_finish_ranges check (
    finish_latitude between -90 and 90 and finish_longitude between -180 and 180
    or finish_latitude is null
  ),
  constraint events_finish_complete check (
    (finish_latitude is null) = (finish_longitude is null)
    and (finish_latitude is null or length(trim(coalesce(finish_name, ''))) > 0)
  ),
  constraint events_stations_valid check (
    jsonb_typeof(stations) = 'array'
    and jsonb_array_length(stations) <= 20
    and length(stations::text) <= 6000
    and not jsonb_path_exists(
      stations,
      '$[*] ? (!(@.type == "water" || @.type == "aid" || @.type == "kit" || @.type == "toilet" || @.type == "parking")
               || !exists(@.latitude) || !exists(@.longitude)
               || @.latitude.type() != "number" || @.longitude.type() != "number")'
    )
  )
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
  -- Optional race route, drawn on the event map:
  --   { "waypoints": [{ "name", "latitude", "longitude" }, ...]   start, stops, finish
  --     "path": [[latitude, longitude], ...]                     the road path to draw
  --     "distance_km": 5.1, "loop": true }                        measured length, finish = start
  route jsonb,
  constraint event_categories_route_shape check (
    route is null or (
      jsonb_typeof(route -> 'waypoints') = 'array'
      and jsonb_array_length(route -> 'waypoints') between 2 and 12
      and jsonb_typeof(route -> 'path') = 'array'
      and jsonb_array_length(route -> 'path') between 2 and 400
    )
  ),
  constraint event_categories_unique_name unique (event_id, name),
  constraint event_categories_id_event_id_key unique (id, event_id),
  constraint event_categories_text_length check (length(name) <= 40)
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
  -- Unpaid registrations must be paid by this time (3 days after registering,
  -- never after the registration deadline). After it, the organizer may
  -- release the slot. Empty for free categories and paid registrations.
  payment_due_at timestamptz,
  -- Payment record: when, by whom, and how much the organizer marked it paid
  -- (the category fee at that moment), and an optional official receipt /
  -- GCash reference number.
  paid_at timestamptz,
  paid_by uuid references public.profiles (id) on delete set null,
  paid_amount numeric(10, 2),
  payment_reference text check (length(payment_reference) <= 60),
  kit_claimed_at timestamptz,
  checked_in_at timestamptz,
  scanned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  -- Who cancelled: the runner, or the organizer releasing an unpaid slot.
  cancelled_by uuid references public.profiles (id) on delete set null,
  -- Optional team name the runner types so the organizer can group a team
  -- (set through set_team_name()).
  team_name text check (length(team_name) between 1 and 40),
  -- When the runner accepted the waiver (register_for_event() sets it; empty
  -- for registrations made before the waiver was recorded).
  waiver_accepted_at timestamptz,
  constraint registrations_category_in_event
    foreign key (category_id, event_id)
    references public.event_categories (id, event_id) on delete restrict,
  -- Bib numbers are unique per event and are never reused.
  constraint registrations_unique_bib unique (event_id, bib_number),
  constraint registrations_unique_ticket_token unique (ticket_token),
  constraint registrations_cancelled_at_matches_status
    check ((status = 'cancelled') = (cancelled_at is not null)),
  constraint registrations_paid_details
    check ((payment_status = 'paid') = (paid_at is not null)),
  constraint registrations_paid_amount
    check ((payment_status = 'paid') = (paid_amount is not null)),
  constraint registrations_reference_only_when_paid
    check (payment_reference is null or payment_status = 'paid')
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
-- event_prizes: raffle prizes of an event. The organizer lists them; the winner
-- is picked only by draw_prize() in 04_functions.sql. A prize is "drawn" when
-- winner_registration_id is set (it becomes undrawn again if the winner deletes
-- their account, but a claimed prize stays final). skipped_registration_ids holds redrawn winners (no-shows):
-- they are left out of every later draw of the event.
-- ---------------------------------------------------------------------------
create table public.event_prizes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  sponsor text,
  winner_registration_id uuid references public.registrations (id) on delete set null,
  skipped_registration_ids uuid[] not null default '{}',
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  -- Text limits match LIMITS in lib/validation.js.
  constraint event_prizes_text_length check (length(name) <= 80 and length(sponsor) <= 80)
);

-- One prize per runner: a registration can be the winner of only one prize.
create unique index event_prizes_one_per_winner
  on public.event_prizes (winner_registration_id)
  where winner_registration_id is not null;

-- ---------------------------------------------------------------------------
-- waitlist_entries: a runner waiting for a slot in a FULL category. It is a
-- queue to notify, nothing is reserved: when a slot opens the runner sees it
-- in the app and whoever registers first gets it. Rows change only through
-- join_waitlist() and leave_waitlist(), and are removed when the runner
-- registers for the event (trigger in 02_triggers.sql).
-- ---------------------------------------------------------------------------
create table public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.event_categories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint waitlist_entries_unique unique (category_id, user_id)
);

-- ---------------------------------------------------------------------------
-- announcements: short messages the organizer posts to the runners of an event
-- (route change, delay, weather). Shown in the app only; nothing is sent to
-- phones. Posted and deleted by the organizer of the event; read by the
-- organizer and by runners with an active registration (03_security.sql).
-- ---------------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes for the lookups the app and the security rules make most often.
-- ---------------------------------------------------------------------------
create index announcements_event_id_idx on public.announcements (event_id, created_at desc);
create index waitlist_entries_user_id_idx on public.waitlist_entries (user_id);
create index event_prizes_event_id_idx on public.event_prizes (event_id);
create index events_organizer_id_idx on public.events (organizer_id);
create index events_status_start_at_idx on public.events (status, start_at);
create index registrations_user_id_idx on public.registrations (user_id);
create index registrations_category_id_idx on public.registrations (category_id, event_id);
create index registrations_scanned_by_idx on public.registrations (scanned_by);
create index registrations_paid_by_idx on public.registrations (paid_by);
create index registrations_cancelled_by_idx on public.registrations (cancelled_by);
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
alter table public.event_prizes enable row level security;
alter table public.waitlist_entries enable row level security;
alter table public.announcements enable row level security;
