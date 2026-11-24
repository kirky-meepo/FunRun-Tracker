-- FunRun Tracker, step 2 of 5: triggers that enforce rules on every change,
-- whether it comes from the app, a function, or the dashboard.
-- Requirements: proposal Section 9.4, handoff "Rules that are easy to get wrong".

-- ---------------------------------------------------------------------------
-- 1. Create a profile row when someone signs up. The role is always 'runner'
--    (the column default); anything the app sends as a role is ignored.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- left() keeps a very long name from failing the profile's length check.
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(trim(new.raw_user_meta_data ->> 'full_name'), ''), 100));
  return new;
end;
$$;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts that already existed before this script ran (for example after
-- 00_reset.sql) get their profile row back, as runners.
insert into public.profiles (id, full_name)
select id, left(coalesce(trim(raw_user_meta_data ->> 'full_name'), ''), 100)
from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Users cannot change their own role. 03_security.sql already leaves the
--    role column out of what the app may update; this trigger is a second lock.
--    auth.uid() is empty in the SQL editor, so the administrator can still
--    promote an organizer there.
-- ---------------------------------------------------------------------------
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'Only the administrator can change account roles.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace trigger profiles_prevent_role_change
  before update on public.profiles
  for each row execute function public.prevent_role_change();

-- ---------------------------------------------------------------------------
-- 3. Event status changes follow a fixed path:
--      draft     -> published (or delete the draft)
--      published -> closed, completed, cancelled
--      closed    -> published (reopen), completed, cancelled
--      completed and cancelled are final.
--    An event needs at least one category before it can be published,
--    and a cancelled event cannot be edited.
-- ---------------------------------------------------------------------------
create or replace function public.check_event_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'cancelled' then
    raise exception 'A cancelled event cannot be edited.';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft' and new.status = 'published')
      or (old.status = 'published' and new.status in ('closed', 'completed', 'cancelled'))
      or (old.status = 'closed' and new.status in ('published', 'completed', 'cancelled'))
    ) then
      raise exception 'An event cannot change from % to %.', old.status, new.status;
    end if;

    if new.status = 'published'
       and not exists (select 1 from public.event_categories where event_id = new.id) then
      raise exception 'Add at least one race category before publishing this event.';
    end if;
  end if;

  return new;
end;
$$;

create or replace trigger events_check_update
  before update on public.events
  for each row execute function public.check_event_update();

-- ---------------------------------------------------------------------------
-- 4. Only a draft event can be deleted. Drafts never have registrations
--    (runners can only register for published events), and the foreign key
--    on registrations blocks the delete anyway if one ever exists.
-- ---------------------------------------------------------------------------
create or replace function public.check_event_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' then
    raise exception 'Only a draft event can be deleted. Close or cancel this event instead.';
  end if;
  return old;
end;
$$;

create or replace trigger events_check_delete
  before delete on public.events
  for each row execute function public.check_event_delete();

-- ---------------------------------------------------------------------------
-- 5. Category rules:
--    - the slot limit cannot go below the number of active registrations
--    - the fee cannot change once runners have registered (their payment
--      status was set from the old fee)
--    - a category with registrations cannot be deleted
--    - categories of completed or cancelled events are frozen
--    security definer so the counts always include every registration.
-- ---------------------------------------------------------------------------
create or replace function public.check_category_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_status text;
  v_active integer;
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.registrations where category_id = old.id) then
      raise exception 'This category already has registrations and cannot be deleted.';
    end if;
    return old;
  end if;

  select status into v_event_status from public.events where id = new.event_id;
  if v_event_status in ('completed', 'cancelled') then
    raise exception 'Categories of a % event cannot be changed.', v_event_status;
  end if;

  if tg_op = 'UPDATE' then
    if new.event_id <> old.event_id then
      raise exception 'A category cannot be moved to another event.';
    end if;

    select count(*) into v_active
    from public.registrations
    where category_id = new.id and status = 'registered';

    if new.slot_limit < v_active then
      raise exception 'The slot limit cannot be lower than the % active registrations in this category.', v_active;
    end if;

    if new.fee <> old.fee and v_active > 0 then
      raise exception 'The fee cannot be changed after runners have registered in this category.';
    end if;
  end if;

  return new;
end;
$$;

create or replace trigger event_categories_check_change
  before insert or update or delete on public.event_categories
  for each row execute function public.check_category_change();

-- ---------------------------------------------------------------------------
-- 6. When the last result of a published event is removed, the results are
--    hidden again, so runners never see an empty leaderboard. Cancelled
--    events are skipped because they cannot be edited.
-- ---------------------------------------------------------------------------
create or replace function public.results_unpublish_when_empty()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.events e
  set results_published = false
  where e.id = (select r.event_id from public.registrations r where r.id = old.registration_id)
    and e.results_published
    and e.status <> 'cancelled'
    and not exists (
      select 1
      from public.results x
      join public.registrations g on g.id = x.registration_id
      where g.event_id = e.id
    );
  return old;
end;
$$;

create or replace trigger results_unpublish_when_empty
  after delete on public.results
  for each row execute function public.results_unpublish_when_empty();

-- ---------------------------------------------------------------------------
-- 7. These functions only run as triggers, so nobody needs to call them
--    directly. Supabase lets every API role call new functions by default;
--    take that away. Triggers still fire: Postgres checks this permission
--    only when the trigger is created, not each time it runs.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.handle_new_user(),
  public.prevent_role_change(),
  public.check_event_update(),
  public.check_event_delete(),
  public.check_category_change(),
  public.results_unpublish_when_empty()
from public, anon, authenticated;
