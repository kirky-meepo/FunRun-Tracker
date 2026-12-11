# FunRun Tracker: user guide

FunRun Tracker runs as a website (https://funruntracker.expo.app) and as an Android app through Expo Go. Both work the same way. You need an account, and what you see depends on your role: **runner** (everyone starts as a runner) or **organizer** (given by the project administrator).

## For runners

### Create an account and log in

1. Open the app and choose **Create account**.
2. Enter your name, email, and a password. The password needs at least 8 characters with a lowercase letter, an uppercase letter, a number, and a symbol, and it must not be a common word or an obvious pattern like `123123123`.
3. Log in with your email and password. If you forget the password, choose **Forgot password?**, enter your email, then type the 6-digit code that is emailed to you and choose a new password.

### Complete your profile

Open **Profile** and add your Philippine mobile number (the 10 digits after +63, starting with 9) and an emergency contact: a different person with a different number. You must have all of this before you can register. If it is missing, the Register screen asks for it.

### Find an event

The **Events** tab lists open fun runs, soonest first. Open one to see the date, the venue and its map, the race routes, the weather forecast (for races within the next 16 days), each category's fee, and how many slots are left.

### Register

1. On the event page choose **Register**.
2. Pick a race category and your shirt size. Tick the box to confirm that you are fit to run, you take part at your own risk, and you have read the privacy note (if you are under 18, your parent or guardian agrees). The **Confirm registration** button stays off until the box is ticked. Your tick is not saved, so you are asked each time you register.
3. You get a **registration slip** with your bib number, the amount to pay, and a slip number starting with `FR-`. The slip is not a receipt.
4. If the category has a fee, show the slip to the organizer and pay them. The slip shows the date payment is due (3 days after you register). An unpaid slot may be released to another runner after that date.
5. Once the organizer marks you paid, the slip says **Paid** and shows your **QR ticket**.

### Edit or cancel

Open **My runs**, then your registration. Until the registration deadline, and before you claim your kit, you can **Edit registration** (change category or shirt size; your bib stays the same) or cancel it. After cancelling, you can register again while registration is open, up to 3 registrations for the same event.

If you already paid, you can switch only to a category with the same fee; the other categories show **Different fee**. To switch to a category with a different fee, ask the organizer to undo your payment first. Once it is undone the slip shows **Unpaid** with a new due date (3 days later, never after the registration deadline). Switch the category, then pay the new fee to the organizer.

### Race day

- Show your QR ticket to the organizer to claim your race kit. The ticket is saved on your phone, so it opens even without a signal.
- You cannot claim a kit while your payment is unconfirmed.

### Raffle prizes

If the organizer set up prizes, the event page has a **Raffle prizes** card that lists what can be won and who sponsors it. Winners are drawn at random from the runners who are checked in on race day, so have your QR ticket scanned at the check-in. After the draw the card shows each winner as `#bib name`. If you won, your row says **You won!** and your registration page tells you to claim the prize from the organizer; it shows **Claimed** once the organizer has handed it over.

### Results

After the race, the **Results** tab lists races whose results are published. Open one to see the leaderboard for each category. Your row is marked **You**.

### Account

**Profile** lets you edit your details, change your password, log out, or delete your account and data. You cannot delete your account while you are registered for a race that has not been held yet. If you have not paid, cancel the registration first. If you have paid, ask the organizer, because deleting the account would erase the record of your payment; or delete the account after the race.

## For organizers

### Overview

**Overview** is your home screen: how many runners registered, money collected and still unpaid, kits claimed, and a **Needs attention** list (overdue payments, races to close or finish, results to publish). Each item opens the screen that fixes it.

### Create and publish an event

1. In **Events**, choose **New event**.
2. Enter the name, description, start time, and registration deadline.
3. Use **Find the venue** to search a place (it fills the address and coordinates), or paste coordinates copied from Google Maps.
4. Add race categories (name, distance, slot limit, fee). Optionally draw a route for each category from the event page (**Set route**).
5. Save. The event starts as a draft that runners cannot see. Choose **Publish event** when it is ready.

### Manage registrations and payments

On the event page choose **View participants and payments**.

- Search by name, bib number, or slip number (`FR-…`), and filter by payment.
- Open a participant to see their contacts (with **Call** buttons), mark them **paid** (with an optional receipt or GCash reference), or undo a payment. Undo a mistaken payment, or when a paid runner asks to switch to a category with a different fee; the runner then owes the new fee.
- **Export list (CSV)** saves the registered runners as a spreadsheet file: bib, name, category, shirt, payment, amount, receipt reference, kit claimed, checked in, and mobile number. Keep a copy as the list for race day when there is no signal. In the browser the file downloads; on a phone the share sheet opens and sends the list as text (for example by email or chat to yourself). The file has personal data, so delete it after race day.
- **Release slots** cancels unpaid registrations whose payment is past due, so other runners can register.
- **Remove from event** (at the bottom of a participant page) cancels one registration before the race, for example a duplicate or a fake sign-up. It is not possible once the kit is claimed. If the runner had paid, the payment record stays and you settle any refund yourself.

### Shirt counts

Once runners register, the event page shows **Shirts to order**: a table with one row per category and one column per size (XS to XXL), plus totals. It counts active registrations only, so cancelled runners are left out. Check it again after the registration deadline before you order.

### Claim kits and check in

Open **Scan**, choose **Kit claim** or **Race-day check-in**, and scan the runner's QR ticket with the phone camera. Without a camera, use **Find a runner** to search by name or bib and confirm. A ticket is refused if it is unpaid, already used, cancelled, or from another organizer's event.

### After registration

- **Close registration** stops new sign-ups (you can reopen it).
- **Mark race as finished** when the race is over.

### Results

1. Open **Results**, then the race, and enter each runner's bib and finish time (or DNF / DNS). Tap a row to correct it.
2. Choose **Publish results**. Runners see nothing until you do, and you can **Hide results** again.

### Raffle prizes

1. On the event page choose **Prizes and raffle**. Add each prize with a name, an optional sponsor, and how many (1 to 20 at once, up to 50 per event). You can add prizes while the event is a draft; runners see the list once the event is published. Prizes cannot be added to a cancelled event.
2. On race day, check runners in with **Scan**, then **Race-day check-in**. Only checked-in runners can win, and each runner wins one prize. Unpaid or cancelled runners cannot win. The prize screen shows how many runners are checked in.
3. Close registration. When the race has started, choose **Draw winner**. The database picks the winner at random (the app cannot steer it) and the screen shows the bib number and name.
4. When the winner takes the prize, choose **Mark as claimed**. **Undo claimed** reverses it.
5. If the winner is not there, choose **Redraw** (not possible once the prize is claimed). The replaced runner is skipped for every prize in the event.

A prize that has a winner cannot be renamed or removed. A winner cannot be cancelled or removed from the event until the prize is redrawn.

### Accounts

**Accounts** lists everyone who signed up, who is registered in your events, and who is not yet. You see an email address only for runners who registered in your events.
