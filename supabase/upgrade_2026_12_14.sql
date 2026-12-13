-- One-time upgrade for the live project (2026-12-14). Paste it in the Supabase
-- SQL editor and run it once. Files 01 to 05 already contain these changes, so
-- a fresh install does not need this file; delete it after running.
--
--   1. events.race_day_info: free text for parking, gear drop, start waves
--      (up to 1000 characters).
--   2. Waitlist for full categories: table waitlist_entries (read only through
--      the API), join_waitlist(), leave_waitlist(), my_waitlist(), and a
--      trigger that removes a runner's entries when they register.
--   3. registrations.team_name and set_team_name(): an optional team name the
--      runner types, so the organizer can group a team.
--   4. registrations.waiver_accepted_at, and register_for_event() now takes
--      p_waiver_accepted and refuses without it (the old two-argument version
--      is dropped).
--   5. Announcements: table announcements (organizer posts, registered
--      runners read).
--
-- Run it BEFORE publishing the new app: the new app uses all of these. Publish
-- right after: until then the OLD app cannot register runners, because it does
-- not send the waiver answer. It can be run twice without harm.

begin;

-- 1. Race-day info
alter table public.events add column if not exists race_day_info text;

alter table public.events drop constraint if exists events_extra_text_length;
alter table public.events
  add constraint events_extra_text_length check (
    length(finish_name) <= 120
    and length(finish_address) <= 250
    and length(payment_instructions) <= 500
    and length(race_day_info) <= 1000
  );

grant insert (race_day_info) on public.events to authenticated;
grant update (race_day_info) on public.events to authenticated;

-- 2. Waitlist
create table if not exists public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.event_categories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint waitlist_entries_unique unique (category_id, user_id)
);
create index if not exists waitlist_entries_user_id_idx on public.waitlist_entries (user_id);

alter table public.waitlist_entries enable row level security;
revoke all on public.waitlist_entries from anon;
revoke insert, update, delete, truncate, references, trigger on public.waitlist_entries from authenticated;
grant select on public.waitlist_entries to authenticated;

drop policy if exists "Runners read their own waitlist entries" on public.waitlist_entries;
create policy "Runners read their own waitlist entries"
  on public.waitlist_entries for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Organizers read the waitlist of their events" on public.waitlist_entries;
create policy "Organizers read the waitlist of their events"
  on public.waitlist_entries for select to authenticated
  using (exists (
    select 1 from public.event_categories c
    where c.id = waitlist_entries.category_id and public.owns_event(c.event_id)
  ));

create or replace function public.waitlist_leave_on_register()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.waitlist_entries w
  using public.event_categories c
  where w.user_id = new.user_id
    and c.id = w.category_id
    and c.event_id = new.event_id;
  return new;
end;
$$;

create or replace trigger registrations_leave_waitlist
  after insert on public.registrations
  for each row execute function public.waitlist_leave_on_register();

revoke execute on function public.waitlist_leave_on_register() from public, anon, authenticated;

create or replace function public.join_waitlist(p_category_id uuid)
returns public.waitlist_entries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_category public.event_categories;
  v_event public.events;
  v_active integer;
  v_entry public.waitlist_entries;
begin
  if v_user_id is null then
    raise exception 'Please log in first.';
  end if;

  if public.is_organizer() then
    raise exception 'Organizer accounts cannot join a waitlist.';
  end if;

  select * into v_category from public.event_categories where id = p_category_id;
  if not found then
    raise exception 'Race category not found.';
  end if;

  -- Same lock order as register_for_event: the event, then the category.
  select * into v_event from public.events where id = v_category.event_id for update;
  select * into v_category from public.event_categories where id = p_category_id for update;

  if v_event.status <> 'published' or now() >= v_event.registration_deadline then
    raise exception 'Registration is not open for this event.';
  end if;

  if exists (
    select 1 from public.registrations
    where user_id = v_user_id and event_id = v_event.id and status = 'registered'
  ) then
    raise exception 'You are already registered for this event.';
  end if;

  select count(*) into v_active
  from public.registrations
  where category_id = v_category.id and status = 'registered';

  if v_active < v_category.slot_limit then
    raise exception 'This category still has open slots. Register for it now.';
  end if;

  if (select count(*) from public.waitlist_entries where category_id = v_category.id) >= 100 then
    raise exception 'The waitlist for this category is full.';
  end if;

  -- Joining twice keeps the first place in line.
  insert into public.waitlist_entries (category_id, user_id)
  values (v_category.id, v_user_id)
  on conflict (category_id, user_id) do nothing;

  select * into v_entry
  from public.waitlist_entries
  where category_id = v_category.id and user_id = v_user_id;

  return v_entry;
