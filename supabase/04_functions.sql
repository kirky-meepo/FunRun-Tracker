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
-- same bib number at the same moment (TC-11). The runner must have accepted the
-- waiver (p_waiver_accepted); the time is kept in waiver_accepted_at.
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- update_registration: change category and/or shirt size before the deadline.
-- The bib number stays the same. Payment status follows the new category:
--   new category is free                -> not_required
--   free before, new category has a fee -> unpaid
--   otherwise (unpaid or paid)          -> unchanged
-- A paid runner can only move to a category with the same fee as the amount
-- paid; for any other fee the organizer first undoes the payment.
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

    -- Otherwise the amount received would no longer match the fee (or, for a
    -- free category, the payment record would be erased).
    if v_registration.payment_status = 'paid' and v_new_category.fee <> v_registration.paid_amount then
      raise exception 'You already paid for this category. Ask the organizer to change your payment before switching categories.';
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

  -- The payment details follow the new payment status
  -- (see registrations_paid_details in 01_schema.sql).
  update public.registrations
  set category_id = v_category_id,
      shirt_size = p_shirt_size,
      payment_status = v_payment_status,
      payment_due_at = case
        when v_payment_status = 'not_required' then null
        when v_registration.payment_status = 'not_required'   -- free -> paid category
          then least(now() + interval '3 days', v_event.registration_deadline)
        else payment_due_at
      end,
      paid_at = case when v_payment_status = 'paid' then paid_at end,
      paid_by = case when v_payment_status = 'paid' then paid_by end,
      paid_amount = case when v_payment_status = 'paid' then paid_amount end,
      payment_reference = case when v_payment_status = 'paid' then payment_reference end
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
      cancelled_at = now(),
      cancelled_by = v_user_id
  where id = p_registration_id
  returning * into v_registration;

  return v_registration;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_payment_status: the event's organizer marks a registration paid or unpaid.
-- Marking it paid records when, by whom, and an optional reference number
-- (official receipt or GCash reference). Marking it unpaid again clears that.
-- The runner's registration slip is only a reference: the organizer finds the
-- runner in the participant list (by name, bib, or slip number) before this.
-- ---------------------------------------------------------------------------
-- p_expected_category_id: the category the organizer saw when confirming. If the
-- runner switched category in the meantime, "paid" is refused so the amount
-- received always matches the fee the organizer saw. Optional, so older callers
-- still work.
drop function if exists public.set_payment_status(uuid, text);
drop function if exists public.set_payment_status(uuid, text, text);

create or replace function public.set_payment_status(
  p_registration_id uuid,
  p_payment_status text,
  p_reference text default null,
  p_expected_category_id uuid default null
)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations;
  v_deadline timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  if p_payment_status is null or p_payment_status not in ('paid', 'unpaid') then
    raise exception 'Payment status must be paid or unpaid.';
  end if;

  if length(btrim(coalesce(p_reference, ''))) > 60 then
    raise exception 'The reference number is too long (60 characters at most).';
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

  -- A second "paid" would overwrite the first receipt reference and time.
  if p_payment_status = v_registration.payment_status then
    raise exception 'This registration is already marked as %.', p_payment_status;
  end if;

  if p_payment_status = 'unpaid' and v_registration.kit_claimed_at is not null then
    raise exception 'The race kit was already claimed, so the payment cannot be undone.';
  end if;

  if p_payment_status = 'paid'
     and p_expected_category_id is not null
     and p_expected_category_id <> v_registration.category_id then
    raise exception 'The runner changed category. Reload the page and check the amount.';
  end if;

  select registration_deadline into v_deadline from public.events where id = v_registration.event_id;

  update public.registrations
  set payment_status = p_payment_status,
      paid_at = case when p_payment_status = 'paid' then now() end,
      paid_by = case when p_payment_status = 'paid' then auth.uid() end,
      -- The fee now: kept as the amount received even if the runner changes category later.
      paid_amount = case when p_payment_status = 'paid'
        then (select fee from public.event_categories where id = v_registration.category_id) end,
      payment_reference = case when p_payment_status = 'paid' then nullif(btrim(p_reference), '') end,
      -- Undoing a payment gives the runner a fresh 3 days (never past the
      -- deadline); the old date is usually already past.
      payment_due_at = case
        when p_payment_status = 'unpaid'
          then least(now() + interval '3 days', v_deadline)
        else payment_due_at
      end
  where id = p_registration_id
  returning * into v_registration;

  return v_registration;
