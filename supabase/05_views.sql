-- FunRun Tracker, step 5 of 5: read-only views for data that runners may see
-- about other runners, without seeing who those runners are.
-- Requirements: proposal Section 9.3; handoff rules 5 and 6.
--
-- These views run with the owner's rights (security_invoker = false), so they
-- can count and rank every registration even though RLS hides other runners'
-- rows. That is exactly why each view selects only the columns runners may see.
-- The Supabase Security Advisor flags this pattern; here it is intended.

-- ---------------------------------------------------------------------------
-- category_slots: slots left per category (FR-04), with no runner details.
-- Drafts are visible only to their own organizer, same as the events table.
-- ---------------------------------------------------------------------------
create or replace view public.category_slots
with (security_invoker = false)
as
select
  c.id as category_id,
  c.event_id,
  c.name,
  c.distance_km,
  c.fee,
  c.slot_limit,
  (count(r.id) filter (where r.status = 'registered'))::integer as active_registrations,
  (c.slot_limit - count(r.id) filter (where r.status = 'registered'))::integer as slots_left
from public.event_categories c
join public.events e on e.id = c.event_id
left join public.registrations r on r.category_id = c.id
where e.status <> 'draft' or e.organizer_id = auth.uid()
group by c.id;

-- ---------------------------------------------------------------------------
-- leaderboard: official results per category (FR-13, TC-17).
--   - only for events whose results are published (TC-09)
--   - ranked within each category; equal finish times share a rank
--   - DNF and DNS rows have no rank and sort last (use status_order)
-- Shows only category, rank, bib, runner name, finish time, and result status.
-- Suggested app ordering:
--   .order('category_name').order('status_order').order('rank').order('bib_number')
-- ---------------------------------------------------------------------------
create or replace view public.leaderboard
with (security_invoker = false)
as
select
  e.id as event_id,
  c.id as category_id,
  c.name as category_name,
  c.distance_km,
  case
    when res.result_status = 'finished'
      then rank() over (
        partition by c.id, res.result_status = 'finished'
        order by res.finish_time
      )
  end as rank,
  r.bib_number,
  p.full_name as runner_name,
  res.finish_time,
  res.result_status,
  case res.result_status
    when 'finished' then 0
    when 'did_not_finish' then 1
    else 2
  end as status_order
from public.results res
join public.registrations r on r.id = res.registration_id
join public.event_categories c on c.id = r.category_id
join public.events e on e.id = r.event_id
join public.profiles p on p.id = r.user_id
where e.results_published
  and r.status = 'registered';

-- ---------------------------------------------------------------------------
-- Signed-in users may read the views; nobody may write through them.
-- ---------------------------------------------------------------------------
revoke all on public.category_slots, public.leaderboard from public, anon, authenticated;
grant select on public.category_slots, public.leaderboard to authenticated;
