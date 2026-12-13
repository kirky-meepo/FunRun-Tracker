# FunRun Tracker: database

The data lives in a Supabase PostgreSQL database. The SQL is in `supabase/` (`01_schema.sql` to `05_views.sql`, run in order). Every rule below is enforced by the database itself, so it holds no matter which screen or script sends the request.

## Tables

```mermaid
erDiagram
  PROFILES ||--o{ EVENTS : "organizes"
  EVENTS ||--|{ EVENT_CATEGORIES : "has"
  PROFILES ||--o{ REGISTRATIONS : "registers"
  EVENTS ||--o{ REGISTRATIONS : "receives"
  EVENT_CATEGORIES ||--o{ REGISTRATIONS : "chosen in"
  REGISTRATIONS ||--o| RESULTS : "has"
  EVENTS ||--o{ EVENT_PRIZES : "offers"
  REGISTRATIONS ||--o| EVENT_PRIZES : "wins"
  EVENT_CATEGORIES ||--o{ WAITLIST_ENTRIES : "queue for"
  PROFILES ||--o{ WAITLIST_ENTRIES : "waits"
  EVENTS ||--o{ ANNOUNCEMENTS : "posts"

  PROFILES {
    uuid id PK "same id as the login (auth.users)"
    text full_name
    text contact_number "+639XXXXXXXXX, unique"
    text emergency_contact_name
    text emergency_contact_number "+639XXXXXXXXX"
    text role "runner or organizer"
  }
  EVENTS {
    uuid id PK
    uuid organizer_id FK
    text name
    timestamptz start_at
    text venue_name
    float latitude
    float longitude
    text finish_name "optional finish line, up to 120 characters"
    text finish_address "optional, up to 250 characters"
    float finish_latitude "set together with finish_longitude"
    float finish_longitude
    jsonb stations "up to 20 course stations, default empty"
    text payment_instructions "optional, up to 500 characters"
    text race_day_info "optional, up to 1000 characters"
    timestamptz registration_deadline
    text status "draft, published, closed, completed, cancelled"
    bool results_published
  }
  EVENT_CATEGORIES {
    uuid id PK
    uuid event_id FK
    text name "unique per event"
    numeric distance_km
    int slot_limit
    numeric fee
    jsonb route "optional race route"
  }
  REGISTRATIONS {
    uuid id PK
    uuid user_id FK
    uuid event_id FK
    uuid category_id FK
    text shirt_size
    int bib_number "unique per event"
    uuid ticket_token "random, shown in the QR code"
    text status "registered or cancelled"
    text payment_status "not_required, unpaid, paid"
    timestamptz payment_due_at
    timestamptz paid_at
    numeric paid_amount "fee at the moment it was marked paid"
    text payment_reference
    timestamptz kit_claimed_at
    timestamptz checked_in_at
    uuid cancelled_by FK
    text team_name "optional, 1 to 40 characters, set only by set_team_name"
    timestamptz waiver_accepted_at "set by register_for_event, empty for older registrations"
  }
  RESULTS {
    uuid id PK
    uuid registration_id FK "unique"
    interval finish_time
    text result_status "finished, did_not_finish, did_not_start"
  }
  EVENT_PRIZES {
    uuid id PK
    uuid event_id FK
    text name "1 to 80 characters"
    text sponsor "optional, up to 80 characters"
    uuid winner_registration_id FK "set only by draw_prize"
    uuid_array skipped_registration_ids "redrawn winners, skipped in later draws"
    timestamptz claimed_at "set only by set_prize_claimed"
  }
  WAITLIST_ENTRIES {
    uuid id PK
    uuid category_id FK
    uuid user_id FK
    timestamptz created_at "queue order"
  }
  ANNOUNCEMENTS {
    uuid id PK
    uuid event_id FK
    text body "1 to 500 characters"
    timestamptz created_at
  }
```

Email and password stay in Supabase Auth (`auth.users`); `profiles` holds everything else about a person and is created automatically when someone signs up.

`event_prizes` holds the raffle prizes of an event. A prize is drawn when `winner_registration_id` is set. Only the event's organizer can read the table; runners read the `prize_board` view instead (see "Who can read what").

`waitlist_entries` is a queue to notify, nothing more. A runner joins the queue of a full category; no slot is reserved and there is no timer. When a slot opens, the runner sees it in the app, and whoever registers first gets it. A runner has at most one entry per category, and the queue is ordered by `created_at`.

