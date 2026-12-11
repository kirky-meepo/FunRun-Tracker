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
```

Email and password stay in Supabase Auth (`auth.users`); `profiles` holds everything else about a person and is created automatically when someone signs up.

`event_prizes` holds the raffle prizes of an event. A prize is drawn when `winner_registration_id` is set. Only the event's organizer can read the table; runners read the `prize_board` view instead (see "Who can read what").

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
| Free text has a maximum length (names 100 characters, event name and venue 120, address 250, description 2000, category name 40), so nobody can store huge text by skipping the forms | Check constraints `profiles_text_length`, `events_text_length`, `event_categories_text_length`; the same limits stop typing in the forms |

## Functions the app calls

All run with the database's rights and check `auth.uid()` themselves. Signed-out users cannot call them.

| Function | Who | What it does |
| --- | --- | --- |
| `register_for_event` | runner | Checks event open, deadline, complete profile, duplicate, the 3-registration limit, slots; assigns the bib; sets the payment due date |
| `update_registration` | runner | Changes category or shirt size before the deadline; payment status follows the new category's fee. A runner who already paid cannot switch to a category whose fee differs from the amount paid ("You already paid for this category. Ask the organizer to change your payment before switching categories."); a category with the same fee keeps the registration paid |
| `cancel_registration` | runner | Marks the registration cancelled and frees the slot |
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
