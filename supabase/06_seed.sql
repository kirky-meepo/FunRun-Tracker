-- FunRun Tracker: sample data for the demo and the database tests.
-- Run AFTER 01 to 05 and AFTER `npm run accounts` (which creates the accounts).
-- Running it again only promotes the organizers again; it never adds a second
-- copy of the demo events.
--
-- What it adds (organizer: demo.organizer@example.com):
--   1. Cebu SRP Sunrise Run   published, 10 days away (weather forecast shows),
--                               three registrations to mark paid and scan
--   2. Cebu Business Park Night Run    published, 30 days away (beyond the 16-day
--                               forecast, so the app shows the fallback, TC-06)
--   3. Mactan Newtown Fun Run   completed two weeks ago, results published:
--                               5K with two tied times, 10K with one DNF
--   4. Plaza Independencia Day Run        draft, to show publishing and deleting a draft
--   5. Raffle prizes            the first two events get 9 sample prizes each
-- Dates are relative to when this file runs (Philippine time).

do $$
declare
  v_today date := (now() at time zone 'Asia/Manila')::date;
  v_organizer uuid;
  v_runners uuid[];
  v_event uuid;
  v_start timestamptz;
  v_3k uuid;
  v_5k uuid;
  v_10k uuid;
begin
  -- -------------------------------------------------------------------------
  -- Organizers. Every new account is a runner; only the administrator (this
  -- SQL editor) can promote one.
  -- -------------------------------------------------------------------------
  update public.profiles
  set role = 'organizer'
  where id in (
    select id from auth.users
    where email in (
      'demo.organizer@example.com',
      'test.organizer1@example.com',
      'test.organizer2@example.com'
    )
  );

  select id into v_organizer from auth.users where email = 'demo.organizer@example.com';

  select array_agg(id order by email) into v_runners
  from auth.users
  where email in (
    'demo.runner1@example.com', 'demo.runner2@example.com', 'demo.runner3@example.com',
    'demo.runner4@example.com', 'demo.runner5@example.com', 'demo.runner6@example.com'
  );

  if v_organizer is null or coalesce(array_length(v_runners, 1), 0) < 6 then
    raise exception 'The demo accounts do not exist yet. Run "npm run accounts" first, then run this file again.';
  end if;

  -- Checked by name, so it also works after the demo events were given to
  -- another organizer (supabase/make_organizer.sql).
  if exists (select 1 from public.events where name = 'Cebu SRP Sunrise Run') then
    raise notice 'The demo events already exist, so no events were added.';
    return;
  end if;

  -- -------------------------------------------------------------------------
  -- 1. Cebu SRP Sunrise Run: within the 16-day weather forecast range.
  -- -------------------------------------------------------------------------
  v_start := (v_today + 10 + time '05:30') at time zone 'Asia/Manila';

  insert into public.events (
    organizer_id, name, description, start_at, venue_name, venue_address,
    latitude, longitude, registration_deadline, status
  )
  values (
    v_organizer,
    'Cebu SRP Sunrise Run',
    'An early-morning run along the South Road Properties seaside. Race kits include a shirt and a bib.',
    v_start,
    'South Road Properties',
    'Cebu South Coastal Road, Cebu City',
    10.2713, 123.8651,
    v_start - interval '3 days',
    'published'
  )
  returning id into v_event;

  insert into public.event_categories (event_id, name, distance_km, slot_limit, fee)
  values (v_event, '3K', 3, 100, 0) returning id into v_3k;
  insert into public.event_categories (event_id, name, distance_km, slot_limit, fee)
  values (v_event, '5K', 5, 80, 500) returning id into v_5k;
  insert into public.event_categories (event_id, name, distance_km, slot_limit, fee)
  values (v_event, '10K', 10, 50, 800) returning id into v_10k;

  -- Paid (ready to scan), unpaid (mark as paid first, due in 3 days), and free.
  insert into public.registrations
    (user_id, event_id, category_id, shirt_size, bib_number, payment_status,
     paid_at, paid_by, payment_reference, payment_due_at)
  values
    (v_runners[1], v_event, v_5k, 'M', 1, 'paid', now(), v_organizer, 'OR-0001', null),
    (v_runners[2], v_event, v_10k, 'S', 2, 'unpaid', null, null, null, now() + interval '3 days'),
    (v_runners[3], v_event, v_3k, 'L', 3, 'not_required', null, null, null, null);

  -- -------------------------------------------------------------------------
  -- 2. Cebu Business Park Night Run: beyond the 16-day forecast range.
  -- -------------------------------------------------------------------------
  v_start := (v_today + 30 + time '18:00') at time zone 'Asia/Manila';

  insert into public.events (
    organizer_id, name, description, start_at, venue_name, venue_address,
    latitude, longitude, registration_deadline, status
  )
  values (
    v_organizer,
    'Cebu Business Park Night Run',
    'An evening run around the Cebu Business Park.',
    v_start,
    'Cebu Business Park',
    'Cardinal Rosales Avenue, Cebu City',
    10.3181, 123.9054,
    v_start - interval '5 days',
    'published'
  )
  returning id into v_event;

  insert into public.event_categories (event_id, name, distance_km, slot_limit, fee)
  values
    (v_event, '5K', 5, 150, 450),
    (v_event, '10K', 10, 100, 650);

  -- -------------------------------------------------------------------------
  -- 3. Mactan Newtown Fun Run: finished two weeks ago, results published.
  --    Inserted as published, then completed, because categories of a
  --    completed event cannot be added (02_triggers.sql).
  -- -------------------------------------------------------------------------
  v_start := (v_today - 14 + time '05:00') at time zone 'Asia/Manila';

  insert into public.events (
    organizer_id, name, description, start_at, venue_name, venue_address,
    latitude, longitude, registration_deadline, status
  )
  values (
    v_organizer,
    'Mactan Newtown Fun Run',
    'A flat route along the Mactan Newtown seaside.',
    v_start,
    'Mactan Newtown',
    'Punta Engano Road, Lapu-Lapu City',
    10.3274, 124.0128,
    v_start - interval '3 days',
    'published'
  )
  returning id into v_event;

  insert into public.event_categories (event_id, name, distance_km, slot_limit, fee)
  values (v_event, '5K', 5, 50, 400) returning id into v_5k;
  insert into public.event_categories (event_id, name, distance_km, slot_limit, fee)
  values (v_event, '10K', 10, 50, 600) returning id into v_10k;

  -- Everyone paid, claimed their kit the day before, and checked in.
  insert into public.registrations (
    user_id, event_id, category_id, shirt_size, bib_number, payment_status,
    paid_at, paid_by, kit_claimed_at, checked_in_at, scanned_by, created_at
  )
  select
    v_runners[n],
    v_event,
    case when n <= 3 then v_5k else v_10k end,
    (array['M', 'S', 'L', 'M', 'XL', 'S'])[n],
    n,
    'paid',
    v_start - interval '8 days',
    v_organizer,
    v_start - interval '1 day',
    v_start - interval '30 minutes',
    v_organizer,
    v_start - interval '10 days'
  from generate_series(1, 6) as n;

  -- 5K: bibs 2 and 3 tie, so both are ranked 2nd.
  -- 10K: bib 5 wins, bib 6 did not finish (listed last).
  insert into public.results (registration_id, finish_time, result_status, encoded_by, updated_at)
  select r.id, x.finish_time, x.result_status, v_organizer, v_start + interval '3 hours'
  from public.registrations r
  join (
    values
      (1, interval '00:24:10', 'finished'),
      (2, interval '00:26:45', 'finished'),
      (3, interval '00:26:45', 'finished'),
      (4, interval '00:52:20', 'finished'),
      (5, interval '00:49:05', 'finished'),
      (6, null::interval, 'did_not_finish')
  ) as x (bib, finish_time, result_status) on x.bib = r.bib_number
  where r.event_id = v_event;

  update public.events
  set status = 'completed', results_published = true
  where id = v_event;

  -- -------------------------------------------------------------------------
  -- 4. Plaza Independencia Day Run: a draft, visible only to the demo organizer.
  -- -------------------------------------------------------------------------
  v_start := (v_today + 45 + time '05:30') at time zone 'Asia/Manila';

  insert into public.events (
    organizer_id, name, description, start_at, venue_name, venue_address,
    latitude, longitude, registration_deadline
  )
  values (
    v_organizer,
    'Plaza Independencia Day Run',
    'Draft: not visible to runners until it is published.',
    v_start,
    'Plaza Independencia',
    'Pier Area, Cebu City',
    10.2925, 123.9058,
    v_start - interval '7 days'
  )
  returning id into v_event;

  insert into public.event_categories (event_id, name, distance_km, slot_limit, fee)
  values (v_event, '5K', 5, 60, 500);

  raise notice 'Demo events added.';
