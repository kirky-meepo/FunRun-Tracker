# FunRun Tracker: A Mobile Application for Fun Run Registration, Race-Day Check-In, and Results

Project Proposal

## 1. Executive Summary

FunRun Tracker is a cross-platform mobile application that digitizes the registration and race-day workflow of local fun runs (for example, 5K and 10K events). Runners can discover upcoming events, check the venue and weather forecast, register, receive a QR-coded ticket, manage their entry, and view official finish-time results. Organizers can publish events, monitor registrations, record kit claiming and check-in by scanning QR tickets, and publish results.

In this project, "tracking" means tracking the status of a registration (registered, paid, kit claimed, checked in) and the published results of a race. It does not mean live GPS tracking of runners, which is out of scope.

The system is built around a complete registration lifecycle (Create, Read, Update, Delete) supported by a relational database (Supabase), with a small set of public API and library integrations (weather forecast, static map, QR code) that add real-world value without the complexity of live GPS tracking. The project is scoped as a working prototype that can be demonstrated end to end: from an organizer publishing an event to a runner viewing results after the race.

## 2. Background of the Study

Fun runs and distance races are popular community events. Participants are asked to provide personal details, choose a distance, and select a shirt size, and organizers must collect, verify, and use that information on race day. In many local events, this process relies on social media announcements, messaging apps, online forms, spreadsheets, or paper lists. These tools are not designed for event registration, so they commonly lead to duplicate entries, outdated information (such as shirt sizes or emergency contacts), slow claiming of race kits, and results that are posted in inconsistent formats.

Mobile applications offer a practical way to centralize this workflow. With modern cross-platform frameworks and managed backend services, a single developer can build a reliable app that covers the entire process. Public APIs further reduce development effort by supplying capabilities such as maps and weather data that would be impractical to build from scratch.

### 2.1 Existing Practice and Gap

Small organizers typically combine a general-purpose online form with a spreadsheet and a social media page. This is free and familiar, but the form cannot enforce slot limits or prevent duplicates, the runner cannot edit or cancel an entry, and there is no scannable proof of registration. Dedicated commercial race-registration platforms solve these problems but are built around online payment and are priced for larger events. FunRun Tracker targets the gap between the two: a free, mobile-first tool that enforces registration rules and supports kit claiming and results for small community events.

[To be completed by the proponent before submission: findings from an interview or short survey with at least one local fun run organizer and several runners, and citations for the claims in this section.]

## 3. Statement of the Problem

The general problem is that the registration and race-day processes of many local fun runs are fragmented and error-prone, which inconveniences both runners and organizers.

Specifically, the study seeks to address the following problems:

- Runners have no single, dependable place to discover upcoming events and see practical details such as the venue and expected weather.

- Manual registration produces duplicate or incomplete entries, and runners cannot easily correct their details or cancel their entry.

- Race-kit claiming and check-in are slow and difficult to verify without a unique, scannable proof of registration.

- Official results are not consistently published or easy to find after the race.

- Personal data such as emergency contacts is handled informally, with no clear control over who can see it.

## 4. Objectives

### 4.1 General Objective

To design, develop, and evaluate FunRun Tracker, a mobile application that manages fun run registration, kit claiming and race-day check-in, and result publication for runners and organizers.

### 4.2 Specific Objectives

- To implement secure sign-up and login with two app roles, runner and organizer, where the organizer role can be granted only by the administrator.

- To implement the full registration lifecycle: create a registration, read events and registrations, update registration and profile details, cancel a registration, and delete draft events and user accounts.

- To enforce data integrity rules on the server: one active registration per runner per event, slot limits per race category, and registration deadlines.

- To integrate a weather forecast and a static venue map on the event details screen.

- To generate a unique QR ticket for each registration and let organizers scan it to record kit claiming and, optionally, race-day check-in, with a manual lookup as fallback.

- To provide organizers with tools to create and manage events and race categories, view participants, record payment status, and encode official finish times that appear on a per-category leaderboard.