end;
$$;

-- ---------------------------------------------------------------------------
-- release_unpaid_registration: the organizer cancels ONE registration whose
-- payment is overdue, so the slot goes back to other runners. Only unpaid
-- registrations past their payment due date can be released, and only before
-- the race (event published or closed). The runner sees who cancelled it.
-- ---------------------------------------------------------------------------
create or replace function public.release_unpaid_registration(p_registration_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations;
  v_event public.events;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  select * into v_registration from public.registrations where id = p_registration_id;
  if not found or not public.owns_event(v_registration.event_id) then
    raise exception 'Registration not found.';
  end if;

  -- Lock the event, then the registration (same order as the runner functions).
  select * into v_event from public.events where id = v_registration.event_id for update;
  select * into v_registration from public.registrations where id = p_registration_id for update;

  if v_event.status not in ('published', 'closed') then
    raise exception 'Slots can only be released before the race.';
  end if;

  if v_registration.status <> 'registered' then
    raise exception 'This registration was already cancelled.';
  end if;

  if v_registration.payment_status <> 'unpaid' then
    raise exception 'Only unpaid registrations can be released.';
  end if;

  if v_registration.payment_due_at is null or now() < v_registration.payment_due_at then
    raise exception 'The payment is not overdue yet.';
  end if;

  update public.registrations
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = auth.uid()
  where id = p_registration_id
  returning * into v_registration;

  return v_registration;
end;
$$;

-- ---------------------------------------------------------------------------
-- release_overdue_registrations: the same for every overdue unpaid
-- registration of one event at once. Returns how many slots were released.
-- ---------------------------------------------------------------------------
create or replace function public.release_overdue_registrations(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.organizer_id <> auth.uid() then
    raise exception 'Event not found.';
  end if;

  if v_event.status not in ('published', 'closed') then
    raise exception 'Slots can only be released before the race.';
  end if;

  update public.registrations
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = auth.uid()
  where event_id = p_event_id
    and status = 'registered'
    and payment_status = 'unpaid'
    and payment_due_at < now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- organizer_cancel_registration: the organizer removes ONE registration from
-- their own event before the race (a duplicate, a fake sign-up, a no-show).
-- The slot goes back to other runners and the runner sees that the organizer
-- cancelled it. A paid registration keeps its payment record; any refund is
-- settled outside the app. Not possible once the kit is claimed.
-- ---------------------------------------------------------------------------
create or replace function public.organizer_cancel_registration(p_registration_id uuid)
returns public.registrations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.registrations;
  v_event public.events;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  select * into v_registration from public.registrations where id = p_registration_id;
  if not found or not public.owns_event(v_registration.event_id) then
    raise exception 'Registration not found.';
  end if;

  -- Lock the event, then the registration (same order as the other functions).
  select * into v_event from public.events where id = v_registration.event_id for update;
  select * into v_registration from public.registrations where id = p_registration_id for update;

  if v_event.status not in ('published', 'closed') then
    raise exception 'Registrations can only be removed before the race.';
  end if;

  if v_registration.status <> 'registered' then
    raise exception 'This registration was already cancelled.';
  end if;

  if v_registration.kit_claimed_at is not null then
    raise exception 'The race kit was already claimed, so this registration can no longer be removed.';
  end if;

  update public.registrations
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = auth.uid()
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

  -- Same message for unknown and foreign tickets (TC-13), so a scan reveals
  -- nothing about other organizers' events.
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
-- list_accounts: the organizer's Accounts tab. Every account that has signed
-- up, newest first: name, role, when it joined, when it last logged in, and
-- its active registrations in the signed-in organizer's OWN events (event,
-- category, bib, payment). Phone numbers and emergency contacts are left out
-- on purpose, and the email is shown only for the organizer's own participants
-- (proposal Section 8.2: contact details are for the organizer of an event the
-- runner registered for). Emails and log-in times live in auth.users, which the
-- app cannot read, so this runs in the database. Organizers only.
-- ---------------------------------------------------------------------------
create or replace function public.list_accounts()
returns table (
  id uuid,
  full_name text,
  email text,
  role text,
  joined_at timestamptz,
  last_sign_in_at timestamptz,
  registrations jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  if not public.is_organizer() then
    raise exception 'Only organizers can see the list of accounts.';
  end if;

  return query
  select
    p.id,
    p.full_name,
    -- An email is shown only for the caller and the caller's own participants.
    case when p.id = auth.uid() or public.is_my_participant(p.id) then u.email::text end,
    p.role,
    p.created_at,
    u.last_sign_in_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'event_id', e.id,
            'event_name', e.name,
            'event_start_at', e.start_at,
            'category_name', c.name,
            'bib_number', r.bib_number,
            'payment_status', r.payment_status
          )
          order by e.start_at
        )
        from public.registrations r
        join public.events e on e.id = r.event_id
        join public.event_categories c on c.id = r.category_id
        where r.user_id = p.id
          and r.status = 'registered'
          and e.organizer_id = auth.uid()
      ),
      '[]'::jsonb
    )
  from public.profiles p
  join auth.users u on u.id = p.id
  order by p.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- delete_my_account: removes the signed-in user's login, profile,
