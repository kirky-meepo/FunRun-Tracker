-- FunRun Tracker, step 3 of 5: who can read and change what.
-- Two layers:
--   1. Grants decide which tables and columns the app may touch at all.
--   2. Row-level security (RLS) policies decide which rows.
-- Registrations and results are never written directly by the app; those
-- changes go through the functions in 04_functions.sql.
-- Requirements: proposal Section 8.2 (Security, Privacy) and 9.4.

-- ---------------------------------------------------------------------------
-- Helper functions used by the policies. They are security definer so they can
-- look across tables without the policies calling each other in a loop.
-- Each one only answers a yes/no question about the signed-in user.
-- ---------------------------------------------------------------------------

-- Is the signed-in user an organizer?
create or replace function public.is_organizer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'organizer'
  );
$$;

-- Does the signed-in user organize this event?
create or replace function public.owns_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events
    where id = p_event_id and organizer_id = auth.uid()
  );
$$;

-- Does this registration belong to an event the signed-in user organizes?
create or replace function public.owns_registration_event(p_registration_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.registrations r
    join public.events e on e.id = r.event_id
    where r.id = p_registration_id and e.organizer_id = auth.uid()
  );
$$;

-- Has this runner registered (now or in the past) for one of the signed-in
-- user's events? Used so organizers can see contact and emergency details.
create or replace function public.is_my_participant(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.registrations r
    join public.events e on e.id = r.event_id
    where r.user_id = p_user_id and e.organizer_id = auth.uid()
  );
$$;

revoke execute on function
  public.is_organizer(),
  public.owns_event(uuid),
  public.owns_registration_event(uuid),
  public.is_my_participant(uuid)
from public, anon;

grant execute on function
  public.is_organizer(),
  public.owns_event(uuid),
  public.owns_registration_event(uuid),
  public.is_my_participant(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- Grants. Supabase gives the API roles full access to new tables by default,
-- so first take that away, then hand back only what the app needs.
-- The app always requires login, so the anon role gets nothing.
-- ---------------------------------------------------------------------------
revoke all on
  public.profiles, public.events, public.event_categories,
  public.registrations, public.results
from anon;

revoke truncate, references, trigger on
  public.profiles, public.events, public.event_categories,
  public.registrations, public.results
from authenticated;

-- Grant reads and deletes explicitly rather than relying on Supabase's
-- defaults. RLS policies below still decide which rows each user gets.
grant select on
  public.profiles, public.events, public.event_categories,
  public.registrations, public.results
to authenticated;
grant insert, delete on public.event_categories to authenticated;
grant delete on public.events, public.results to authenticated;

-- profiles: users edit their own contact details. role, id and created_at are
-- left out, so the app cannot change them. Rows are created by the sign-up
-- trigger and removed by delete_my_account().
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, contact_number, emergency_contact_name, emergency_contact_number)
  on public.profiles to authenticated;

-- events: organizer_id, status and results_published cannot be set on insert
-- (they take their defaults), and results_published only changes through
-- publish_results().
revoke insert, update on public.events from authenticated;
grant insert (name, description, start_at, venue_name, venue_address,
              latitude, longitude, registration_deadline,
              finish_name, finish_address, finish_latitude, finish_longitude,
              stations, payment_instructions, race_day_info)
  on public.events to authenticated;
grant update (name, description, start_at, venue_name, venue_address,
              latitude, longitude, registration_deadline, status,
              finish_name, finish_address, finish_latitude, finish_longitude,
              stations, payment_instructions, race_day_info)
  on public.events to authenticated;

-- event_categories: event_id cannot be changed after insert.
-- route: the race route drawn by the organizer.
revoke update on public.event_categories from authenticated;
grant update (name, distance_km, slot_limit, fee, route)
  on public.event_categories to authenticated;

-- registrations: read only. All changes go through database functions.
revoke insert, update, delete on public.registrations from authenticated;

-- results: read and delete (to clear a wrong entry). Saving goes through save_result().
revoke insert, update on public.results from authenticated;

-- event_prizes: only the event's organizer touches the table. The app may add
-- prizes and rename them; winner_registration_id, skipped_registration_ids and
-- claimed_at change only through draw_prize() and set_prize_claimed(), so the
-- draw cannot be rigged with a direct request. Runners read prizes through the
-- prize_board view (05_views.sql).
revoke all on public.event_prizes from anon;
revoke insert, update, truncate, references, trigger on public.event_prizes from authenticated;
grant select, delete on public.event_prizes to authenticated;
grant insert (event_id, name, sponsor) on public.event_prizes to authenticated;
grant update (name, sponsor) on public.event_prizes to authenticated;