- To evaluate the system through functional testing and user acceptance testing using the System Usability Scale (SUS).

## 5. Scope and Limitations

### 5.1 Scope

The system covers the following:

- Account management with role-based access (runner, organizer), password change, and account deletion.

- A feed of published upcoming events with detail screens.

- Registration by race category (for example 5K or 10K) and shirt size, with an automatically assigned bib number, plus editing and cancellation before the deadline.

- A "My Registrations" screen showing registration status, payment status, kit status, and the QR ticket.

- Weather forecast and static map on the event details screen.

- Organizer functions inside the same app: create, edit, publish, close, and cancel events; manage race categories; view and search the participant list; mark payments; scan QR tickets; and encode and publish results.

- A results leaderboard per race category.

### 5.2 Out of Scope (This Version)

- Live GPS tracking or real-time route monitoring during the race.

- Online payment processing. Fees are collected outside the app; the organizer only records whether a registration is paid.

- Push notifications, social features, and chat.

- Age-group and gender rankings, chip timing, and import from timing hardware.

- Separate staff accounts for an event, a web dashboard, and public app store release.

### 5.3 Limitations

- Data features require an internet connection, except that an already-opened QR ticket is cached so it can still be shown at the venue.

- The organizer's scanner needs an internet connection to record a scan. If the QR code cannot be read, the organizer looks up the runner by bib number or name. If there is no connection at all, the organizer falls back to an exported participant list.

- The free weather forecast covers only the next 16 days. For events further away, the app displays a clear "forecast not available yet" message instead of an error.

- Only the organizer account that owns an event can scan its tickets. Several phones may be signed in to that same account on race day.

- Runners are not notified automatically when an event changes or is cancelled; they see the change the next time they open the app.

- The free Supabase project is paused after a week without activity and must be restored from its dashboard before the app can be used again.

- The prototype will be tested with sample data and a limited number of participants, and is primarily tested on available Android devices or emulators.

- Usage is limited by the free tiers of the backend and API providers, which is sufficient for a prototype.

## 6. Significance of the Study

Runners benefit from one convenient place to find events, register correctly, fix mistakes, and retrieve their results. Organizers benefit from cleaner registration data, protection against duplicates and overbooking, and faster kit claiming. The academic community benefits from a documented example of a full-stack mobile application that combines a relational database, authentication, role-based access, and third-party integrations. For the proponent, the project demonstrates practical competence in mobile development, database design, API integration, and software testing.

## 7. Proposed System

### 7.1 User Roles

Runner: browses events, views details, registers, manages own registrations and profile, shows the QR ticket, and views results. Every new account starts as a runner.

Organizer: creates and manages events and race categories, sets slot limits and the registration deadline, views the participant list, records payments, scans QR tickets, and encodes and publishes official finish times. Organizers are also responsible for the data the runner screens depend on, so the event feed and leaderboard always have content to display.

Administrator: the proponent, who grants the organizer role to an account from the Supabase dashboard. The administrator has no screens in the app. Users cannot change their own role.

### 7.2 Feature Prioritization

To control scope, features are ranked using the MoSCoW method:

- Must have: authentication and roles; events feed and details; registration (create, read, update, cancel); organizer event and category management; participant list; results encoding, publication, and leaderboard.

- Should have: payment status; QR ticket; QR kit-claim scanning with manual lookup; weather forecast; account deletion.

- Could have: race-day check-in scan mode; static venue map; event search and filter; participant list export to CSV; password reset by email.

- Will not have (this version): live GPS tracking, online payments, push notifications.

If time runs short, "Could have" items are dropped first, so the core registration lifecycle is always complete and demonstrable.

### 7.3 System Flow

- The organizer creates an event with one or more race categories, each with its own slot limit and fee, and publishes it (Create).

- The runner opens the app, logs in, and browses the feed of published upcoming events (Read).

- The runner opens an event to see its details, slots left per category, venue map, and weather forecast (API integrations).

- The runner registers by choosing a category and shirt size (Create). The server checks for an existing active registration, available slots in that category, and the registration deadline, then saves the registration and assigns a bib number in the same step.

