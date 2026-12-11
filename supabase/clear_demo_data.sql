-- FunRun Tracker: delete the demo accounts (demo.organizer and demo.runner1..6
-- @example.com), the "[DEMO]" events they own, and everything attached to those
-- events (categories, prizes, registrations, results). Safe to rerun.
-- Run it in the Supabase SQL editor.

begin;

-- Normally only drafts can be deleted, and a prize with a winner cannot be
-- removed (02_triggers.sql). Switch those checks off for this cleanup only. If
-- anything below fails, the whole cleanup is undone, including these lines.
alter table public.events disable trigger events_check_delete;
alter table public.event_prizes disable trigger event_prizes_check_change;

-- Registrations first, because an event with registrations cannot be deleted.
delete from public.registrations
where event_id in (
  select e.id
  from public.events e
  join auth.users u on u.id = e.organizer_id
  where u.email like 'demo.%@example.com' and e.name like '[DEMO]%'
);

-- Then the events (their categories and prizes are deleted with them).
delete from public.events
where name like '[DEMO]%'
  and organizer_id in (select id from auth.users where email like 'demo.%@example.com');

alter table public.events enable trigger events_check_delete;
alter table public.event_prizes enable trigger event_prizes_check_change;

-- Last, the accounts (profiles and any other registrations go with them).
delete from auth.users where email like 'demo.%@example.com';

commit;

select
  (select count(*) from auth.users where email like 'demo.%@example.com') as demo_accounts,
  (select count(*) from public.events where name like '[DEMO]%') as demo_events;