end;
$$;

create or replace function public.leave_waitlist(p_category_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  delete from public.waitlist_entries
  where category_id = p_category_id and user_id = auth.uid();
end;
$$;

create or replace function public.my_waitlist()
returns table (
  category_id uuid,
  event_id uuid,
  event_name text,
  category_name text,
  queue_position bigint,
  waiting bigint,
  slots_left integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    w.category_id,
    c.event_id,
    e.name,
    c.name,
    (select count(*) from public.waitlist_entries o
      where o.category_id = w.category_id and (o.created_at, o.id) <= (w.created_at, w.id)),
    (select count(*) from public.waitlist_entries o where o.category_id = w.category_id),
    greatest(
      c.slot_limit - (select count(*)::integer from public.registrations r
        where r.category_id = c.id and r.status = 'registered'),
      0
    )
  from public.waitlist_entries w
  join public.event_categories c on c.id = w.category_id
  join public.events e on e.id = c.event_id
  where w.user_id = auth.uid()
    and e.status = 'published'
    and now() < e.registration_deadline
  order by w.created_at;
$$;

-- 3. Team name
alter table public.registrations
  add column if not exists team_name text check (length(team_name) between 1 and 40);

create or replace function public.set_team_name(
  p_registration_id uuid,
  p_team_name text
)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations;
  v_event_status text;
  v_name text := nullif(btrim(coalesce(p_team_name, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  if length(v_name) > 40 then
    raise exception 'The team name is too long (40 characters at most).';
  end if;

  select * into v_registration
  from public.registrations
  where id = p_registration_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Registration not found.';
  end if;

  if v_registration.status <> 'registered' then
    raise exception 'This registration was cancelled.';
  end if;

  select status into v_event_status from public.events where id = v_registration.event_id;
  if v_event_status not in ('published', 'closed') then
    raise exception 'The team name can only be changed before the race.';
  end if;

  update public.registrations
  set team_name = v_name
  where id = p_registration_id
  returning * into v_registration;

  return v_registration;
end;
$$;

-- 4. Waiver record
alter table public.registrations add column if not exists waiver_accepted_at timestamptz;

drop function if exists public.register_for_event(uuid, text);

create or replace function public.register_for_event(
  p_category_id uuid,
  p_shirt_size text,
  p_waiver_accepted boolean default false
)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_category public.event_categories;
  v_event public.events;
  v_profile public.profiles;
  v_active integer;
  v_bib integer;
  v_previous integer;
  v_registration public.registrations;
begin
  if v_user_id is null then
    raise exception 'Please log in first.';
  end if;

  if p_shirt_size is null or p_shirt_size not in ('XS', 'S', 'M', 'L', 'XL', 'XXL') then
    raise exception 'Please choose a valid shirt size.';
  end if;

  if p_waiver_accepted is distinct from true then
    raise exception 'Please accept the waiver to register.';
  end if;

  select * into v_category from public.event_categories where id = p_category_id;
  if not found then
    raise exception 'Race category not found.';
  end if;

  -- Lock the event, then the category. Other registrations for this event wait here.
  select * into v_event from public.events where id = v_category.event_id for update;
  select * into v_category from public.event_categories where id = p_category_id for update;

  if v_event.status <> 'published' then
    raise exception 'Registration is not open for this event.';
  end if;

  if now() >= v_event.registration_deadline then
    raise exception 'The registration deadline has passed.';
  end if;

  select * into v_profile from public.profiles where id = v_user_id;
  if coalesce(trim(v_profile.full_name), '') = ''
     or coalesce(trim(v_profile.contact_number), '') = ''
     or coalesce(trim(v_profile.emergency_contact_name), '') = ''
     or coalesce(trim(v_profile.emergency_contact_number), '') = '' then
    raise exception 'Please complete your profile (name, contact number, and emergency contact) before registering.';
  end if;

  if exists (
    select 1 from public.registrations
    where user_id = v_user_id and event_id = v_event.id and status = 'registered'
  ) then
    raise exception 'You are already registered for this event.';
  end if;

  select count(*) into v_active
  from public.registrations
  where category_id = v_category.id and status = 'registered';

  -- A runner may register again after cancelling, but not without limit: every
  -- registration takes a new bib number and a row that is kept.
  select count(*) into v_previous
  from public.registrations
  where user_id = v_user_id and event_id = v_event.id;

  if v_previous >= 3 then
    raise exception 'You have already registered for this event 3 times. Please contact the organizer.';
  end if;

  if v_active >= v_category.slot_limit then
    raise exception 'This category is full.';
  end if;

  -- Cancelled registrations still count here, so bib numbers are never reused.
  select coalesce(max(bib_number), 0) + 1 into v_bib
  from public.registrations
  where event_id = v_event.id;

  -- A paid category must be paid within 3 days (never after the registration
  -- deadline); after that the organizer may release the slot.
  insert into public.registrations (
    user_id, event_id, category_id, shirt_size, bib_number, payment_status, payment_due_at,
    waiver_accepted_at
  )
  values (
    v_user_id, v_event.id, v_category.id, p_shirt_size, v_bib,
    case when v_category.fee > 0 then 'unpaid' else 'not_required' end,
    case when v_category.fee > 0 then least(now() + interval '3 days', v_event.registration_deadline) end,
    now()
  )
  returning * into v_registration;

  return v_registration;

exception
  -- Backup for the duplicate check above: the partial unique index on
  -- (user_id, event_id) rejects a second active registration.
  when unique_violation then
    raise exception 'You are already registered for this event.';
end;
$$;

-- 5. Announcements
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists announcements_event_id_idx on public.announcements (event_id, created_at desc);

alter table public.announcements enable row level security;
revoke all on public.announcements from anon;
revoke insert, update, truncate, references, trigger on public.announcements from authenticated;
grant select, delete on public.announcements to authenticated;
grant insert (event_id, body) on public.announcements to authenticated;

drop policy if exists "Organizers and registered runners read announcements" on public.announcements;
create policy "Organizers and registered runners read announcements"
  on public.announcements for select to authenticated
  using (
    public.owns_event(event_id)
    or exists (
      select 1 from public.registrations r
      where r.event_id = announcements.event_id
        and r.user_id = (select auth.uid())
        and r.status = 'registered'
    )
  );

drop policy if exists "Organizers post announcements to their events" on public.announcements;
create policy "Organizers post announcements to their events"
  on public.announcements for insert to authenticated
  with check (public.owns_event(event_id));

drop policy if exists "Organizers delete announcements of their events" on public.announcements;
create policy "Organizers delete announcements of their events"
  on public.announcements for delete to authenticated
  using (public.owns_event(event_id));

revoke execute on function
  public.register_for_event(uuid, text, boolean),
  public.join_waitlist(uuid),
  public.leave_waitlist(uuid),
  public.my_waitlist(),
  public.set_team_name(uuid, text)
from public, anon;
grant execute on function
  public.register_for_event(uuid, text, boolean),
  public.join_waitlist(uuid),
  public.leave_waitlist(uuid),
  public.my_waitlist(),
  public.set_team_name(uuid, text)
to authenticated;

commit;
