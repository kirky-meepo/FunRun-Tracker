# FunRun Tracker: APIs and Data Flow

This document explains every API the app uses, why it is used, what the app sends and receives, and how data moves through the system for each feature. Section 9 is a short guide for presenting it.

## 1. Summary

FunRun Tracker is a React Native (Expo) app that runs on Android and on the web. It has no server of its own. It talks to three external services over HTTPS:

1. **Supabase**: the backend. It provides user accounts (**Auth API**) and the database (**Data API**, a REST interface to PostgreSQL). Every rule (who may see what, slot limits, bib numbers, payments, scans, results) is enforced inside the database.
2. **Geoapify**: location services. Three APIs: **Static Maps** (map pictures), **Routing** (race routes along real roads), and **Address Autocomplete** (venue search).
3. **Open-Meteo**: the **Forecast API** (hourly weather at the venue for race day).

It also uses device features (the camera to scan QR codes and on-device storage for offline tickets) and an email service (Gmail SMTP) that Supabase uses to send password-reset codes.

## 2. APIs at a glance

| API | Provider | Type | Used for | Where in the code |
| --- | --- | --- | --- | --- |
| Auth API | Supabase | REST (JSON) | Sign up, log in, sessions, password reset, change password | `lib/auth.js` |
| Data API (PostgREST) | Supabase | REST (JSON) | Reading tables and views; calling database functions (RPC) | `lib/events.js`, `lib/registrations.js`, `lib/participants.js`, `lib/results.js`, `lib/prizes.js`, `lib/waitlist.js`, `lib/announcements.js`, `lib/scan.js`, `lib/accounts.js`, `lib/overview.js` |
| Static Maps API | Geoapify | REST (returns a PNG image) | Venue map with a pin; race route drawn on a map | `lib/maps.js` (`staticMapUrl`, `routeMapUrl`), `components/MapImage.js` |
| Routing API | Geoapify | REST (GeoJSON) | Walking path and distance through the route's stops | `lib/maps.js` (`calculateRoute`) |
| Address Autocomplete API | Geoapify | REST (JSON) | "Find the venue" search in the event form, and the finish line, station, and route-stop searches (Cebu only) | `lib/maps.js` (`searchPlaces`), `components/PlaceSearch.js` |
| Forecast API | Open-Meteo | REST (JSON, no key) | Hourly weather at the venue for the race start time | `lib/weather.js`, `lib/forecastCache.js`, `components/WeatherCard.js` |
| SMTP (Gmail) | Google, through Supabase | Email | Sending the 6-digit password reset code | Supabase Auth settings (no app code) |
| Google Maps URL | Google | Link (no data returned) | "Open in Maps" button opens directions in Google Maps | `lib/maps.js` (`mapsLink`) |
| Google Calendar URL | Google | Link (no data returned) | "Add to calendar" button opens Google Calendar's event page with the race filled in (no API call, no API key) | `lib/calendar.js` (`googleCalendarUrl`) |
| Camera | Device (expo-camera) | Device API | Scanning runners' QR tickets on the organizer's phone | `components/TicketScanner.js` |
| Local storage | Device (AsyncStorage / localStorage) | Device API | Keeping the login session and the offline copy of tickets | `lib/supabase.js`, `lib/tickets.js` |
| QR generation | Library (react-native-qrcode-svg) | On-device, no network | Drawing the QR code on the ticket | `components/QrTicket.js` |

**Weather forecast.** The event pages ask Open-Meteo for the hourly forecast at the venue's stored coordinates and show the hour closest to the race start: temperature, chance of rain, conditions, and a short hydration tip. The API needs no key. It covers the next 16 days, so for a race further away the app makes no request and shows "Forecast not available yet" with the date to check again (TC-06). If a request fails or takes more than 8 seconds, the card shows the last forecast saved on the device with its "last updated" time, or a message with a Try again button.

**Add to calendar.** The button on the event page opens `https://calendar.google.com/calendar/render?action=TEMPLATE` with four parameters: `text` (the event name), `dates` (the start time and 3 hours later, because events have no end time), `details` (the description and a link back to the event page), and `location` (the venue name and address). It is only a link, like Open in Maps: the app makes no API call, needs no API key, and gets no data back. Google Calendar opens with the race filled in, and the runner saves it there with their own Google account.