- On success, the app shows a QR ticket that encodes a random ticket token.

- The runner can review the registration at any time (Read), edit the category or shirt size before the deadline (Update), or cancel. Cancelling changes the status to cancelled and frees the slot; the runner may register again while registration is still open.

- If the category has a fee, the organizer marks the registration as paid once payment is received outside the app.

- At kit claiming, the organizer scans the runner's QR ticket and the kit is recorded as claimed. A repeated scan, an unpaid registration, or a ticket from another organizer's event is rejected. If the code cannot be read, the organizer searches by bib number or name.

- After the race, the organizer encodes a finish time (or did-not-finish or did-not-start) for each bib number and publishes the results. Runners then view the leaderboard for each category (Read).

Figure 1. Runner and organizer flow.

A failed check sends the runner back to the registration form; only a valid, paid, unclaimed ticket can be marked as claimed. Organizer steps are shaded, and dashed arrows are optional paths.

### 7.4 API and Library Integrations

Weather forecast (Open-Meteo Forecast API). Input: the event's stored coordinates and start time. The system selects the hourly forecast closest to the race start time rather than a daily average, because many races start very early. Output: temperature, chance of rain, conditions, and a short hydration reminder. Fallback: if the event is more than 16 days away, or the request fails, the app shows "Forecast not available yet" and, when available, the last cached forecast. Open-Meteo is free for non-commercial use and needs no API key, so the app calls it directly and there is no key to protect.

Static map (Geoapify Static Maps API). Input: latitude and longitude stored with the event, which avoids an extra place-name lookup. Output: a map image of the venue with a marker, plus an "Open in Maps" button that opens the same coordinates in the phone's map app. Fallback: the venue name and address are shown as text. The free plan needs no payment card.

QR code. The QR image is generated on the device with a local library, so no external API, key, or connection is needed. It encodes only a random ticket token (a UUID), never the bib number, the database ID, or personal information, so a ticket cannot be guessed or forged from another runner's details. The organizer's scanner sends the token to the server, which verifies that the ticket belongs to one of that organizer's events before updating it.

## 8. System Requirements

### 8.1 Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-01 | Users can sign up, log in, log out, and change their password. | Must |
| FR-02 | The system restricts functions by role. New accounts are runners; only the administrator can grant the organizer role. | Must |
| FR-03 | Users can browse published upcoming events. | Must |
| FR-04 | Users can view event details (date, venue, race categories, fee, slots left per category, deadline). | Must |
| FR-05 | Runners can register for an event by choosing a category and shirt size; the system assigns a bib number. | Must |
| FR-06 | The system blocks duplicate active registrations, full categories, and registrations after the deadline or for events that are not open. | Must |
| FR-07 | Runners can view their own registrations with registration, payment, and kit status, including events that were cancelled. | Must |
| FR-08 | Runners can update their profile (including emergency contact) and their category or shirt size before the deadline. | Must |
| FR-09 | Runners can cancel a registration before the deadline, which frees the slot, and can register again while registration is open. | Must |
| FR-10 | Organizers can create, edit, publish, close, and cancel events and their categories, and can delete a draft event that has no registrations. | Must |
| FR-11 | Organizers can view the participant list of their events and search it by name or bib number. | Must |
| FR-12 | Organizers can encode a finish time, did-not-finish, or did-not-start for each bib number, correct entries, and publish results per event. | Must |
| FR-13 | Users can view a leaderboard per category once results are published. | Must |
| FR-14 | Organizers can mark a registration as paid. | Should |
| FR-15 | The system generates a QR ticket for each registration. | Should |
| FR-16 | Organizers can scan a QR ticket to record kit claiming, with manual lookup by bib number as fallback. | Should |
| FR-17 | The system displays a weather forecast for events within the forecast range. | Should |
| FR-18 | Users can delete their account and personal data. | Should |
| FR-19 | Organizers can switch the scanner to race-day check-in mode. | Could |
| FR-20 | The system displays a static map of the venue. | Could |
| FR-21 | Users can search and filter events. | Could |
| FR-22 | Organizers can export the participant list to CSV. | Could |
| FR-23 | Users can reset a forgotten password by email. | Could |

