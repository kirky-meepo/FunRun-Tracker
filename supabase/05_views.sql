-- FunRun Tracker, step 5 of 5: read-only views for data that runners may see
-- about other runners, without seeing who those runners are.
-- Requirements: proposal Section 9.3; handoff rules 5 and 6.
--
-- Runners must see slot counts and published results that include other
-- runners' registrations, which row-level security hides from them. So each
-- view is built in two parts:
--   1. A function in the "private" schema counts or ranks every registration
--      with the owner's rights (security definer) and returns ONLY the columns
--      runners may see. The private schema is not part of the Supabase API,
--      so the app cannot call these functions directly.
--   2. A view in "public" (what the app reads) selects from that function.
--      The view itself runs with the caller's rights (security_invoker = true),
--      as the Supabase Security Advisor recommends.
--
-- This file can be run again after a change: it replaces the views.

drop view if exists public.prize_board;
drop view if exists public.leaderboard;
drop view if exists public.category_slots;

-- ---------------------------------------------------------------------------
-- The private schema. Signed-in users may use it, but only through the views:
-- it is not in the API's exposed schemas, so there is no /rpc/ URL for it.
-- ---------------------------------------------------------------------------
create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- category_slots: slots left per category (FR-04), with no runner details.
-- Drafts are visible only to their own organizer, same as the events table.
-- ---------------------------------------------------------------------------
create or replace function private.category_slots()
returns table (
  category_id uuid,
  event_id uuid,
  name text,
  distance_km numeric,
  fee numeric,
  slot_limit integer,
  active_registrations integer,
  slots_left integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.event_id,
    c.name,
    c.distance_km,
    c.fee,
    c.slot_limit,
    (count(r.id) filter (where r.status = 'registered'))::integer,
    (c.slot_limit - count(r.id) filter (where r.status = 'registered'))::integer
  from public.event_categories c
  join public.events e on e.id = c.event_id
  left join public.registrations r on r.category_id = c.id
  where e.status <> 'draft' or e.organizer_id = auth.uid()
  group by c.id;
$$;

create view public.category_slots
with (security_invoker = true)
as
select
  category_id,
  event_id,
  name,
  distance_km,
  fee,
  slot_limit,
  active_registrations,
  slots_left
from private.category_slots();

-- ---------------------------------------------------------------------------
-- leaderboard: official results per category (FR-13, TC-17).
--   - only for events whose results are published (TC-09)
--   - ranked within each category; equal finish times share a rank
--   - DNF and DNS rows have no rank and sort last (use status_order)
-- Shows only category, rank, bib, runner name, finish time, and result status.
-- Suggested app ordering:
--   .order('category_name').order('status_order').order('rank').order('bib_number')
-- ---------------------------------------------------------------------------
create or replace function private.leaderboard()
returns table (
  event_id uuid,
  category_id uuid,
  category_name text,
  distance_km numeric,
  rank bigint,
  bib_number integer,
  runner_name text,
  finish_time interval,
  result_status text,
  status_order integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id,
    c.id,
    c.name,
    c.distance_km,
    case
      when res.result_status = 'finished'
        then rank() over (
          partition by c.id, res.result_status = 'finished'
          order by res.finish_time
        )
    end,
    r.bib_number,
    p.full_name,
    res.finish_time,
    res.result_status,
    case res.result_status
      when 'finished' then 0
      when 'did_not_finish' then 1
      else 2
    end
  from public.results res
  join public.registrations r on r.id = res.registration_id
  join public.event_categories c on c.id = r.category_id
  join public.events e on e.id = r.event_id
  join public.profiles p on p.id = r.user_id
  where e.results_published
    and r.status = 'registered';
$$;

create view public.leaderboard
with (security_invoker = true)
as
select
  event_id,
  category_id,
  category_name,
  distance_km,
  rank,
  bib_number,
  runner_name,
  finish_time,
  result_status,
  status_order
from private.leaderboard();

-- ---------------------------------------------------------------------------
-- prize_board: raffle prizes (the event_prizes table itself is organizer-only).
--   - everyone who can see the event sees the prize list ("what you can win")
--   - the winner's bib and name appear only once the prize is drawn; the
--     winning registration id is shown to the event's organizer only
--   - is_mine tells a runner that they are the winner
--   - drafts are visible only to their own organizer, same as the events table
-- ---------------------------------------------------------------------------
create or replace function private.prize_board()
returns table (
  prize_id uuid,
  event_id uuid,
  name text,
  sponsor text,
  winner_bib integer,
  winner_name text,
  claimed_at timestamptz,
  redraw_count integer,
  is_mine boolean,
  winner_registration_id uuid,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.event_id,
    p.name,
    p.sponsor,
    r.bib_number,
    pr.full_name,
    p.claimed_at,
    cardinality(p.skipped_registration_ids),
    coalesce(r.user_id = auth.uid(), false),
    case when e.organizer_id = auth.uid() then r.id end,
    p.created_at
  from public.event_prizes p
  join public.events e on e.id = p.event_id
  left join public.registrations r on r.id = p.winner_registration_id
  left join public.profiles pr on pr.id = r.user_id
  where e.status <> 'draft' or e.organizer_id = auth.uid();
$$;

create view public.prize_board
with (security_invoker = true)
as
select
  prize_id,
  event_id,
  name,
  sponsor,
  winner_bib,
  winner_name,
  claimed_at,
  redraw_count,
  is_mine,
  winner_registration_id,
  created_at
from private.prize_board();

-- ---------------------------------------------------------------------------
-- Signed-in users may read the views (and run the functions behind them);
-- nobody may write through them. Not-signed-in users (anon) get nothing.
-- ---------------------------------------------------------------------------
revoke execute on function private.category_slots(), private.leaderboard(), private.prize_board()
  from public, anon;
grant execute on function private.category_slots(), private.leaderboard(), private.prize_board()
  to authenticated;

revoke all on public.category_slots, public.leaderboard, public.prize_board
  from public, anon, authenticated;
grant select on public.category_slots, public.leaderboard, public.prize_board to authenticated;
