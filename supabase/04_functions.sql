-- FunRun Tracker, step 4 of 5: database functions the app calls with
-- supabase.rpc('function_name', { ...arguments }).
-- Requirements: proposal Section 9.3 and 9.4, handoff "Rules that are easy to get wrong".
--
-- Every function is security definer (it runs with full table access) and
-- checks auth.uid() itself, so the rules hold no matter what the app sends.
-- Errors are raised as plain sentences; the app shows error.message to the user.
--
-- Locking order, used everywhere to avoid deadlocks: the event row first,
-- then the category or registration row.

-- ---------------------------------------------------------------------------
-- register_for_event: create a registration and assign the next bib number.
-- Locking the event row means two runners can never take the last slot or the
-- same bib number at the same moment (TC-11).
-- ---------------------------------------------------------------------------
create or replace function public.register_for_event(
  p_category_id uuid,
  p_shirt_size text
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
  v_registration public.registrations;
begin
  if v_user_id is null then
    raise exception 'Please log in first.';
  end if;

  if p_shirt_size is null or p_shirt_size not in ('XS', 'S', 'M', 'L', 'XL', 'XXL') then
    raise exception 'Please choose a valid shirt size.';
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

  if v_active >= v_category.slot_limit then
    raise exception 'This category is full.';
  end if;

  -- Cancelled registrations still count here, so bib numbers are never reused.
  select coalesce(max(bib_number), 0) + 1 into v_bib
  from public.registrations
  where event_id = v_event.id;

  insert into public.registrations (
    user_id, event_id, category_id, shirt_size, bib_number, payment_status
  )
  values (
    v_user_id, v_event.id, v_category.id, p_shirt_size, v_bib,
    case when v_category.fee > 0 then 'unpaid' else 'not_required' end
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

-- ---------------------------------------------------------------------------
-- update_registration: change category and/or shirt size before the deadline.
-- The bib number stays the same. Payment status follows the new category:
--   new category is free                -> not_required
--   free before, new category has a fee -> unpaid
--   otherwise (unpaid or paid)          -> unchanged
-- ---------------------------------------------------------------------------
create or replace function public.update_registration(
  p_registration_id uuid,
  p_category_id uuid,
  p_shirt_size text
)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_registration public.registrations;
  v_event public.events;
  v_new_category public.event_categories;
  v_category_id uuid;
  v_payment_status text;
  v_active integer;
begin
  if v_user_id is null then
    raise exception 'Please log in first.';
  end if;

  if p_shirt_size is null or p_shirt_size not in ('XS', 'S', 'M', 'L', 'XL', 'XXL') then
    raise exception 'Please choose a valid shirt size.';
  end if;

  select * into v_registration
  from public.registrations
  where id = p_registration_id and user_id = v_user_id;
  if not found then
    raise exception 'Registration not found.';
  end if;

  -- Lock the event, then re-read the registration under lock.
  select * into v_event from public.events where id = v_registration.event_id for update;
  select * into v_registration from public.registrations where id = p_registration_id for update;

  if v_registration.status <> 'registered' then
    raise exception 'This registration was cancelled.';
  end if;

  if v_event.status <> 'published' then
    raise exception 'Registration changes are closed for this event.';
  end if;

  if now() >= v_event.registration_deadline then
    raise exception 'The registration deadline has passed.';
  end if;

  if v_registration.kit_claimed_at is not null then
    raise exception 'Your race kit was already claimed, so this registration can no longer be changed.';
  end if;

  v_category_id := coalesce(p_category_id, v_registration.category_id);
  v_payment_status := v_registration.payment_status;

  if v_category_id <> v_registration.category_id then
    select * into v_new_category
    from public.event_categories
    where id = v_category_id and event_id = v_event.id
    for update;
    if not found then
      raise exception 'That category is not part of this event.';
    end if;

    select count(*) into v_active
    from public.registrations
    where category_id = v_new_category.id and status = 'registered';

    if v_active >= v_new_category.slot_limit then
      raise exception 'That category is full.';
    end if;

    if v_new_category.fee = 0 then
      v_payment_status := 'not_required';
    elsif v_registration.payment_status = 'not_required' then
      v_payment_status := 'unpaid';
    end if;
  end if;

  update public.registrations
  set category_id = v_category_id,
      shirt_size = p_shirt_size,
      payment_status = v_payment_status
  where id = p_registration_id
  returning * into v_registration;

  return v_registration;
end;
$$;

-- ---------------------------------------------------------------------------
-- cancel_registration: mark the registration cancelled (never deleted).
-- This frees the slot; the bib number is not reused.
-- ---------------------------------------------------------------------------
create or replace function public.cancel_registration(p_registration_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_registration public.registrations;
  v_event public.events;
begin
  if v_user_id is null then
    raise exception 'Please log in first.';
  end if;

  select * into v_registration
  from public.registrations
  where id = p_registration_id and user_id = v_user_id;
  if not found then
    raise exception 'Registration not found.';
  end if;

  select * into v_event from public.events where id = v_registration.event_id for update;
  select * into v_registration from public.registrations where id = p_registration_id for update;

  if v_registration.status = 'cancelled' then
    raise exception 'This registration is already cancelled.';
  end if;

  if v_event.status not in ('published', 'closed') then
    raise exception 'This registration can no longer be cancelled.';
  end if;

  if now() >= v_event.registration_deadline then
    raise exception 'The registration deadline has passed.';
  end if;

  if v_registration.kit_claimed_at is not null then
    raise exception 'Your race kit was already claimed, so this registration can no longer be cancelled.';
  end if;

  update public.registrations
  set status = 'cancelled',
      cancelled_at = now()
  where id = p_registration_id
  returning * into v_registration;

  return v_registration;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_payment_status: the event's organizer marks a registration paid or unpaid.
-- ---------------------------------------------------------------------------
create or replace function public.set_payment_status(
  p_registration_id uuid,
  p_payment_status text
)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  if p_payment_status is null or p_payment_status not in ('paid', 'unpaid') then
    raise exception 'Payment status must be paid or unpaid.';
  end if;

  select * into v_registration
  from public.registrations
  where id = p_registration_id
  for update;

  if not found or not public.owns_event(v_registration.event_id) then
    raise exception 'Registration not found.';
  end if;

  if v_registration.status <> 'registered' then
    raise exception 'This registration was cancelled.';
  end if;

  if v_registration.payment_status = 'not_required' then
    raise exception 'This category has no fee, so no payment is needed.';
  end if;

  update public.registrations
  set payment_status = p_payment_status
  where id = p_registration_id
  returning * into v_registration;

  return v_registration;
end;
$$;

-- ---------------------------------------------------------------------------
-- scan_ticket: the organizer scans a QR ticket (the token inside the QR code).
--   p_mode 'kit_claim' (default) records the kit as claimed.
--   p_mode 'check_in' records race-day check-in (Could-have, FR-19).
-- Manual lookup uses the same function: the organizer's participant list
-- includes each ticket_token, so the app passes that token here.
-- Returns the details the organizer needs to hand out the kit.
-- ---------------------------------------------------------------------------
create or replace function public.scan_ticket(
  p_ticket_token uuid,
  p_mode text default 'kit_claim'
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations;
  v_event_status text;
  v_runner_name text;
  v_category_name text;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  if p_mode is null or p_mode not in ('kit_claim', 'check_in') then
    raise exception 'Unknown scan mode.';
  end if;

  select * into v_registration
  from public.registrations
  where ticket_token = p_ticket_token
  for update;

  -- Same message for unknown tickets and other organizers' tickets (TC-13),
  -- so a scan never reveals anything about events you do not manage.
  if not found or not public.owns_event(v_registration.event_id) then
    raise exception 'This ticket is not for one of your events.';
  end if;

  select status into v_event_status from public.events where id = v_registration.event_id;
  if v_event_status = 'cancelled' then
    raise exception 'This event was cancelled.';
  end if;

  if v_registration.status = 'cancelled' then
    raise exception 'This registration was cancelled.';
  end if;

  if v_registration.payment_status = 'unpaid' then
    raise exception 'Payment not confirmed.';
  end if;

  if p_mode = 'kit_claim' then
    if v_registration.kit_claimed_at is not null then
      raise exception 'This kit was already claimed.';
    end if;

    update public.registrations
    set kit_claimed_at = now(),
        scanned_by = auth.uid()
    where id = v_registration.id
    returning * into v_registration;
  else
    if v_registration.checked_in_at is not null then
      raise exception 'This runner is already checked in.';
    end if;

    update public.registrations
    set checked_in_at = now(),
        scanned_by = auth.uid()
    where id = v_registration.id
    returning * into v_registration;
  end if;

  select full_name into v_runner_name from public.profiles where id = v_registration.user_id;
  select name into v_category_name from public.event_categories where id = v_registration.category_id;

  return json_build_object(
    'registration_id', v_registration.id,
    'bib_number', v_registration.bib_number,
    'runner_name', v_runner_name,
    'category_name', v_category_name,
    'shirt_size', v_registration.shirt_size,
    'kit_claimed_at', v_registration.kit_claimed_at,
    'checked_in_at', v_registration.checked_in_at
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- save_result: the organizer encodes (or corrects) one runner's result by bib.
-- p_finish_time is a time like '00:27:45' (hours:minutes:seconds) and is
-- required only when p_result_status is 'finished'.
-- The event must be closed or completed first.
-- ---------------------------------------------------------------------------
create or replace function public.save_result(
  p_event_id uuid,
  p_bib_number integer,
  p_result_status text,
  p_finish_time interval default null
)
returns public.results
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_registration public.registrations;
  v_result public.results;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if not found or v_event.organizer_id <> auth.uid() then
    raise exception 'Event not found.';
  end if;

  if v_event.status not in ('closed', 'completed') then
    raise exception 'Close the event before encoding results.';
  end if;

  if p_result_status is null
     or p_result_status not in ('finished', 'did_not_finish', 'did_not_start') then
    raise exception 'Choose finished, did not finish, or did not start.';
  end if;

  if p_result_status = 'finished' and (
       p_finish_time is null
       or p_finish_time <= interval '0'
       or p_finish_time >= interval '24 hours'
     ) then
    raise exception 'Enter a valid finish time (HH:MM:SS).';
  end if;

  select * into v_registration
  from public.registrations
  where event_id = p_event_id and bib_number = p_bib_number;
  if not found then
    raise exception 'No runner has bib number % in this event.', p_bib_number;
  end if;

  if v_registration.status <> 'registered' then
    raise exception 'Bib number % belongs to a cancelled registration.', p_bib_number;
  end if;

  insert into public.results (registration_id, finish_time, result_status, encoded_by, updated_at)
  values (
    v_registration.id,
    case when p_result_status = 'finished' then p_finish_time end,
    p_result_status,
    auth.uid(),
    now()
  )
  on conflict (registration_id) do update
  set finish_time = excluded.finish_time,
      result_status = excluded.result_status,
      encoded_by = excluded.encoded_by,
      updated_at = excluded.updated_at
  returning * into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- publish_results: the organizer publishes (or hides again) an event's results.
-- Runners see nothing on the leaderboard until results are published (TC-09).
-- ---------------------------------------------------------------------------
create or replace function public.publish_results(
  p_event_id uuid,
  p_publish boolean default true
)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.organizer_id <> auth.uid() then
    raise exception 'Event not found.';
  end if;

  if p_publish then
    if v_event.status not in ('closed', 'completed') then
      raise exception 'Close the event before publishing results.';
    end if;

    if not exists (
      select 1
      from public.results res
      join public.registrations r on r.id = res.registration_id
      where r.event_id = p_event_id
    ) then
      raise exception 'Encode at least one result before publishing.';
    end if;
  end if;

  update public.events
  set results_published = coalesce(p_publish, false)
  where id = p_event_id
  returning * into v_event;

  return v_event;
end;
$$;

-- ---------------------------------------------------------------------------
-- delete_my_account: removes the signed-in user's login, profile,
-- registrations, and results (FR-18). The app cannot delete a login with the
-- public key, so this runs in the database.
-- An organizer who still manages a non-draft event is blocked, because deleting
-- the event would also delete other runners' registrations. Their draft events
-- are deleted with the account.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Please log in first.';
  end if;

  if exists (
    select 1 from public.events
    where organizer_id = v_user_id and status <> 'draft'
  ) then
    raise exception 'You still manage events, so this account cannot be deleted. Contact the administrator.';
  end if;

  delete from public.events where organizer_id = v_user_id;

  -- Deleting the login cascades to the profile, then registrations, then results.
  delete from auth.users where id = v_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Only signed-in users may call these functions.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.register_for_event(uuid, text),
  public.update_registration(uuid, uuid, text),
  public.cancel_registration(uuid),
  public.set_payment_status(uuid, text),
  public.scan_ticket(uuid, text),
  public.save_result(uuid, integer, text, interval),
  public.publish_results(uuid, boolean),
  public.delete_my_account()
from public, anon;

grant execute on function
  public.register_for_event(uuid, text),
  public.update_registration(uuid, uuid, text),
  public.cancel_registration(uuid),
  public.set_payment_status(uuid, text),
  public.scan_ticket(uuid, text),
  public.save_result(uuid, integer, text, interval),
  public.publish_results(uuid, boolean),
  public.delete_my_account()
to authenticated;