-- registrations, and results (FR-18). The app cannot delete a login with the
-- public key, so this runs in the database.
-- An organizer who still manages a non-draft event is blocked, because deleting
-- the event would also delete other runners' registrations. A runner with a
-- paid registration for a race that has not been held is blocked too, because
-- the organizer would lose the record of that payment. Their draft events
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

  -- Deleting the account erases its registrations, including the organizer's
  -- only record of a payment for a race that has not been held yet.
  if exists (
    select 1
    from public.registrations r
    join public.events e on e.id = r.event_id
    where r.user_id = v_user_id
      and r.payment_status = 'paid'
      and e.status in ('published', 'closed')
  ) then
    raise exception 'You have a paid registration for an upcoming race, so your account cannot be deleted yet. Ask the organizer, or try again after the race.';
  end if;

  -- Bib numbers are the highest bib + 1: deleting the last runner's
  -- registration would hand the same bib to the next runner.
  if exists (
    select 1
    from public.registrations r
    join public.events e on e.id = r.event_id
    where r.user_id = v_user_id
      and r.status = 'registered'
      and e.status in ('published', 'closed')
  ) then
    raise exception 'You are registered for an upcoming race, so your account cannot be deleted yet. Cancel the registration first, or try again after the race.';
  end if;

  delete from public.events where organizer_id = v_user_id;

  -- Deleting the login cascades to the profile, then registrations, then results.
  delete from auth.users where id = v_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- draw_prize: the organizer draws the winner of one raffle prize on race day.
-- The pick happens here, not in the app, so it cannot be steered.
--   - the event must be closed or completed, and the race must have started
--   - eligible: checked in (Scan > Race-day check-in), not unpaid, not
--     cancelled, not the organizer, not already a winner, not skipped before
--   - one prize per runner
-- p_redraw = true replaces the current winner (for example a no-show). That
-- runner is skipped for every prize of this event from then on. A claimed
-- prize cannot be redrawn.
-- ---------------------------------------------------------------------------
create or replace function public.draw_prize(
  p_prize_id uuid,
  p_redraw boolean default false
)
returns public.event_prizes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prize public.event_prizes;
  v_event public.events;
  v_winner uuid;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  select * into v_prize from public.event_prizes where id = p_prize_id;
  if not found or not public.owns_event(v_prize.event_id) then
    raise exception 'Prize not found.';
  end if;

  -- Lock the event, then the prize (same order as the other functions).
  select * into v_event from public.events where id = v_prize.event_id for update;
  select * into v_prize from public.event_prizes where id = p_prize_id for update;
  if not found then
    raise exception 'Prize not found.';
  end if;

  if v_event.status not in ('closed', 'completed') then
    raise exception 'Close registration first, then draw on race day.';
  end if;

  if now() < v_event.start_at then
    raise exception 'Drawing opens when the race starts.';
  end if;

  -- Checked first: a winner who deleted their account leaves claimed_at behind.
  if v_prize.claimed_at is not null then
    raise exception 'The winner already claimed this prize, so it cannot be drawn again.';
  end if;

  if v_prize.winner_registration_id is not null and not coalesce(p_redraw, false) then
    raise exception 'This prize was already drawn.';
  end if;

  select r.id into v_winner
  from public.registrations r
  where r.event_id = v_event.id
    and r.status = 'registered'
    and r.checked_in_at is not null
    and r.payment_status <> 'unpaid'
    and r.user_id <> v_event.organizer_id
    and r.id is distinct from v_prize.winner_registration_id
    and not exists (
      select 1 from public.event_prizes w where w.winner_registration_id = r.id
    )
    and not exists (
      select 1 from public.event_prizes s
      where s.event_id = v_event.id and r.id = any (s.skipped_registration_ids)
    )
  order by gen_random_uuid()
  limit 1;

  if v_winner is null then
    raise exception 'Nobody can win this prize right now. Runners must be checked in (Scan, then Race-day check-in) and must not have won or been skipped already.';
  end if;

  update public.event_prizes
  set winner_registration_id = v_winner,
      claimed_at = null,
      skipped_registration_ids = case
        when v_prize.winner_registration_id is not null
          then array_append(skipped_registration_ids, v_prize.winner_registration_id)
        else skipped_registration_ids
      end
  where id = v_prize.id
  returning * into v_prize;

  return v_prize;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_prize_claimed: the organizer records that the winner took the prize
