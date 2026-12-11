-- FunRun Tracker: delete the "[TEST]" events from npm run test:db, with their
-- categories, registrations, and results. Only events owned by
-- test.organizer1/2@example.com are affected; accounts are kept. Safe to rerun.

begin;

-- Normally only drafts can be deleted (02_triggers.sql). Switch that check off
-- for this cleanup only. If anything below fails, the whole cleanup is undone,
-- including this line, so the check is never left switched off.
alter table public.events disable trigger events_check_delete;
alter table public.event_prizes disable trigger event_prizes_check_change;

-- Registrations first (their results are deleted with them), because an event
-- with registrations cannot be deleted.
delete from public.registrations
where event_id in (
  select e.id
  from public.events e
  join auth.users u on u.id = e.organizer_id
  where u.email in ('test.organizer1@example.com', 'test.organizer2@example.com')
);

-- Then the events (their categories are deleted with them).
delete from public.events
where organizer_id in (
  select id from auth.users
  where email in ('test.organizer1@example.com', 'test.organizer2@example.com')
);

alter table public.events enable trigger events_check_delete;
alter table public.event_prizes enable trigger event_prizes_check_change;

commit;