### 8.2 Non-Functional Requirements

- Usability: a first-time runner should be able to find an event and complete registration without instructions, using clear forms with inline validation messages.

- Performance: the events feed should load within three seconds on average. This is measured by timing ten cold loads of the feed on a mid-range Android phone using mobile data.

- Reliability: every screen that depends on network data has loading, empty, and error states. The QR ticket is cached on the device so it can be displayed with a weak or no signal at the venue.

- Security: authentication is handled by Supabase Auth; all traffic uses HTTPS; database access is controlled with row-level security; the role column cannot be changed by the user; registration, cancellation, and scanning run as server-side database functions; only the Supabase public key is placed in the app and the service key never is; keys are not hard-coded in the source repository.

- Privacy: only necessary data is collected. A runner's contact details and emergency contact are visible only to that runner and to the organizer of an event the runner has registered for. The leaderboard shows only the runner's name, bib number, and finish time. A short consent notice shown during registration states this, consistent with the principles of the Data Privacy Act of 2012 (RA 10173). Users can delete their account and data.

- Maintainability: modular code organized by feature, version control with Git, and a README documenting setup.

- Compatibility: Android is the primary test platform.

## 9. System Design

### 9.1 Architecture

The system uses a client-server architecture:

- Client: a React Native (Expo) mobile application written in JavaScript, containing the runner and organizer screens.

- Backend: Supabase, providing authentication, a PostgreSQL database, row-level security, and database functions. The app connects to it directly with the Supabase JavaScript client, so no separate server is needed.

- External services: Open-Meteo (forecast) and Geoapify (static map). The QR code is generated locally.

Supabase is the selected backend. The alternatives that were considered are recorded in Section 10.1.

### 9.2 Data Model

| Table | Key fields | Notes |
| --- | --- | --- |
| profiles | id, full_name, contact_number, emergency_contact_name, emergency_contact_number, role, created_at | One row per account, linked to the authentication user. Email and password stay in Supabase Auth. The role defaults to runner and cannot be edited by the user. |
| events | id, organizer_id, name, description, start_at, venue_name, venue_address, latitude, longitude, registration_deadline, status (draft, published, closed, completed, cancelled), results_published | Coordinates are stored so the map and weather calls need no place-name lookup. Results are published per event. |
| event_categories | id, event_id, name, distance_km, slot_limit, fee | One row per race category, for example 5K and 10K. Slot limits and fees can differ per category, and rankings are computed per category. |
| registrations | id, user_id, event_id, category_id, shirt_size, bib_number, ticket_token, status (registered, cancelled), payment_status (not_required, unpaid, paid), kit_claimed_at, checked_in_at, scanned_by, created_at, cancelled_at | Unique on (user_id, event_id) only among registrations that are not cancelled, so a runner can register again after cancelling. Unique on (event_id, bib_number) and on ticket_token. The ticket token is a random UUID encoded in the QR code. |
| results | id, registration_id (unique), finish_time, result_status (finished, did_not_finish, did_not_start), encoded_by, updated_at | Created only by the organizer of the event; one result per registration. |

### 9.3 Server-Side Functions and Views

Rules that must not depend on the app screen are implemented in the database and called from the app:

| Name | Type | Purpose |
| --- | --- | --- |
| register_for_event | Function | Locks the category, checks event status, deadline, existing active registration, and remaining slots, then inserts the registration and assigns the next bib number in one transaction. |
| update_registration | Function | Changes category or shirt size before the deadline, checking slots in the new category. |
| cancel_registration | Function | Sets the status to cancelled before the deadline and frees the slot. |
| set_payment_status | Function | Lets the event's organizer mark a registration as paid or unpaid. |
| scan_ticket | Function | Verifies that the token belongs to one of the caller's events, that the registration is active and paid (or payment is not required), and that the kit is not yet claimed, then records the time and the scanner. |
| publish_results | Function | Lets the event's organizer publish or unpublish the results of an event. |
| category_slots | View | Shows slots left per category without exposing who registered. |
| leaderboard | View | For events with published results only, shows category, rank, bib number, runner name, and finish time. |

