# FunRun Tracker: Design System and Screen Plan

The source of truth for how the app looks. It matches the **"Foundations & components"** section on the **UI** page of the Figma file (`pH9Z8vjTrzHqAA85uoKS0T`), where the colors, text styles, shadows, icons and components below already exist as real Figma variables, styles and components.

## Direction

- **Minimalist and calm**: a soft off-white background (not pure white, which is harsher on the eyes), white cards, hairline borders, very soft shadows.
- **One main color**: a muted sage green for actions and active states. A warm peach accent is used sparingly (date blocks, weather).
- **Easy to navigate**: a bottom tab bar on phones (4 tabs), a left sidebar on PC. One primary button per screen.
- **Gentle motion**: short fades and slides only, never anything flashy (see Motion).

## Colors

| Token | Hex | Use |
| --- | --- | --- |
| `bg/canvas` | `#F6F7F4` | App background |
| `bg/surface` | `#FFFFFF` | Cards, sheets, inputs |
| `bg/subtle` | `#EEF1EC` | Quiet fills: icon buttons, progress tracks |
| `border/default` | `#E3E7E1` | Borders and dividers |
| `text/primary` | `#1E2B26` | Main text (a soft green-black, not pure black) |
| `text/secondary` | `#5C6B65` | Supporting text |
| `text/tertiary` | `#8E9A95` | Placeholders and hints only (too light for important text) |
| `text/on-brand` | `#FFFFFF` | Text on the green button |
| `brand/primary` | `#367D66` | Primary buttons, active tab, links |
| `brand/primary-strong` | `#2B6553` | Text on soft green; pressed state |
| `brand/primary-soft` | `#E4F0EA` | Selected chips, tab indicator, success badge |
| `brand/accent` | `#E9976A` | Warm accent, sparingly |
| `brand/accent-soft` | `#FCEDE3` | Date blocks, weather icon background |
| `status/warning` / `-soft` | `#8F5E14` / `#FBF0DC` | Unpaid, deadline soon |
| `status/danger` / `-soft` | `#A8434B` / `#F9E6E7` | Errors, cancelled, rejected scan |
| `status/info` / `-soft` | `#3F689E` / `#E7EEF8` | Info notes, checked in |

Every text color pairing in the components meets WCAG AA contrast (4.5:1) except `text/tertiary`, which is only for placeholders.

## Typography

Font: **Plus Jakarta Sans** (Google Fonts; in Expo use `@expo-google-fonts/plus-jakarta-sans`).

| Style | Weight | Size / line height | Use |
| --- | --- | --- | --- |
| Display | Bold | 28 / 34, -1.5% | Screen titles |
| Title | Bold | 22 / 28, -1% | Section titles, card numbers |
| Heading | SemiBold | 17 / 24, -0.5% | Card titles, top bar title |
| Body | Regular | 15 / 22 | Normal text |
| Body Strong | SemiBold | 15 / 22 | Buttons, names, times |
| Caption | Medium | 13 / 18 | Meta lines, labels |
| Small | SemiBold | 12 / 16 | Badges, tab labels |
| Overline | SemiBold | 11 / 14, +6%, UPPERCASE | Tiny labels (NOV, REGISTERED) |
| Number XL | ExtraBold | 40 / 44, -2% | Bib number, big stats |

## Spacing, corners, shadows

- **Spacing scale**: 4, 8, 12, 16, 20, 24, 32. Screen side padding 24; card padding 16; gap between blocks 16 to 20.
- **Corner radius**: 10 small controls, 14 buttons and inputs, 16 rows and tiles, 20 cards, 24 sheets and dialogs, full pill for badges and chips.
- **Shadows** (color `#1E2B26`):
  - Card: `0 1 2 / 4%` + `0 8 24 -6 / 6%`
  - Raised (hover, dialogs): `0 2 4 / 5%` + `0 16 32 -8 / 10%`
  - Sheet: `0 -8 32 / 10%`
- **Icons**: line icons, 24px, 1.8 stroke, round caps (Lucide-style; `lucide-react-native` matches well). 34 icons are in Figma under `Icon/…`.

## Components (all exist in Figma)

| Component | Spec |
| --- | --- |
| Button | 52 tall, radius 14, label Body Strong, optional leading icon. Variants: **Primary** (green, white text), **Secondary** (soft green, strong green text), **Outline** (white, border), **Danger** (soft rose, rose text), **Ghost** (no fill, green text). |
| Input | Caption label above a 52px field (white, 1px border, radius 14, leading icon). Focused: 1.5px green border. Error: 1.5px rose border plus a rose helper line. |
| Badge | Pill, Small text. Tones: Neutral, Success, Warning, Danger, Info, Accent (see the status table). |
| Chip | 36 tall pill. Selected = soft green fill with a green border. Used for filters and shirt sizes. |
| Segmented control | Two options on a `bg/subtle` track; a white indicator slides to the selected one. 5K / 10K, Upcoming / Past, Kit claim / Check-in. |
| Top bar | Round back button (40px), centred Heading title, optional action button on the right. |
| Tab bar (runner) | Events (compass) · My runs (ticket) · Results (trophy) · Profile (user). |
| Tab bar (organizer) | Events (calendar) · Scan (scan) · Results (timer) · Profile (user). Active tab: soft green pill behind the icon, strong green icon and label. |
| Event card | Peach date block (NOV / 27), name, venue and time rows, distance badges, price range, slots-left bar. Hover state on web: stronger shadow. |
| Registration row | Soft green date block, event name, "5K · Bib 004", status badge, chevron. |
| Participant row | Initials avatar, name, "Bib 002 · 10K · S", payment or kit badge. |
| Leaderboard row | Rank circle, name, bib, time. Podium style for the top 3 (ties share a rank); DNF/DNS rows last, with a rose "DNF". |
| Stat tile | Overline label, Title number, Caption sub-line (Registered 128 / of 230). |
| Weather card | Sun icon on peach, "27°C · Mostly sunny", "At 5:30 AM start · 20% chance of rain", hydration tip. **Unavailable** state: "Forecast not available yet" (TC-06). |
| Map preview | 140 tall, rounded, venue pin, "Open in Maps" pill bottom-right. |
| QR code | White card with the QR (token only). |
| Settings row | Icon tile, label, chevron (Change password, Log out, Delete account). |

