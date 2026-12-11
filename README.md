# FunRun Tracker

A registration and race-day app for local fun runs. Runners find events, register, pay the organizer with a registration slip, carry a QR race ticket, and check official results. Organizers publish events, track registrations and payments, scan tickets at kit claiming, and publish results.

One JavaScript codebase runs as a website and as an Android app (Expo Go).

**Live demo:** https://funruntracker.expo.app

## Features

**Runners**
- Sign up, log in, forgot password (6-digit email code), change password, delete account
- Profile with a Philippine mobile number and an emergency contact
- Event list and details with a venue map, race routes, a race-start weather forecast, fees, and slots left
- Registration with category and shirt size; edit or cancel before the deadline
- Registration slip for paying the organizer (payment due 3 days after registering)
- QR race ticket, saved on the device so it opens without a connection
- My runs (upcoming and past) and per-category leaderboards
- Raffle prizes on the event page, with the winners after the draw and a "You won!" message

**Organizers**
- Overview: totals, items that need attention, upcoming races, latest registrations
- Create, edit, publish, close, reopen, finish, or cancel events; delete drafts
- Race categories with slot limits, fees, and routes drawn along the roads
- Participant list with search (name, bib, slip number), payment recording (OR/GCash reference), release of overdue unpaid slots, and removal of a registration before the race
- Scan: kit claiming and race-day check-in by QR (phone camera) or by name/bib lookup
- Results: enter finish times, DNF, or DNS by bib, correct them, publish or hide the leaderboard
- Raffle prizes: add prizes with sponsors, draw winners at random from the checked-in runners on race day (the draw runs in the database), redraw a no-show, mark prizes as claimed
- Accounts: every signed-up account and its registrations in the organizer's events (emails only for the organizer's own participants)

## Tech stack

| Area | Technology |
| --- | --- |
| App | React Native 0.88, Expo SDK 58, Expo Router, plain JavaScript |
| Backend | Supabase: Auth, PostgreSQL, row-level security, RPC functions, views |
| Maps | Geoapify Static Maps, Routing, and Address Autocomplete |
| Weather | Open-Meteo hourly forecast (no API key) |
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
| `npm run test:unit` | Weather logic tests (no database or accounts needed) |
| `npm run test:db` | Database tests (TC-01 to TC-05, TC-08 to TC-17, and extra payment, release, account, and phone cases) against the Supabase project |

## Sample data and tests

`npm run accounts` creates these accounts (password: `TEST_ACCOUNTS_PASSWORD`); `06_seed.sql` then promotes the organizers and adds the demo events.

| Account | Role | Purpose |
| --- | --- | --- |
| `demo.organizer@example.com` | organizer | Owns the demo events |
| `demo.runner1..6@example.com` | runner | Sample runners |
| `test.organizer1..2@example.com`, `test.runner1..3@example.com` | both | Database tests only |

Demo events (dates relative to the seed run): Rizal Park Sunrise Run (open, 10 days away), Quezon City Night Run (open, 30 days away), Marikina River Fun Run (finished, results published, with a 5K tie and a 10K DNF), Bonifacio Day Run (draft). The two open events also get sample raffle prizes.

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
| Maps, routes, place search | `lib/maps.js`, `components/VenueMap.js`, `components/PlaceSearch.js` |
| Offline tickets | `lib/tickets.js`, `components/QrTicket.js` |
| Scanning | `app/(app)/(tabs)/scan.js`, `components/TicketScanner.js`, `lib/scan.js` |
| Results | `app/(app)/manage/[id]/results.js`, `app/(app)/results/[id].js`, `lib/results.js` |
| Raffle prizes | `app/(app)/manage/[id]/prizes.js`, `components/PrizeList.js`, `lib/prizes.js` |

## Security

- The app uses only the publishable key; permissions come from RLS policies, column grants, triggers, and security-definer functions.
- Registrations, payments, scans, and results change only through database functions that check ownership and state.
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