### 9.4 Business Rules

- A runner may hold only one active registration per event, enforced by a database constraint and not only by the app screen. A cancelled registration does not count, so the runner may register again while registration is open.

- A registration is accepted only if slots remain in the chosen category, and the slot check and save happen in one transaction so two runners cannot take the last slot at the same moment.

- Editing and cancelling are allowed only before the registration deadline.

- Cancelling changes the registration status to cancelled instead of erasing the record. This frees the slot, keeps an audit trail, and lets organizers see withdrawals. The bib number of a cancelled registration is not reused.

- Registrations in a category with no fee have payment status "not required". Otherwise they start as unpaid, and a kit can be claimed only after the organizer marks the registration as paid.

- Only the organizer who owns an event can edit it, mark payments, scan its tickets, or encode its results. A kit can be claimed only once.

- An organizer cannot lower a category's slot limit below its number of active registrations. A draft event with no registrations can be deleted; a published event can only be closed or cancelled. Registrations for a cancelled event are kept and shown to runners as "event cancelled".

- Finish times are ranked within each category. Runners with the same finish time share the same rank. Did-not-finish and did-not-start entries are listed after ranked runners.

- Runners can read and modify only their own profile and registrations. Other runners' data is visible only through the slots and leaderboard views.

- New accounts always receive the runner role. The role can be changed only by the administrator.

- Deleting an account removes the profile together with its registrations and results.

## 10. Technology Stack

| Component | Choice | Justification |
| --- | --- | --- |
| Mobile app | React Native with Expo, written in JavaScript | One codebase, fast testing on a real phone, large community. Screens are styled with React Native's CSS-like style rules. |
| Backend and database | Supabase (PostgreSQL) | Already used in the proponent's course work. The data is relational (events, categories, registrations, results), and Supabase includes authentication, row-level security, and database functions, so no separate server is needed. |
| QR generation | react-native-qrcode-svg | Works offline, no API key required. |
| QR scanning | expo-camera | Reads QR codes with the device camera. |
| Weather | Open-Meteo Forecast API | Free for non-commercial use, no API key, hourly forecast up to 16 days ahead. |
| Map | Geoapify Static Maps API | Returns a ready-made map image from coordinates; free plan with no payment card. |
| Design and tools | Figma, VS Code, Git and GitHub | Wireframing, development, and version control. |

### 10.1 Database Options Considered

The following free services were compared. Free-plan figures were checked in November 2026 and should be confirmed on each provider's pricing page before the final paper.

| Service | Type | Free plan | Fit for this project |
| --- | --- | --- | --- |
| Supabase | PostgreSQL with authentication, row-level security, and functions | 500 MB database, 50,000 monthly active users, 2 active projects; a project is paused after one week without activity | Selected. Relational data, unique constraints, and transactions match the business rules, and the app can connect directly without a separate server. |
| Firebase (Cloud Firestore) | NoSQL document database with authentication | 1 GiB stored, 50,000 reads and 20,000 writes per day; no payment card | Workable, but duplicate checks, slot limits, and rankings must be built with transactions and security rules instead of database constraints. |
| Neon | Serverless PostgreSQL | 1 GB storage and 100 compute-hours per project each month; no payment card | Good relational database, but the app would need more setup for authentication and access rules than with Supabase. |
| Appwrite Cloud | Open-source backend with document-style database and authentication | 2 projects; 500,000 reads and 250,000 writes per month | Comparable to Firebase in convenience; weaker fit for relational rules and joins. |
| MongoDB Atlas | NoSQL document database | 512 MB shared cluster with no time limit | Database only. Requires a separate Node.js server, hosting for that server, and hand-built authentication, which adds work for a single developer. |