-- waitlist_entries: read only. join_waitlist() and leave_waitlist() change it.
revoke all on public.waitlist_entries from anon;
revoke insert, update, delete, truncate, references, trigger on public.waitlist_entries from authenticated;
grant select on public.waitlist_entries to authenticated;

-- announcements: the organizer posts (event and text only) and deletes; nobody
-- edits. RLS below limits who can do each.
revoke all on public.announcements from anon;
revoke insert, update, truncate, references, trigger on public.announcements from authenticated;
grant select, delete on public.announcements to authenticated;
grant insert (event_id, body) on public.announcements to authenticated;

-- ---------------------------------------------------------------------------
-- profiles policies
-- Other runners' profiles are never readable. Organizers can read the profiles
-- of runners who registered for one of their events.
-- ---------------------------------------------------------------------------
create policy "Users read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Organizers read profiles of their participants"
  on public.profiles for select to authenticated
  using (public.is_my_participant(id));

create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- events policies
-- Everyone signed in sees events that are not drafts; the app's feed filters
-- for published upcoming events. Drafts are visible only to their organizer.
-- ---------------------------------------------------------------------------
create policy "Signed-in users read non-draft events"
  on public.events for select to authenticated
  using (status <> 'draft' or organizer_id = (select auth.uid()));

create policy "Organizers create events"
  on public.events for insert to authenticated
  with check (
    organizer_id = (select auth.uid())
    and status = 'draft'
    and public.is_organizer()
  );

create policy "Organizers update their own events"
  on public.events for update to authenticated
  using (organizer_id = (select auth.uid()))
  with check (organizer_id = (select auth.uid()));

-- The delete trigger in 02_triggers.sql rejects anything that is not a draft
-- with a clear message.
create policy "Organizers delete their own events"
  on public.events for delete to authenticated
  using (organizer_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- event_categories policies
-- ---------------------------------------------------------------------------
create policy "Users read categories of events they can see"
  on public.event_categories for select to authenticated
  using (exists (
    select 1 from public.events e where e.id = event_categories.event_id
  ));

create policy "Organizers add categories to their events"
  on public.event_categories for insert to authenticated
  with check (public.owns_event(event_id));

create policy "Organizers update categories of their events"
  on public.event_categories for update to authenticated
  using (public.owns_event(event_id))
  with check (public.owns_event(event_id));

create policy "Organizers delete categories of their events"
  on public.event_categories for delete to authenticated
  using (public.owns_event(event_id));

-- ---------------------------------------------------------------------------
-- registrations policies (read only; see 04_functions.sql for changes)
-- ---------------------------------------------------------------------------
create policy "Runners read their own registrations"
  on public.registrations for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Organizers read registrations for their events"
  on public.registrations for select to authenticated
  using (public.owns_event(event_id));

-- ---------------------------------------------------------------------------
-- results policies
-- Runners never read this table directly, not even their own result, so
-- nothing shows before the organizer publishes. They use the leaderboard view.
-- ---------------------------------------------------------------------------
create policy "Organizers read results of their events"
  on public.results for select to authenticated
  using (public.owns_registration_event(registration_id));

create policy "Organizers delete results of their events"
  on public.results for delete to authenticated
  using (public.owns_registration_event(registration_id));

-- ---------------------------------------------------------------------------
-- event_prizes policies (the triggers in 02_triggers.sql add the other rules)
-- ---------------------------------------------------------------------------
create policy "Organizers read prizes of their events"
  on public.event_prizes for select to authenticated
  using (public.owns_event(event_id));

create policy "Organizers add prizes to their events"
  on public.event_prizes for insert to authenticated
  with check (public.owns_event(event_id));

create policy "Organizers update prizes of their events"
  on public.event_prizes for update to authenticated
  using (public.owns_event(event_id))
  with check (public.owns_event(event_id));

create policy "Organizers delete prizes of their events"
  on public.event_prizes for delete to authenticated
  using (public.owns_event(event_id));

-- ---------------------------------------------------------------------------
-- waitlist_entries policies (read only)
-- ---------------------------------------------------------------------------
create policy "Runners read their own waitlist entries"
  on public.waitlist_entries for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Organizers read the waitlist of their events"
  on public.waitlist_entries for select to authenticated
  using (exists (
    select 1 from public.event_categories c
    where c.id = waitlist_entries.category_id and public.owns_event(c.event_id)
  ));

-- ---------------------------------------------------------------------------
-- announcements policies
-- ---------------------------------------------------------------------------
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

create policy "Organizers post announcements to their events"
  on public.announcements for insert to authenticated
  with check (public.owns_event(event_id));

create policy "Organizers delete announcements of their events"
  on public.announcements for delete to authenticated
  using (public.owns_event(event_id));