## 3. Architecture

```mermaid
flowchart LR
    subgraph Device["Runner's or organizer's device"]
        App["FunRun Tracker app<br/>(React Native / Expo, Android or web)"]
        Store[("Local storage<br/>session + offline tickets")]
        Cam["Camera<br/>(QR scanning)"]
    end

    subgraph Supabase["Supabase (backend)"]
        Auth["Auth API<br/>/auth/v1"]
        Rest["Data API (PostgREST)<br/>/rest/v1"]
        DB[("PostgreSQL<br/>tables, RLS policies,<br/>functions, views")]
    end

    subgraph Geoapify["Geoapify"]
        Static["Static Maps API"]
        Routing["Routing API"]
        Auto["Address Autocomplete API"]
    end

    Weather["Open-Meteo<br/>Forecast API"]

    SMTP["Gmail SMTP"]

    App <-->|"HTTPS + JSON<br/>publishable key + user token"| Auth
    App <-->|"HTTPS + JSON<br/>publishable key + user token"| Rest
    Rest <--> DB
    Auth <--> DB
    Auth -->|"reset code email"| SMTP
    App -->|"HTTPS GET + API key"| Static
    App -->|"HTTPS GET + API key"| Routing
    App -->|"HTTPS GET + API key"| Auto
    App -->|"HTTPS GET, no key"| Weather
    App <--> Store
    Cam --> App
```

The app is the only client. Supabase holds all shared data. Geoapify is only asked for map pictures, routes, and place suggestions; its answers that must be kept (venue coordinates, route paths) are saved in Supabase.

## 4. How a Supabase request works

Every call to Supabase goes through the `supabase-js` client (`lib/supabase.js`), which turns it into an HTTPS request with two headers:

| Header | Value | Purpose |
| --- | --- | --- |
| `apikey` | the project's **publishable key** | Identifies the app. It is public by design and gives no access on its own. |
| `Authorization` | `Bearer <access token>` | Identifies the logged-in user. The token (a JWT) comes from the Auth API at login. |

