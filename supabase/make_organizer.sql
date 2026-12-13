-- FunRun Tracker: promote an existing account to organizer.
-- Accounts sign up as runners. Set the email on the marked line and run this in
-- the SQL editor (expect 1 row affected); the user then logs in again.
-- Roles can only be changed here, never from the app.

update public.profiles
set role = 'organizer'
where id = (select id from auth.users where email = 'organizer@example.com');  -- <- change this email

-- Optional: give that account the demo events (SRP, Business Park,
-- Mactan Newtown, Plaza Independencia draft), so it can see their runners and payments right
-- away. To use it, remove the two dashes at the start of the next three lines
-- and change the email the same way.
-- update public.events
-- set organizer_id = (select id from auth.users where email = 'organizer@example.com')
-- where organizer_id = (select id from auth.users where email = 'demo.organizer@example.com');

-- To make the account a runner again later:
-- update public.profiles set role = 'runner'
-- where id = (select id from auth.users where email = 'organizer@example.com');
