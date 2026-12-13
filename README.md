# FunRun Tracker

A registration and race-day app for local fun runs. Runners find events, register, pay the organizer with a registration slip, carry a QR race ticket, and check official results. Organizers publish events, track registrations and payments, scan tickets at kit claiming, and publish results.

One JavaScript codebase runs as a website and as an Android app (Expo Go).

**Live demo:** https://funruntracker.expo.app

## Features

**Runners**
- Sign up, log in, forgot password (6-digit email code), change password, delete account
- Profile with a Philippine mobile number and an emergency contact
- Event list with search (name, venue) and filters (distance, free categories)
- Event details with a venue map (finish line and stations), race routes, a race-start weather forecast, fees, how to pay, race-day info, and slots left
- Add to calendar: a Google Calendar event for the race, with a link back to the event page
- Registration with category and shirt size; the waiver is required and the time it was accepted is recorded; edit or cancel before the deadline
- Optional team name, so friends and family can be found together
- Waitlist for full categories: your place in the queue, and a notice when a slot opens (nothing is reserved; whoever registers first gets the slot)
- Announcements from the organizer on the registration page (in the app only; no push notifications)
- Registration slip for paying the organizer (payment due 3 days after registering)
- QR race ticket, saved on the device so it opens without a connection
- My runs (upcoming and past), with notices (payment due, race soon, results out) and your waitlist places
- Per-category leaderboards that refresh by themselves while open, personal bests per distance, and a printable finish certificate
- Raffle prizes on the event page and in the Prizes tab, with the winners after the draw and a "You won!" message

**Organizers**
- Overview: totals, items that need attention, upcoming races, latest registrations
- Create, edit, publish, close, reopen, finish, or cancel events; delete drafts
- Venue search limited to Cebu, a finish line, up to 20 stations on the course, payment instructions, and race-day info
- Race categories with slot limits, fees, and routes drawn along the roads
- Announcements to the registered runners of an event
- Participant list with search (name, team, bib, slip number), payment recording (OR/GCash reference), marking a whole team paid, release of overdue unpaid slots, and removal of a registration before the race
- Shirt counts per category and size, and a CSV export of the participant list
- Scan: kit claiming and race-day check-in by QR (phone camera) or by name/bib lookup
- Results: enter finish times, DNF, or DNS by bib, correct them, publish or hide the leaderboard
- Raffle prizes: add prizes with sponsors, draw winners at random from the checked-in runners on race day (the draw runs in the database), redraw a no-show, mark prizes as claimed
- Accounts: every signed-up account and its registrations in the organizer's events (emails only for the organizer's own participants)

## Tech stack

| Area | Technology |
| --- | --- |
| App | React Native 0.88, Expo SDK 58, Expo Router, plain JavaScript |
| Backend | Supabase: Auth, PostgreSQL, row-level security, RPC functions, views |
| Maps | Geoapify Static Maps, Routing, and Address Autocomplete (venue search limited to Cebu) |
| Weather | Open-Meteo hourly forecast (no API key) |
| Calendar | Link to Google Calendar's event page (the app makes no API call and needs no key) |
| QR | `react-native-qrcode-svg` (generate), `expo-camera` (scan) |
| Hosting | EAS Hosting (web build) |

There is no separate server: all rules (permissions, slots, bib numbers, payments, scanning, results) are enforced in the database.

## Getting started

Requirements: Node.js 20 or newer, a Supabase project, and optionally a Geoapify API key (free).

```bash
npm install
cp .env.example .env     # then fill in the values
npm run web              # website at http://localhost:8081
npm start                # Expo dev server; scan the QR code with Expo Go
```

`.env` values:

| Variable | Value |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable (anon) key. Never the service_role key. |
| `EXPO_PUBLIC_GEOAPIFY_KEY` | Geoapify key. Without it, maps fall back to the venue text and an Open in Maps link. |
| `TEST_ACCOUNTS_PASSWORD` | Password for the sample and test accounts (not bundled into the app) |

`npm start` and `npm run web` reuse port 8081 without prompting: an older copy of this app on that port is restarted; any other program makes it use the next free port.

## Database setup

Run the files in `supabase/` in the Supabase SQL editor:

| File | Purpose |
| --- | --- |
| `01_schema.sql` to `05_views.sql` | Tables, triggers, grants and RLS policies, functions, views (run in order) |
| `06_seed.sql` | Demo events (after `npm run accounts`; safe to rerun) |
| `make_organizer.sql` | Promote an account to organizer |
| `clear_test_data.sql` | Delete the `[TEST]` events created by the database tests |
| `clear_demo_data.sql` | Delete the demo accounts and the `[DEMO]` events they own |
| `upgrade_2026_12_14.sql` | One-time upgrade for an existing database made from an earlier version of `01` to `05`: it adds the waitlist, team name, waiver record, announcements, and race-day info. Run it once, then delete the file. A fresh setup does not need it, because `01` to `05` already include these changes |
| `00_reset.sql` | Drop all FunRun Tracker tables and data (accounts are kept) |

Supabase Auth settings used by the app:

