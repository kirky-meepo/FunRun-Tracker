# FunRun Tracker: test results

Run on 2026-11-24 against the live Supabase project, with the app built from the current source. The browser, build, and speed checks ran before the last database changes (text limits, hidden emails, account-deletion rule); the database tests were run again afterwards and cover them. Test cases come from Section 13.1 of the [project proposal](FunRun-Tracker-Project-Proposal.md).

## Summary

| Check | Result |
| --- | --- |
| Database tests (`npm run test:db`) | 22 of 22 passed (71 s) |
| Weather logic tests (`npm run test:unit`) | 16 of 16 passed |
| Web build and Android build | Both built with no warnings |
| Secrets in the built bundles | None found (no test password, no service key) |
| Browser check of the web app | Passed (weather, TC-06, registration, payment, kit claim) |
| Events feed response time | Average 538 ms, slowest 835 ms (target: 3 s average) |

## Test cases (proposal Section 13.1)

| ID | Test | Result | How it was checked |
| --- | --- | --- | --- |
| TC-01 | Register twice for the same event | Pass | Database test |
| TC-02 | Register for a full category | Pass | Database test |
| TC-03 | Cancel a registration | Pass | Database test |
| TC-04 | Edit or cancel after the deadline | Pass | Database test |
| TC-05 | Read another runner's registration | Pass | Database test |
| TC-06 | Open an event more than 16 days away | Pass | Unit test, and in the browser: "Forecast not available yet" with the date to check again |
| TC-07 | Open a saved QR ticket without internet | Pass (2026-11-19) | Browser with failed requests; not re-run today and not tried on a phone |
| TC-08 | Scan a valid ticket twice | Pass | Database test, and in the browser (green "Kit claimed", then red "already claimed") |
| TC-09 | View results before publication | Pass | Database test |
| TC-10 | Register again after cancelling | Pass | Database test |
| TC-11 | Two runners take the last slot at once | Pass | Database test (three runners, one slot, exactly one succeeds) |
| TC-12 | Runner uses an organizer function or changes their role | Pass | Database test |
| TC-13 | Scan another organizer's ticket | Pass | Database test |
| TC-14 | Scan an unpaid ticket | Pass | Database test |
| TC-15 | Lower a slot limit below the active registrations | Pass | Database test |
| TC-16 | Delete a draft, then a published event | Pass | Database test |
| TC-17 | Leaderboard with 5K and 10K results and a tie | Pass | Database test |

## Extra cases

| Test | Result |
| --- | --- |
| Editing a registration keeps the bib and follows the fee (FR-08) | Pass |
| A second "mark paid" is refused and the first receipt reference is kept; payment is due 3 days after registering; only the event's organizer can change a payment | Pass |
| Overdue unpaid registrations are released one at a time or all at once, never before the due date, never paid ones, and only by their own organizer | Pass |
| Only organizers can list accounts; the list shows registrations from the caller's own events only, no phone numbers, and an email only for the caller's own participants; signed-out users are refused | Pass |
| A runner with a paid registration for an upcoming race cannot delete the account; an organizer with a published event cannot; after the race the runner can | Pass |
| Names and texts over the length limits are rejected, and texts exactly at the limits are accepted | Pass |
| Phone numbers must be Philippine mobiles; the emergency contact needs a different number and name; one mobile number per account | Pass |

## Browser check (web app, 2026-11-24)

| Step | Result |
| --- | --- |
| Runner opens an event 5 days away | Weather card shows temperature, chance of rain, conditions, and a hydration tip |
| Runner opens an event 25 days away | "Forecast not available yet. Check again from Thu, Dec 3, 2026." |
| Both pages at 375 px wide | No sideways scrolling |
| Runner registers (5K, shirt size M) | Registration slip with bib 001, Unpaid, ₱300, pay-by date, and QR ticket |
| Organizer opens the same event | Weather card appears after the map |
| Organizer marks the runner paid with reference OR-777 | Page shows Paid and the reference |
| Organizer finds the runner in Scan and claims the kit | Green "Kit claimed" result |
| Organizer claims the same kit again | Red "This kit was already claimed." |

## Events feed speed

The events feed makes two requests: the list of open events, then the slot counts for them. Ten runs in a row, in milliseconds: 583, 503, 835, 513, 503, 478, 475, 479, 486, 522. Average 538 ms, slowest 835 ms.

This was measured from a computer, not from a phone on mobile data, so the phone figure will be higher. The proposal's target is an average of 3 seconds or less.

## Not tested yet

- The camera QR scanner on a phone (Expo Go). The web version has no camera, so kit claiming was tested through the name and bib lookup, which uses the same database function.
- Loading speed and the offline ticket on a real phone.
- User acceptance testing with sample users and the SUS questionnaire (proposal Section 13.2).