Supabase was chosen because the registration rules of this project (one active registration per runner, slot limits, and results linked to registrations) are relational, because it provides the database, authentication, and access control in one free service, and because it is the backend already used in the proponent's course work.

## 11. Development Methodology

The project follows an Agile, iterative approach with short sprints. Each sprint produces a testable increment, in dependency order: the database and authentication first; then organizer event management, because every runner screen depends on event data; then the registration lifecycle; then tickets and scanning; then results; and finally the weather and map integrations. Work is tracked on a simple task board, and the MoSCoW priorities decide what is built first. Wireframes are prepared before coding, features are frozen at the end of week 9, and feedback from sample users is collected after the core flow works.

## 12. Risk Analysis and Mitigation

| Risk | Effect | Mitigation built into the design |
| --- | --- | --- |
| No event or result data to display | Empty feed and leaderboard during the demonstration | Organizer event and result management built early; a seeded set of sample events and results. |
| Duplicate registrations or overbooking | Incorrect participant lists | Database unique constraint on active registrations, slot check and save in one transaction, and deadline validation on the server. |
| A runner gives themselves the organizer role | Unauthorized access to participant data | The role column is not editable by users; organizer rights are granted only by the administrator and checked by row-level security. |
| Forged or guessed QR ticket | Kit claimed by the wrong person | The ticket encodes a random token; the server checks event ownership, payment, and prior claims. |
| Weather API unavailable or event beyond the 16-day forecast range | Broken or blank weather widget | "Forecast not available yet" message, cached last forecast, a time-limited request with an error state, and a demo event dated within the forecast range. |
| API keys extracted from the app | Misuse of provider accounts | The weather service needs no key; the map key and the Supabase public key are kept in environment files outside the repository and restricted where the provider allows it; the Supabase service key is never placed in the app. |
| Exposure of personal data such as emergency contacts | Privacy violation | Row-level security rules, minimum data collection, a leaderboard view limited to name, bib, and time, and a consent notice. |
| Weak or no connectivity at the venue | Runner cannot show the ticket, or organizer cannot record a scan | QR ticket cached locally and generated on the device; manual lookup by bib number; exported participant list as a last resort. |
| Free backend project paused after a week without activity | App fails during testing or the demonstration | Open the project dashboard and run the app before each testing session and before the defense; keep a backup of the schema and seed data. |
| Sign-up confirmation emails not delivered by the default email service | Testers cannot create accounts | Turn off email confirmation for the prototype, or configure a custom email sender. |
| Scope creep | Core features unfinished | MoSCoW prioritization and a feature freeze before testing. |
| Incorrect results entry | Wrong leaderboard | Input validation for time format, entry by bib number, results hidden until the organizer publishes, and the ability to correct entries. |
| Provider free-tier limits | Service interruption | Caching of API responses and usage within prototype needs. |

## 13. Testing and Evaluation Plan

### 13.1 Functional Testing

Test cases are written for every functional requirement. Representative cases include:

| ID | Test | Expected result |
| --- | --- | --- |
| TC-01 | Register twice for the same event | Second attempt is rejected with a clear message. |
| TC-02 | Register for a full category | Registration is rejected. |
| TC-03 | Cancel a registration | Status becomes cancelled and the slot count increases. |
| TC-04 | Edit or cancel after the deadline | Action is blocked. |
| TC-05 | Runner tries to read another runner's registration | Access is denied. |
| TC-06 | Open an event more than 16 days away | A fallback weather message appears instead of an error. |
| TC-07 | Open a previously loaded QR ticket without internet | The ticket is still displayed. |
| TC-08 | Scan a valid ticket twice | First scan records the kit as claimed; second scan is rejected. |
| TC-09 | View results before publication | Results are not visible to runners. |
| TC-10 | Register again after cancelling, while registration is open | A new registration with a new bib number is created. |
| TC-11 | Two runners register for the last slot at the same time | Exactly one registration succeeds. |
| TC-12 | Runner tries to open an organizer function or change their own role | Access is denied. |
| TC-13 | Organizer scans a ticket from another organizer's event | Scan is rejected. |
| TC-14 | Scan a ticket whose registration is unpaid | Scan is rejected with a "payment not confirmed" message. |
| TC-15 | Organizer lowers a slot limit below the number of active registrations | Change is rejected. |
| TC-16 | Organizer deletes a draft event, then tries to delete a published event | Draft is deleted; published event cannot be deleted. |
| TC-17 | View the leaderboard of an event with 5K and 10K results and two tied times | Each category is ranked separately and tied runners share a rank. |