- **Confirm email:** off.
- **Password requirements:** at least 8 characters with lowercase, uppercase, digits, and symbols (the app's `passwordProblem` in `lib/validation.js` checks the same rule).
- **Reset password email template:** must include the one-time code, for example:

  ```html
  <h2>Reset your FunRun Tracker password</h2>
  <p>Enter this code in the app:</p>
  <p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
  <p>The code works for 1 hour. If you did not ask to reset your password, you can ignore this email.</p>
  ```
- **Custom SMTP:** required for reset emails to reach every user (the built-in sender only emails project team members).
- **Require current password when changing password:** if enabled, Change password still works (it sends the current password), but password recovery may be refused; disable it if that happens.

## Scripts

| Command | Description |
| --- | --- |
| `npm run web` | Start the website on port 8081 |
| `npm start` | Start the Expo dev server for Expo Go |
| `npm run deploy` | Build the website and publish it to EAS Hosting |
| `npm run accounts` | Create the sample and test accounts with complete profiles |
| `npm run test:unit` | Unit tests for the weather logic, CSV export, stations, teams, Cebu place filter, event search, calendar link, notices, and personal bests (no database or accounts needed) |
| `npm run test:db` | Database tests (TC-01 to TC-05, TC-08 to TC-17, and extra cases for payments, releases, accounts, event details, waitlist, team name, waiver, announcements, prizes, and phone rules) against the Supabase project |

## Sample data and tests

`npm run accounts` creates these accounts (password: `TEST_ACCOUNTS_PASSWORD`); `06_seed.sql` then promotes the organizers and adds the demo events.

| Account | Role | Purpose |
| --- | --- | --- |
| `demo.organizer@example.com` | organizer | Owns the demo events |
| `demo.runner1..6@example.com` | runner | Sample runners |
| `test.organizer1..2@example.com`, `test.runner1..3@example.com` | both | Database tests only |

Demo events (dates relative to the seed run): Cebu SRP Sunrise Run (open, 10 days away), Cebu Business Park Night Run (open, 30 days away), Mactan Newtown Fun Run (finished, results published, with a 5K tie and a 10K DNF), Plaza Independencia Day Run (draft). The two open events also get sample raffle prizes.

`npm run test:db` should end with `fail 0`; run `clear_test_data.sql` afterward.

## Project structure

```
app/            screens (Expo Router; one file per route)
  (app)/(tabs)/ tab screens for runners and organizers
  (app)/manage/ organizer event, participant, route, and results screens
components/     shared UI (buttons, cards, slip, QR ticket, scanner, tab bars, maps)
lib/            Supabase calls, auth, validation, formatting, maps, theme tokens
supabase/       database SQL
scripts/        start-app.mjs, create-accounts.mjs
tests/          database tests
docs/           proposal, database, user guide, test results, design system, flowchart
```

Key files:

| Concern | File |
| --- | --- |
| Design tokens (colors, type, spacing) | `lib/theme.js` |
| Icons | `components/icons.js` |
| Error messages | `lib/errors.js` |
| Maps, routes, place search (Cebu only) | `lib/maps.js`, `lib/cebu.js`, `components/VenueMap.js`, `components/PlaceSearch.js` |
| Waitlist, team name, announcements | `lib/waitlist.js`, `lib/teams.js`, `lib/announcements.js`, `components/TeamCard.js`, `components/Announcements.js` |
| Notices, personal bests, certificate, calendar link | `lib/notices.js`, `lib/records.js`, `app/(app)/certificate/[id].js`, `lib/calendar.js` |
| Offline tickets | `lib/tickets.js`, `components/QrTicket.js` |
| Scanning | `app/(app)/(tabs)/scan.js`, `components/TicketScanner.js`, `lib/scan.js` |
| Results | `app/(app)/manage/[id]/results.js`, `app/(app)/results/[id].js`, `lib/results.js` |
| Raffle prizes | `app/(app)/manage/[id]/prizes.js`, `components/PrizeList.js`, `lib/prizes.js` |

## Security

- The app uses only the publishable key; permissions come from RLS policies, column grants, triggers, and security-definer functions.
- Registrations, payments, scans, results, waitlist places, and team names change only through database functions that check ownership and state.
- Runners never read other runners' rows; slot counts and leaderboards come from views that expose no contact details.
- QR tickets contain only a random token. Scans of unpaid, cancelled, already-scanned, or other organizers' tickets are rejected.
- `.env` is never committed.

## Documentation

- [APIs and data flow](docs/FunRun-Tracker-APIs-and-Data-Flow.md): every API used, request examples, and diagrams of each feature's data flow
- [Project proposal](docs/FunRun-Tracker-Project-Proposal.md): requirements, data model, business rules, test cases
- [Database](docs/FunRun-Tracker-Database.md): tables, rules the database enforces, functions, and who can read what
- [User guide](docs/FunRun-Tracker-User-Guide.md): how runners and organizers use the app
- [Test results](docs/FunRun-Tracker-Test-Results.md): results of the database, build, and browser tests
- [Design system](docs/FunRun-Tracker-Design-System.md): colors, typography, components
- [Flowchart](docs/FunRun-Tracker-Flowchart.png)