`announcements` holds the short messages an organizer posts to the runners of an event. They are shown in the app only; nothing is sent to phones, so there are no push notifications.

`registrations.team_name` is an optional name that runners with the same team type on their own registration, so the organizer can find and mark a team together. `registrations.waiver_accepted_at` is the time the runner accepted the waiver; it is empty for registrations made before the time was recorded.

## Rules the database enforces

| Rule | How |
| --- | --- |
| New accounts are runners; only the administrator can make an organizer | Trigger `profiles_prevent_role_change`, and the `role` column is not updatable by the app |
| Phone numbers are Philippine mobiles; the emergency contact has a different number and a different name; one number per account | Check constraints on `profiles` and a unique index |
| One active registration per runner per event | Partial unique index on `(user_id, event_id)` where `status = 'registered'` |
| Bib numbers are unique per event and never reused | Unique `(event_id, bib_number)`; the next bib is `max + 1`, including cancelled registrations |
| Two runners cannot take the last slot or the same bib | Registration functions lock the event row first |
| Event status follows a fixed path (draft, published, closed or completed or cancelled) | Trigger `events_check_update` |
| Only a draft event can be deleted | Trigger `events_check_delete` |
| A runner can register for the same event at most 3 times (registering again after cancelling counts), so nobody can flood an event with bib numbers | Check inside `register_for_event` |
| When the last result of a published event is removed, the results are hidden again, so runners never see an empty leaderboard | Trigger `results_unpublish_when_empty` |
| Slot limit cannot go below the active registrations; the fee cannot change once runners registered; a category with registrations cannot be deleted | Trigger `event_categories_check_change` |
| A registration's category must belong to the same event | Composite foreign key `(category_id, event_id)` |
| Paid means a paid time and a paid amount exist; a reference only exists when paid | Check constraints on `registrations` |
| A finish time is required for finishers and empty for DNF and DNS | Check constraint on `results` |
| Prizes can be added only by the event's organizer, never to a cancelled event, at most 50 per event; prize name and sponsor are at most 80 characters | Trigger `event_prizes_check_change` and check constraint `event_prizes_text_length` |
| The winner, the claim time, and the skipped list cannot be written by the app, so the draw cannot be rigged | Column grants on `event_prizes`: the app may only insert and update `name` and `sponsor`; `draw_prize` and `set_prize_claimed` do the rest |
| A prize with a winner cannot be renamed or deleted until it is redrawn; a runner can win only one prize | Same trigger, and unique index `event_prizes_one_per_winner` |
| A runner who won cannot be cancelled or removed until the prize is redrawn | Trigger `registrations_check_prize_winner` |
| Free text has a maximum length (names 100 characters, event name and venue 120, address 250, description 2000, category name 40, finish line name 120 and address 250, payment instructions 500, race-day info 1000), so nobody can store huge text by skipping the forms | Check constraints `profiles_text_length`, `events_text_length`, `events_extra_text_length`, `event_categories_text_length`; the same limits stop typing in the forms |
| The finish line is optional (empty means the finish is the start line). Its coordinates come as a pair and are real map positions, and a finish line always has a name | Check constraints `events_finish_ranges` and `events_finish_complete` |
| An event has at most 20 stations (6000 characters in total); each has a type (`water`, `aid`, `kit`, `toilet`, `parking`), a latitude and a longitude (numbers), and optionally a name | Check constraint `events_stations_valid` |
| A runner cannot register without accepting the waiver, and the time is recorded | `register_for_event` refuses unless `p_waiver_accepted` is true ("Please accept the waiver to register.") and saves `waiver_accepted_at` |
| A team name is 1 to 40 characters. Only the owner of an active registration can set it, and only while the event is published or closed. An empty name clears it | Check constraint on `registrations.team_name`; the app cannot write the column, only `set_team_name` does |
| Nobody writes the waitlist directly | No insert, update, or delete grant on `waitlist_entries`; rows change only through `join_waitlist` and `leave_waitlist`, and trigger `registrations_leave_waitlist` removes a runner's entries when they register for that event |
| A runner can join a waitlist only while the event is open for registration (published and before the deadline), only when the category has no free slot, and not as an organizer or when already registered for the event. At most 100 can wait in one category; joining twice keeps the first place | Checks inside `join_waitlist` and unique `(category_id, user_id)` |
| Announcements are 1 to 500 characters, posted and deleted only by the organizer of the event, and never edited | Check constraint on `announcements.body`; the app may insert only `event_id` and `body`, has no update grant, and the policies require `owns_event` |