-- (or undoes it). The prize must have a winner.
-- ---------------------------------------------------------------------------
create or replace function public.set_prize_claimed(
  p_prize_id uuid,
  p_claimed boolean
)
returns public.event_prizes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prize public.event_prizes;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.';
  end if;

  if p_claimed is null then
    raise exception 'Say whether the prize was claimed.';
  end if;

  select * into v_prize from public.event_prizes where id = p_prize_id for update;
  if not found or not public.owns_event(v_prize.event_id) then
    raise exception 'Prize not found.';
  end if;

  if v_prize.winner_registration_id is null then
    raise exception 'This prize has no winner yet.';
  end if;

  update public.event_prizes
  set claimed_at = case when p_claimed then coalesce(claimed_at, now()) end
  where id = p_prize_id
  returning * into v_prize;

  return v_prize;
end;
$$;

-- ---------------------------------------------------------------------------
-- join_waitlist / leave_waitlist / my_waitlist: a runner queues for a FULL
-- category. Nothing is reserved: when a slot opens the runner is told in the
-- app (my_waitlist shows slots_left > 0) and whoever registers first gets it.
-- The entry is removed when the runner registers for the event (trigger).
-- ---------------------------------------------------------------------------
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

-- The caller's waitlist entries for events that still accept registrations,
-- with their place in line and how many slots are open right now.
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

-- ---------------------------------------------------------------------------
-- set_team_name: a runner types a team name on their own registration, so the
-- organizer can group, count, and mark a team as paid. Empty clears it.
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Only signed-in users may call these functions.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.join_waitlist(uuid),
  public.leave_waitlist(uuid),
  public.my_waitlist(),
  public.set_team_name(uuid, text),
  public.draw_prize(uuid, boolean),
  public.set_prize_claimed(uuid, boolean),
  public.register_for_event(uuid, text, boolean),
  public.update_registration(uuid, uuid, text),
  public.cancel_registration(uuid),
  public.set_payment_status(uuid, text, text, uuid),
  public.release_unpaid_registration(uuid),
  public.release_overdue_registrations(uuid),
  public.organizer_cancel_registration(uuid),
  public.scan_ticket(uuid, text),
  public.save_result(uuid, integer, text, interval),
  public.publish_results(uuid, boolean),
  public.list_accounts(),
  public.delete_my_account()
from public, anon;

grant execute on function
  public.join_waitlist(uuid),
  public.leave_waitlist(uuid),
  public.my_waitlist(),
  public.set_team_name(uuid, text),
  public.draw_prize(uuid, boolean),
  public.set_prize_claimed(uuid, boolean),
  public.register_for_event(uuid, text, boolean),
  public.update_registration(uuid, uuid, text),
  public.cancel_registration(uuid),
  public.set_payment_status(uuid, text, text, uuid),
  public.release_unpaid_registration(uuid),
  public.release_overdue_registrations(uuid),
  public.organizer_cancel_registration(uuid),
  public.scan_ticket(uuid, text),
  public.save_result(uuid, integer, text, interval),
  public.publish_results(uuid, boolean),
  public.list_accounts(),
  public.delete_my_account()
to authenticated;