### Status to badge mapping

| Data | Badge |
| --- | --- |
| Registration `registered` + payment `paid` | Success "Paid" |
| Payment `unpaid` | Warning "Unpaid" |
| Payment `not_required` | Neutral "Free" |
| Registration `cancelled` | Danger "Cancelled" |
| Event `cancelled` (in My runs) | Danger "Event cancelled" |
| Kit claimed | Success "Kit claimed" |
| Checked in | Info "Checked in" |
| Category full | Danger "Full" |
| Event `draft` / `published` / `closed` / `completed` | Neutral "Draft" / Success "Open" / Info "Closed" / Neutral "Completed" |

## Layout on phone and PC

- **Phone (under 768px wide)**: bottom tab bar, single column, 24px side padding, sticky bottom bar for the main action (Register, Save).
- **PC (1024px and wider)**: left sidebar (248px) with the logo and the same 4 destinations; content up to 1120px wide; events in a 3-column card grid; event details in two columns (details left, a sticky Register card right); the organizer participant list becomes a table.
- **QR scanning** is phone-only. On PC the organizer uses "Find a runner" (search by bib or name).

## Motion

| What | Animation |
| --- | --- |
| Button press, card hover | 150 to 200 ms, ease-out (slight shadow or opacity change) |
| Tab switch | 250 ms fade; the green tab indicator slides |
| Open a detail screen | 300 ms slide in from the right (back slides out) |
| Bottom sheet (Register, participant) | slides up 300 ms ease-out, background dims to 32% |
| Dialog (Cancel, Publish) | fade plus a small rise, 250 ms |
| Registration success | check circle grows with a soft spring (about 500 ms), details fade up |
| Scanner | scan line glides top to bottom in a 1.2 s loop |
| Segmented control | indicator slides 250 ms |

Respect the phone's "reduce motion" setting: switch slides to simple fades.

## Screens and prototype flow

**Runner (phone)**
1. R01 Splash → after 1.2 s the logo glides up into R02 Log in.
2. R02 Log in → "Create an account" → R03 Sign up; "Log in" → R04 Events.
3. R04 Events (search, filter chips, event cards, tab bar) → tap a card → R05 Event details (map, weather, categories with slots left, sticky "Register").
4. R05 → "Register" → R06 Register sheet (category radio cards, shirt size chips, privacy note, "Confirm registration"). Tapping the full 10K → R07 shows the reason "This category is full. Choose another category." (flowchart: *Show reason*).
5. Confirm → R08/R09 "You're registered!" (bib 004, Unpaid, "Pay ₱500 to the organizer") → "View ticket" → R10 Ticket (QR, bib, category, shirt, status badges, "Saved on this phone, works offline", Edit, Cancel).
6. R11 My runs (Upcoming / Past) → R12 Edit registration → "Cancel registration" → R13 dialog → R14 My runs showing "Cancelled" and a toast.
7. R15 Results → R16/R17 Leaderboard (5K / 10K switch; tied runners share rank 2; DNF last).
8. R18 Profile (contact, emergency contact, change password, log out, delete account).

**Organizer (phone)**
1. O01 Your events (Draft / Open / Closed badges, "New event") → O02 Create event (details, map pin, deadline, categories, "Save draft" / "Publish").
2. O03 Event dashboard (stat tiles, "Scan tickets", participant list with search) → tap Maria (Unpaid) → O04 participant sheet → "Mark as paid" → O05 badge turns "Paid".
3. O06/O07 Scanner (Kit claim / Check-in switch, scan line loop) → tap the camera → O08 "Kit claimed" (big shirt size); "Enter bib or name" → O10 Find a runner → Maria → O09 "Payment not confirmed".
4. O11 Encode results (bib, Finished / DNF / DNS, time) → "Save result" → O12 row slides into the list → "Publish results" → O13 dialog → O14 "Results are live".

**Web (PC browser)**
- W01 Events (sidebar, 3-column grid, hover cards) → W02 Event details with a sticky Register card → W03 Registered → W04 Organizer dashboard (stat tiles, participant table, "Mark paid").

## Status of the Figma file

- Done: colors (19 variables), 9 text styles, 3 shadow styles, 34 icons, the logo, and all components above, on the **UI** page.
- Not done: the full screen mockups and the clickable prototype links (the screens were built directly in the app from these components).
