-- FunRun Tracker: START OVER.
-- WARNING: this deletes every FunRun Tracker table and ALL its data
-- (events, registrations, results, profiles). It cannot be undone.
-- Accounts under Authentication > Users are kept; running 02_triggers.sql
-- again gives them their profile rows back, as runners.
--
-- After running this, run 01 to 05 again in order.

drop view if exists public.prize_board;
drop view if exists public.leaderboard;
drop view if exists public.category_slots;
drop function if exists private.prize_board();
drop function if exists private.leaderboard();
drop function if exists private.category_slots();
drop schema if exists private;

drop trigger if exists on_auth_user_created on auth.users;

drop table if exists
  public.waitlist_entries,
  public.announcements,
  public.event_prizes,
  public.results,
  public.registrations,
  public.event_categories,
  public.events,
  public.profiles
cascade;

drop function if exists public.handle_new_user();
drop function if exists public.prevent_role_change();
drop function if exists public.check_event_update();
drop function if exists public.check_event_delete();
drop function if exists public.check_category_change();
drop function if exists public.results_unpublish_when_empty();
drop function if exists public.check_prize_change();
drop function if exists public.check_prize_winner_cancel();
drop function if exists public.waitlist_leave_on_register();

drop function if exists public.is_organizer();
drop function if exists public.owns_event(uuid);
drop function if exists public.owns_registration_event(uuid);
drop function if exists public.is_my_participant(uuid);

drop function if exists public.register_for_event(uuid, text);
drop function if exists public.register_for_event(uuid, text, boolean);
drop function if exists public.update_registration(uuid, uuid, text);
drop function if exists public.cancel_registration(uuid);
drop function if exists public.set_payment_status(uuid, text);
drop function if exists public.set_payment_status(uuid, text, text);
drop function if exists public.set_payment_status(uuid, text, text, uuid);
drop function if exists public.release_unpaid_registration(uuid);
drop function if exists public.release_overdue_registrations(uuid);
drop function if exists public.organizer_cancel_registration(uuid);
drop function if exists public.scan_ticket(uuid, text);
drop function if exists public.save_result(uuid, integer, text, interval);
drop function if exists public.publish_results(uuid, boolean);
drop function if exists public.list_accounts();
drop function if exists public.delete_my_account();
drop function if exists public.draw_prize(uuid, boolean);
drop function if exists public.set_prize_claimed(uuid, boolean);
drop function if exists public.join_waitlist(uuid);
drop function if exists public.leave_waitlist(uuid);
drop function if exists public.my_waitlist();
drop function if exists public.set_team_name(uuid, text);