Inside the database, the token becomes `auth.uid()` (the user's id). Then three layers decide what happens:

1. **Grants**: which tables and columns the app may touch at all (for example, users cannot write `profiles.role`).
2. **Row-level security (RLS) policies**: which rows each user can see or change (a runner sees only their own registrations; an organizer sees registrations only for their own events).
3. **Database functions (RPC)**: every important change (registering, payments, scanning, results) runs as a function that checks the rules and makes the change in one transaction.

```mermaid
sequenceDiagram
    participant App
    participant API as Supabase Data API
    participant DB as PostgreSQL
    App->>API: GET /rest/v1/registrations?select=...<br/>apikey + Bearer token
    API->>DB: SELECT ... (as the logged-in user)
    DB->>DB: RLS: keep only rows where user_id = auth.uid()
    DB-->>API: the user's own rows
    API-->>App: JSON array
```

Not-logged-in requests (publishable key only) get "permission denied" for every table, view, and function.

## 5. Data flows by feature

### 5.1 Sign up, log in, and staying logged in

| Step | API call | Data sent | Data returned |
| --- | --- | --- | --- |
| Sign up | `POST /auth/v1/signup` (`supabase.auth.signUp`) | email, password, full name | user + session (access token, refresh token) |
| Log in | `POST /auth/v1/token?grant_type=password` (`signInWithPassword`) | email, password | session |
| Load profile | `GET /rest/v1/profiles?id=eq.<user id>` | none | name, phone, emergency contact, role |

- A database trigger (`handle_new_user`) creates the profile row on sign up, always with the role **runner**. Organizers are promoted with `supabase/make_organizer.sql`.
- The session is saved in local storage (AsyncStorage on Android, localStorage on the web), so the user stays logged in. The client refreshes the access token automatically before it expires.
- The app reads `profiles.role` to decide which tabs to show (runner or organizer); the database enforces the same split, so hiding a tab is not the only protection.

```mermaid
sequenceDiagram
    actor User
    participant App
    participant Auth as Supabase Auth API
    participant DB as PostgreSQL
    User->>App: email + password
    App->>Auth: POST /auth/v1/token?grant_type=password
    Auth-->>App: access token + refresh token
    App->>App: save session in local storage
    App->>DB: GET profiles (Bearer token)
    DB-->>App: profile with role
    App-->>User: runner tabs or organizer tabs
```

### 5.2 Browsing events

| Step | API call | Data returned |
| --- | --- | --- |
| Event list | `GET /rest/v1/events?status=eq.published&start_at=gt.<now>&order=start_at.asc` | published events that have not started |
| Slots per category | `GET /rest/v1/category_slots?event_id=in.(...)` | category name, distance, fee, slot limit, registered count, slots left |
| Map picture | `GET https://maps.geoapify.com/v1/staticmap?center=lonlat:<lon>,<lat>&zoom=15&marker=...&apiKey=...` | PNG image |

`category_slots` is a **view**: it counts registrations for every category without exposing who registered, so runners can see "45 slots left" without seeing other runners' data.

The search box and the distance and free filters on the Events tab work on the list the app already loaded (`lib/eventFilter.js`); they make no extra request.

### 5.3 Registering for an event

The runner picks a category and shirt size and ticks the waiver. The app makes one call:

```
POST /rest/v1/rpc/register_for_event
{ "p_category_id": "<category uuid>", "p_shirt_size": "M", "p_waiver_accepted": true }
```

Inside the database, `register_for_event` runs as one transaction:

1. Refuses unless `p_waiver_accepted` is true ("Please accept the waiver to register.").
2. Locks the event row (so two runners cannot take the last slot at the same time, TC-11).
3. Checks: the event is published, the deadline has not passed, the profile is complete (name, mobile number, emergency contact), the runner is not already registered and has not registered for this event 3 times already, and the category has slots left.
4. Assigns the next **bib number** for the event and a random **ticket token** (UUID).
5. Sets the payment status: `not_required` for free categories; otherwise `unpaid`, with a payment due date (3 days, never after the deadline). Saves the time of the waiver tick in `waiver_accepted_at`.
6. Returns the new registration row. A trigger then removes the runner's waitlist entries for that event.

If any check fails, it raises a readable message (for example "This category is full."), which the app shows as is. The app then opens the registration page with the slip and the QR ticket.

Editing (`update_registration`) and cancelling (`cancel_registration`) work the same way.

```mermaid
sequenceDiagram
    actor Runner
    participant App
    participant API as Supabase Data API
    participant DB as PostgreSQL
    Runner->>App: choose 5K, shirt M, tick waiver, Confirm
    App->>API: POST /rpc/register_for_event
    API->>DB: register_for_event(category, size, waiver)
    DB->>DB: check waiver, lock event, check deadline,<br/>slots, duplicates, profile
    DB->>DB: insert registration: bib 001, ticket token,<br/>unpaid, pay by date, waiver time
    DB-->>App: registration row
    App-->>Runner: "You're registered!" + slip + QR ticket
```

### 5.4 Payment

Runners pay the organizer in person or by GCash and show the registration slip. The organizer records it:

```
POST /rest/v1/rpc/set_payment_status
{ "p_registration_id": "<uuid>", "p_payment_status": "paid", "p_reference": "OR-0123" }
```

The function checks that the caller owns the event, then saves `paid_at`, `paid_by`, and the optional receipt reference. The runner's slip shows "Paid" on the next load. Unpaid registrations past their due date can be released (`release_unpaid_registration`, `release_overdue_registrations`), which frees the slot.

### 5.5 QR ticket and offline access

- The QR code contains **only the ticket token** (a random UUID), never the bib, the database id, or personal data, so it cannot be guessed or forged.
- The QR image is generated **on the device** (react-native-qrcode-svg); no API call is needed.
- Every time My runs or the registration page loads online, the app saves a copy of each active registration in local storage (`lib/tickets.js`).
- Without a connection, the app waits at most 5 seconds for Supabase, then shows the saved copy with a "No connection right now" notice (TC-07). Saved tickets are deleted on log out.

### 5.6 Kit claiming and check-in (scanning)

```mermaid
sequenceDiagram
    actor Organizer
    participant Cam as Phone camera
    participant App
    participant API as Supabase Data API
    participant DB as PostgreSQL
    Organizer->>Cam: point at runner's QR code
    Cam-->>App: ticket token (UUID)
    App->>API: POST /rpc/scan_ticket {token, mode: kit_claim}
    API->>DB: scan_ticket(token, mode)
    DB->>DB: find registration by token, then check:<br/>organizer owns event, not cancelled,<br/>payment confirmed, not already claimed
    DB->>DB: set kit_claimed_at = now(), scanned_by
    DB-->>App: runner name, bib, category, shirt size
    App-->>Organizer: "Kit claimed" (green) or the reason it failed (red)
```

- Rejected cases: a ticket from another organizer's event or an unknown ticket (same message, so nothing leaks, TC-13), an unpaid registration ("Payment not confirmed", TC-14), and a second scan ("This kit was already claimed", TC-08).
- The **check-in** mode uses the same function with `mode: check_in`.
- **Manual lookup** (for the website or an unreadable code): the organizer searches the participant list by name or bib, and the app sends that runner's ticket token to the same function.

### 5.7 Results and leaderboard

| Step | Who | API call |
| --- | --- | --- |
| Enter or correct a result | Organizer | `POST /rpc/save_result` `{ p_event_id, p_bib_number, p_result_status: "finished", p_finish_time: "00:27:45" }` |
| Remove a result | Organizer | `DELETE /rest/v1/results?id=eq.<uuid>` (RLS allows only the event's organizer) |
| Publish or hide | Organizer | `POST /rpc/publish_results` `{ p_event_id, p_publish: true }` |
| Read the leaderboard | Everyone | `GET /rest/v1/leaderboard?event_id=eq.<uuid>&order=...` |

- `save_result` only works after registration is closed or the race is finished, and only for active registrations (by bib number). Status can be finished (with a time), DNF, or DNS.
- `leaderboard` is a **view** that ranks finishers per category (equal times share a rank, TC-17), puts DNF and DNS last, and shows **nothing until the organizer publishes** (TC-09). It exposes only category, rank, bib, name, time, and status.
- While the leaderboard screen is open, the app asks for the view again every 15 seconds, so new results appear by themselves. This is polling: the view cannot be watched with Realtime.
- Personal bests and the finish certificate use the same view. The app reads the runner's own registrations in published races, then `GET /rest/v1/leaderboard?event_id=in.(...)&bib_number=in.(...)&result_status=eq.finished`, and keeps the rows whose event and bib match. The fastest time per distance is worked out in the app (`lib/records.js`).

```mermaid
sequenceDiagram
    actor Org as Organizer
    actor Runner
    participant App
    participant DB as Supabase (PostgreSQL)
    Org->>App: bib 001, Finished, 27:45
    App->>DB: rpc save_result
    DB-->>App: saved
    Org->>App: Publish results
    App->>DB: rpc publish_results(true)
    Runner->>App: open Results
    App->>DB: GET leaderboard?event_id=...
    DB-->>App: ranked rows per category
    App-->>Runner: leaderboard, own row marked "You"
```

### 5.8 Maps, venue search, and race routes (Geoapify)

```mermaid
sequenceDiagram
    actor Org as Organizer
    participant App
    participant GA as Geoapify
    participant DB as Supabase
    Org->>App: types "Fuente Osmena" in Find the venue
    App->>GA: GET /v1/geocode/autocomplete?text=Fuente Osmena&filter=rect:123.2,9.4,124.6,11.4&limit=12
    GA-->>App: up to 12 places (name, address, lat, lon, province)
    App->>App: drop Negros, Bohol, Siquijor, Leyte, Biliran places, keep 6
    Org->>App: picks a place
    App->>DB: save event with venue name, address, latitude, longitude
    Org->>App: adds route stops, Show the route
    App->>GA: GET /v1/routing?waypoints=lat,lon|lat,lon|...&mode=walk
    GA-->>App: GeoJSON path + distance in meters
    App->>DB: save route JSON on the category (event_categories.route)
    App->>GA: GET /v1/staticmap?geometry=polyline:...&marker=...
    GA-->>App: PNG map with the route drawn
```

- **Address Autocomplete** runs 400 ms after the organizer stops typing (3+ letters), limited to Cebu. The request carries a `rect` filter (`west,south,east,north`), a box around Cebu province, and asks for 12 results. The box is not an exact border and also covers parts of the neighbouring provinces, so the app drops every result whose state, county, or address names Negros, Bohol, Siquijor, Leyte, or Biliran and shows up to 6 of the rest. Picking a place fills in the venue name, address, and coordinates. The finish line, station, and route-stop searches use the same call (`lib/cebu.js`, `lib/maps.js`).
- **Routing** returns the walking path along real roads. The app keeps up to 300 points and the distance, and warns if the route is more than 15% off the category distance (for example a "5K" that measures 3.2 km).
- **Static Maps** returns an image. The app builds the image URL (venue pin, or route line with start and finish markers; a lettered F pin for the finish line and small lettered pins for the stations are added when the event has them) and displays it; event cards, the event page, and the form preview all use it. Without a key or if the image fails, a placeholder with the venue name is shown.
- The **Open in Maps** button opens `https://www.google.com/maps/search/?api=1&query=<lat>,<lon>`, which launches Google Maps on a phone or the website on a PC.

### 5.9 Forgot password (email code)

```mermaid
sequenceDiagram
    actor User
    participant App
    participant Auth as Supabase Auth API
    participant Mail as Gmail SMTP
    User->>App: email, Send code
    App->>Auth: POST /auth/v1/recover
    Auth->>Mail: email with 6-digit code
    Mail-->>User: code arrives
    User->>App: code + new password
    App->>Auth: POST /auth/v1/verify (type: recovery)
    Auth-->>App: session
    App->>Auth: PUT /auth/v1/user {password}
    Auth-->>App: updated
    App-->>User: "Password changed", logged in
```

The same response is shown whether or not the email has an account, so the feature cannot be used to discover who is registered.

### 5.10 Organizer overview and accounts

- **Overview** loads the organizer's events (`GET events?organizer_id=eq.<id>`), their slot counts (`category_slots`), and all registrations of those events, then adds everything up in the app: registered vs. slots, money collected and unpaid, kits claimed, and an "attention" list (overdue payments, races to close or finish, unpublished results, almost-full categories).
- **Accounts** calls `POST /rpc/list_accounts`. Emails and last log-in times live in Supabase's private login table, which the app cannot read directly, so this function (organizers only) returns name, role, join date, last log-in, and each account's registrations in the caller's events. The email is included only for the caller and the caller's own participants. It never returns phone numbers or emergency contacts.

### 5.11 Raffle prizes

| Step | Who | API call |
| --- | --- | --- |
| Add prizes (a quantity of 5 is 5 rows in one request) | Organizer | `POST /rest/v1/event_prizes` `[{ event_id, name, sponsor }, ...]` |
| Remove an undrawn prize | Organizer | `DELETE /rest/v1/event_prizes?id=eq.<uuid>` |
| Draw or redraw | Organizer | `POST /rpc/draw_prize` `{ p_prize_id, p_redraw }` |
| Mark as claimed, or undo | Organizer | `POST /rpc/set_prize_claimed` `{ p_prize_id, p_claimed }` |
| Read the prizes and winners | Everyone | `GET /rest/v1/prize_board?event_id=eq.<uuid>&order=created_at,prize_id` |

- The winner is picked inside `draw_prize`, never in the app. The app cannot write the winner, the claim time, or the skipped list: those columns are not granted to it.
- Eligible runners: checked in (**Scan**, then **Race-day check-in**), not unpaid, not cancelled, not the organizer, not already a winner, not skipped by an earlier redraw. A redraw skips the replaced winner for every prize of the event.
- `prize_board` shows the prize list to every signed-in user (drafts only to their organizer) and fills in the winner's bib and name after the draw. `is_mine` marks the caller's own win; the winning registration id is shown to the organizer only.
- The prize request is optional on the runner pages: when it fails, the event and registration pages still show.
- The runners' Prizes tab reads `GET /rest/v1/events?status=in.(published,closed,completed)&start_at=gte.<60 days ago>` and then `prize_board` for those events (paged past 1000 rows). Events without prizes are left out.

```mermaid
sequenceDiagram
    actor Org as Organizer
    participant App
    participant DB as Supabase (PostgreSQL)
    actor Runner
    Org->>App: Draw winner
    App->>DB: rpc draw_prize(prize, false)
    DB->>DB: lock the event, check closed or completed and started
    DB->>DB: pick one eligible checked-in runner at random
    DB-->>App: prize with the winner's registration
    App-->>Org: "#005 Maria" shown big
    Runner->>App: open the event or registration
    App->>DB: GET prize_board?event_id=...
    DB-->>App: winner bib and name, is_mine
    App-->>Runner: "You won!"
```

### 5.12 Waitlist, team name, and announcements

| Step | Who | API call |
| --- | --- | --- |
| Join the waitlist of a full category | Runner | `POST /rpc/join_waitlist` `{ p_category_id }` |
| Leave it | Runner | `POST /rpc/leave_waitlist` `{ p_category_id }` |
| Read own places, queue position, and slots left | Runner | `POST /rpc/my_waitlist` |
| Set or clear the team name | Runner | `POST /rpc/set_team_name` `{ p_registration_id, p_team_name }` |
| Read announcements | Organizer, runner with an active registration | `GET /rest/v1/announcements?event_id=eq.<uuid>&order=created_at.desc&limit=20` |
| Post an announcement | Organizer | `POST /rest/v1/announcements` `{ event_id, body }` |
| Delete an announcement | Organizer | `DELETE /rest/v1/announcements?id=eq.<uuid>` |

- The waitlist is a queue to notify, nothing more. No slot is reserved and there is no timer. `my_waitlist` returns `slots_left`; when it is above 0 the event page and the My runs tab tell the runner that a slot is open, and whoever registers first gets it.
- `join_waitlist` locks the event row like `register_for_event`. It refuses organizers, events that are not open for registration (published and before the deadline), runners already registered for the event, categories that still have a free slot, and categories whose queue already holds 100 runners. Joining twice keeps the first place.
- A trigger removes a runner's entries for an event when they register for it. The `waitlist_entries` table has no write grant, so the app cannot add or remove rows itself.
- The team name is saved by `set_team_name` only, on the runner's own active registration while the event is published or closed. The organizer's participant list already holds `team_name` from the registrations query, so searching by team and the team card need no extra request. **Mark team paid** is one `set_payment_status` call per unpaid member, sent one after the other, each with that runner's own category id, so the same checks apply as for a single payment.
- Announcements are plain table rows: row-level security lets the organizer of the event insert and delete them, and lets the organizer and runners with a `registered` registration for that event read them. Nothing is sent to phones; runners see them on their registration page when they open the app.

## 6. Database quick reference

| Kind | Name | Purpose |
| --- | --- | --- |
| Table | `profiles` | Name, mobile number, emergency contact, role (runner or organizer) |
| Table | `events` | Event details, venue and coordinates, finish line, stations (JSON), payment instructions, race-day info, deadline, status, results published |
| Table | `event_categories` | Distance, slot limit, fee, route (JSON) |
| Table | `registrations` | Runner, category, shirt, bib, ticket token, status, payment, kit claim, check-in, team name, waiver time |
| Table | `results` | Finish time and status per registration |
| Table | `event_prizes` | Raffle prizes, winner, claim time (organizer only) |
| Table | `waitlist_entries` | A runner waiting for a slot in a full category (read only through the API) |
| Table | `announcements` | Messages the organizer posts to the runners of an event |
| View | `category_slots` | Slots left per category (no runner details) |
| View | `leaderboard` | Ranked published results (no contact details) |
| View | `prize_board` | Prize list for everyone; winner bib and name after the draw |
| Function | `register_for_event`, `update_registration`, `cancel_registration` | Runner registration changes (registering needs the waiver) |
| Function | `set_team_name` | Team name on the runner's own registration |
| Function | `join_waitlist`, `leave_waitlist`, `my_waitlist` | Waitlist for full categories |
| Function | `set_payment_status`, `release_unpaid_registration`, `release_overdue_registrations`, `organizer_cancel_registration` | Payments, releasing unpaid slots, removing a registration before the race |
| Function | `scan_ticket` | Kit claim and check-in |
| Function | `save_result`, `publish_results` | Results |
| Function | `draw_prize`, `set_prize_claimed` | Raffle draw and claiming |
| Function | `list_accounts` | Accounts tab |
| Function | `delete_my_account` | Account deletion (blocked while the user manages non-draft events or is registered for a race not yet held) |

## 7. Keys and security

| Key | Where it is kept | Public? |
| --- | --- | --- |
| Supabase URL and publishable key | `.env` (`EXPO_PUBLIC_` prefix, bundled into the app) | Yes, by design. Access is controlled by the database, not by hiding the key. |
| Supabase service_role key | Never used in the app | No |
| Geoapify API key | `.env` (`EXPO_PUBLIC_GEOAPIFY_KEY`, bundled into the app) | Yes, needed by the client; the free plan has a daily limit, so the worst case is maps not loading for a day |
| Gmail app password | Supabase Auth SMTP settings only | No |

`.env` is never committed to Git; `.env.example` is the template.

## 8. Error handling

- Every Supabase call returns `{ data, error }`. `lib/errors.js` turns technical errors into readable messages ("Wrong email or password.", "Cannot reach the server. Check your internet connection."), while messages written by the database functions are shown as they are.
- Each screen that loads data has loading, empty, and error states, and reloads when it comes back into view.
- Geoapify failures never block the app: the map falls back to text and the Open in Maps link, and the route screen shows a message.
- Weather failures never block the event page: the card shows the last saved forecast, or a message with Try again. A race more than 16 days away shows "Forecast not available yet" without calling the API.

## 9. Presenting it

**The one-minute explanation**

1. "Our app has no server of its own. It uses the **Supabase API** for accounts and data, **Geoapify APIs** for maps, and the **Open-Meteo API** for the race-day weather."
2. "When a runner logs in, the **Auth API** returns a token. Every later request sends that token, and the database uses it to decide what that user may see or change."
3. "Important actions are **database functions** called through the API. For example, registering calls `register_for_event`, which checks the deadline and slots and assigns the bib number in one step, so two people can never get the last slot."
4. "The organizer's venue search, race routes, and map pictures come from three **Geoapify APIs**: Address Autocomplete, Routing, and Static Maps. We save the coordinates and the route in Supabase."
5. "At the race, the runner's QR code holds only a random token. The organizer's phone scans it and calls `scan_ticket`, which checks payment and prevents double claims."

**Suggested demo order** (shows every API in use)

1. Organizer: create an event, search the venue (Autocomplete), draw a route (Routing), see the map (Static Maps).
2. Runner: sign up (Auth API), browse events (Data API + `category_slots` view), open an event to see the weather (Open-Meteo; a race more than 16 days away shows the fallback message), register (`register_for_event`), show the slip and QR ticket.
3. Organizer: mark the payment as paid (`set_payment_status`), scan or look up the ticket (`scan_ticket`), try scanning again to show the rejection.
4. Organizer: close registration, enter results (`save_result`), publish (`publish_results`).
5. Runner: open Results (the `leaderboard` view).

**Likely questions**

- *Why no backend server?* Supabase exposes the database through a secure API; the rules live in the database (RLS, functions), so a separate server would only repeat them.
- *Isn't the API key visible in the app?* The publishable key is meant to be public; it only identifies the project. What a user can do depends on their login token and the database rules. The secret service key is never in the app.
- *What if two runners register for the last slot at the same time?* `register_for_event` locks the event row, so the requests run one after another and only one succeeds (TC-11).
- *What if there is no signal at the venue?* The QR ticket is saved on the phone and generated on the device, so it still opens. The organizer's scan needs a connection; manual lookup by bib is the fallback.
- *Can a runner see other runners' phone numbers?* No. RLS hides other runners' rows; the views used for slots and leaderboards contain no contact details.
