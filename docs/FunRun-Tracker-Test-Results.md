# FunRun Tracker: test results

Run on 2026-11-24 against the live Supabase project, with the app built from the current source. The browser, build, and speed checks ran before the last database changes (text limits, hidden emails, account-deletion rule); the database tests were run again afterwards and cover them. Test cases come from Section 13.1 of the [project proposal](FunRun-Tracker-Project-Proposal.md).

## Summary

| Check | Result |
| --- | --- |
| Database tests (`npm run test:db`) | 30 of 30 passed (93 s) |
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

## Checks after the audit fixes (2026-11-24)

The database suite now has 30 tests. Eight were added after the run above: removing a runner as the organizer, the 3-registration limit, the empty-leaderboard rule, the event status path, the fee lock, result checks, check-in and the kit lock, and the paid-amount cases. Their rules were checked as 27 steps of a transaction that was rolled back afterwards, so no data was left behind. All 27 gave the expected result:

| Rule | Result |
| --- | --- |
| A fourth registration for the same event by the same runner is refused; another runner is not affected | Pass |
| Only the event's organizer can remove a registration; it frees the slot and records who removed it; a second removal, a removal after the kit claim, and a removal after the race are refused | Pass |
| Check-in works once; an unknown scan mode is refused; editing or cancelling after the kit claim is refused | Pass |
| The fee of a category with runners cannot change; an empty category's fee can | Pass |
| Status path: a draft cannot jump to closed, an event without a category cannot be published, a completed event cannot go back | Pass |
| Results: refused while the event is open, with no time, at 24:00:00, for a bib that does not exist, and for another organizer's event; publishing with no results is refused | Pass |

The same rules, including the trigger that hides the results again when the last result is removed, were then run in the JS suite itself: all 30 tests passed.

The live website (https://funruntracker.expo.app) was also checked after the new deploy, without logging in: it serves the new build (the files match byte for byte), the login, sign-up, and forgot-password pages load at a phone width of 375 px with no sideways scrolling and no console errors, the sign-up name field stops at 100 characters, and every table, view, and function answers a signed-out request with "denied".

## Logged-in browser test on the local app (2026-11-24)

The app was run on this computer (localhost) against the real Supabase project, and driven in a browser with the temporary test accounts. Phone width is 390 px, desktop width is 1280 px.

| Area | What was checked | Result |
| --- | --- | --- |
| Runners | Log in; the event is in the feed; the weather card shows a forecast; the deadline says "closes tomorrow at 8:00 AM"; register for the free 5K and the 10K (₱300); the paid slip shows Unpaid, the fee, and the pay-by date; no sideways scrolling | Pass |
| Organizer | The event page shows the weather card; mark a runner paid with a reference, and the page shows the amount paid (₱300) and the reference; Overview shows ₱300 collected | Pass |
| Kit claim | A kit is claimed from the name lookup with a confirmation; tapping the same runner again answers "This kit was already claimed." at once, with no prompt and no request to the server | Pass |
| Remove from event | The button is offered before the kit is claimed and not after; removing a runner asks for confirmation and shows the success message; the participant shows "Removed by organizer" | Pass |
| Runner after being removed | The runner sees "Removed by organizer" and "The organizer removed this registration" and can register again. The test found one wrong sentence ("You cancelled this registration" for a registration the organizer cancelled), which was fixed and checked again | Pass (after fix) |
| Results | The Marikina race, which has no results, is no longer listed for runners | Pass |
| Change password | A wrong current password is refused with a clear message; a weak password, a different confirmation, and reusing the same password are refused; a valid change succeeds; log out asks for confirmation; the new password logs in and the old one is refused | Pass |

Not tested: the camera scanner, forgot password (it needs an emailed code), and a real phone.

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

## New database rules: tests written, not yet run

Rules: a runner who already paid cannot switch to a category with a different fee (the same fee keeps the registration paid), and undoing a payment sets a due date 3 days from now, never after the registration deadline. Tests: the FR-08 edit test, "a paid runner can only switch to a category with the same fee", and "the due date after an undo never passes the registration deadline". They have **not been run** (no test accounts); the Pass entries above for the FR-08 edit test and the paid-amount test describe the earlier versions. The CSV unit tests (`npm run test:unit`) pass; the export, the shirt counts, and the waiver checkbox were not tried in a browser or on a phone.

## Not tested yet

- The camera QR scanner on a phone (Expo Go). The web version has no camera, so kit claiming was tested through the name and bib lookup, which uses the same database function.
- Loading speed and the offline ticket on a real phone.
- User acceptance testing with sample users and the SUS questionnaire (proposal Section 13.2).