### 13.2 User Acceptance Testing

At least ten sample users (eight acting as runners and two acting as organizers) will complete a set of tasks. Runners: find an event, register, edit details, cancel, register again, show the ticket, and view results. Organizers: create and publish an event, mark a payment, scan a ticket, and encode and publish results. Each participant answers the System Usability Scale (SUS) questionnaire, and open feedback is recorded.

### 13.3 Success Criteria

- All "Must have" test cases pass.

- The full flow, from event creation to the leaderboard, runs without errors in a live demonstration.

- The events feed meets the three-second average load target.

- The average SUS score reaches an acceptable usability level (target: above the commonly cited average of 68).

## 14. Project Timeline

| Weeks | Activities | Output |
| --- | --- | --- |
| 1-2 | Finalize requirements, wireframes, ER diagram, project setup, database tables, security rules, database functions, and seed data | Approved design and working database |
| 3 | Authentication (sign-up, login), roles, profile | Login and profile screens |
| 4 | Organizer event and category management (Create, Update, Delete draft); events feed and details (Read) | Events can be published and browsed |
| 5-6 | Registration (Create) with server-side validation, My Registrations (Read), edit and cancel (Update and Delete), re-registration | Complete registration lifecycle |
| 7 | Payment status, QR ticket, scanner, manual lookup | Kit-claiming feature |
| 8 | Results encoding, publication, per-category leaderboard | Results feature |
| 9 | Weather forecast and static map; "Could have" items if time allows; feature freeze | Event details with API data |
| 10 | Functional testing and bug fixing | Functional test results |
| 11 | User acceptance testing, SUS survey, fixes from feedback | Test report |
| 12 | Documentation, final fixes, presentation preparation | Final deliverables |

## 15. Resources and Budget

Hardware: a development laptop and an Android phone (or emulator) for testing.

Software: Node.js, Expo, VS Code, Git and GitHub, Figma, a Supabase project, and a Geoapify account for the map service.

Budget: no paid licenses are required. The prototype relies on free tiers and the proponent's existing devices and internet connection. Costs would arise only if the project is later deployed for real events with larger usage.

## 16. Expected Outputs

- A working mobile application prototype with runner and organizer functions.

- The source code repository with setup instructions.

- Project documentation: this proposal, ER diagram, use case diagram, wireframes, and a short user guide.

- A test report covering functional tests and user acceptance results.

- A final demonstration of the complete flow, from event creation to published results.

## 17. References

To be reformatted in the school's required citation style in the final paper:

- Brooke, J. (1996). SUS: A quick and dirty usability scale. In P. W. Jordan, B. Thomas, B. A. Weerdmeester, & I. L. McClelland (Eds.), Usability evaluation in industry (pp. 189-194). Taylor & Francis.

- Republic Act No. 10173, Data Privacy Act of 2012 (Philippines).

- Expo. (n.d.). Expo documentation. https://docs.expo.dev

- Meta Platforms. (n.d.). React Native documentation. https://reactnative.dev/docs/getting-started

- Supabase. (n.d.). Supabase documentation: Auth, Database, and Row Level Security. https://supabase.com/docs

- Open-Meteo. (n.d.). Weather Forecast API. https://open-meteo.com/en/docs

- Geoapify. (n.d.). Geoapify API documentation. https://apidocs.geoapify.com

- Sources for Section 2 (interview or survey results and related studies) are to be added by the proponent.