## Functions the app calls

All run with the database's rights and check `auth.uid()` themselves. Signed-out users cannot call them.

| Function | Who | What it does |
| --- | --- | --- |
| `register_for_event` | runner | Takes the category, the shirt size, and whether the waiver is accepted; refuses unless it is ("Please accept the waiver to register."). Checks event open, deadline, complete profile, duplicate, the 3-registration limit, slots; assigns the bib; saves the waiver time; sets the payment due date |
| `update_registration` | runner | Changes category or shirt size before the deadline; payment status follows the new category's fee. A runner who already paid cannot switch to a category whose fee differs from the amount paid ("You already paid for this category. Ask the organizer to change your payment before switching categories."); a category with the same fee keeps the registration paid |
| `cancel_registration` | runner | Marks the registration cancelled and frees the slot |
| `set_team_name` | runner | Sets or clears (empty name) the team name on the runner's own active registration; 40 characters at most; only while the event is published or closed |
| `join_waitlist` | runner | Puts the runner in the queue of a full category (see "Rules the database enforces"); returns the entry, and a second join changes nothing |
| `leave_waitlist` | runner | Removes the runner's entry for a category |
| `my_waitlist` | runner | The runner's entries for events that are published and before the deadline: event and category name, place in the queue, how many wait, and how many slots are free right now |
| `set_payment_status` | event organizer | Marks paid (the category fee is saved as the amount received, with an optional receipt reference) or unpaid; a repeat is refused so the first record is kept. The app also sends the category the organizer saw, and "paid" is refused if the runner switched category since. Undoing a payment sets a new due date: 3 days from now, never after the registration deadline |
| `release_unpaid_registration`, `release_overdue_registrations` | event organizer | Cancel unpaid registrations past their due date before the race |
| `organizer_cancel_registration` | event organizer | Removes one registration before the race (a duplicate, a fake sign-up, a no-show); refused once the kit is claimed; the slot is freed and the runner sees that the organizer cancelled it |
| `scan_ticket` | event organizer | Kit claim or race-day check-in; refuses unpaid, cancelled, repeated, or foreign tickets |
| `save_result`, `publish_results` | event organizer | Save or correct a result by bib; show or hide the leaderboard |
| `draw_prize` | event organizer | Picks the winner of one prize at random. The event must be closed or completed and the race started. Only runners who are checked in, not unpaid, not cancelled, not the organizer, not already a winner, and not skipped by an earlier redraw can win. A drawn prize needs `p_redraw = true` to be drawn again; the replaced winner is then skipped for every prize of the event. A claimed prize cannot be redrawn. |
| `set_prize_claimed` | event organizer | Records that the winner took the prize, or undoes it; the prize needs a winner |
| `list_accounts` | organizer | Accounts with registrations in the caller's own events; an email is shown only for the caller's own participants |
| `delete_my_account` | any user | Deletes the account and its data; refused while the user runs a non-draft event or is registered (paid or not) for a race that has not been held yet, so a bib number is never handed out twice |

## Who can read what

- Row-level security is on for every table, and the signed-out role gets nothing.
- A runner reads only their own registrations and profile. An organizer reads the registrations of their own events and the profiles of those runners.
- Runners never read the `results` table. They read the `leaderboard` view, which is empty until the organizer publishes and shows only category, rank, bib, name, finish time, and status.
- Slot counts come from the `category_slots` view, which counts everyone's registrations but exposes no runner details.
- Runners never read the `event_prizes` table. They read the `prize_board` view: the prize list is visible before the draw ("what you can win"; prizes of a draft event only to its organizer). Once a prize is drawn, the view shows the winner's bib and name, the claim time, and how many times it was redrawn. `is_mine` is true for the winner, and `winner_registration_id` is filled only for the event's organizer.
- A runner reads only their own `waitlist_entries` rows. An organizer reads the entries of their own events. Nobody writes the table directly.
- `announcements` are read by the organizer of the event and by runners with an active registration (status `registered`) for it; a runner who cancelled no longer reads them. Only the organizer inserts and deletes them, and nobody updates them.