end
$$;

-- ---------------------------------------------------------------------------
-- 5. Raffle prizes for the two open demo events. A separate block, because the
--    block above stops early when the events already exist. Checked by event
--    and prize name, so running this file again adds nothing. The prize rules
--    check that the caller organizes the event, so each insert acts as that
--    event's organizer (the SQL editor has no signed-in user).
-- ---------------------------------------------------------------------------
do $$
declare
  v_event record;
begin
  for v_event in
    select id, organizer_id from public.events
    where name in ('Cebu SRP Sunrise Run', 'Cebu Business Park Night Run')
  loop
    -- Prizes are optional: a failure here must not undo the rest of the seed.
    begin
      perform set_config('request.jwt.claim.sub', v_event.organizer_id::text, true);

      insert into public.event_prizes (event_id, name, sponsor)
      select v_event.id, p.name, p.sponsor
      from (
        values
          ('Motorcycle (grand prize)', 'Sample motor shop', 1),
          ('Smartphone', 'Sample mobile store', 1),
          ('Home appliance', 'Sample appliance store', 1),
          ('Vacation package', 'Sample travel agency', 1),
          ('Sponsor gift pack', 'Sample sponsors', 5)
      ) as p (name, sponsor, quantity)
      cross join lateral generate_series(1, p.quantity)
      where not exists (
        select 1 from public.event_prizes x
        where x.event_id = v_event.id and x.name = p.name
      );
    exception when others then
      raise notice 'Sample prizes were not added: %', sqlerrm;
    end;
  end loop;

  perform set_config('request.jwt.claim.sub', '', true);
end
$$;
