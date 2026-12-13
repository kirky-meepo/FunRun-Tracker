// Database tests (npm run test:db): TC-01 to TC-05, TC-08 to TC-17, and extra
// cases for editing, payments, releasing unpaid slots, removing a runner, the
// registration limit, the account list, account deletion, text limits, the
// event status path, the fee lock, results, the phone rules, and raffle prizes.
// They run against the Supabase project with the publishable key as the test
// accounts, so RLS, grants, triggers, and functions are all exercised.
// Requires npm run accounts and supabase/06_seed.sql. Test events are named
// "[TEST]" and cancelled afterward; supabase/clear_test_data.sql deletes them.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.TEST_ACCOUNTS_PASSWORD;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Signed-in test users, filled in by before(): { client, id }
let organizer1;
let organizer2;
let runner1;
let runner2;
let runner3;

// Events created by the tests, so after() can close them.
const createdEvents = [];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function signIn(email) {
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(`Could not sign in as ${email}: ${error.message}. Run "npm run accounts" first.`);
  }
  return { client, id: data.user.id };
}

// Expects a Supabase call to succeed and returns its data.
function expectOk({ data, error }) {
  if (error) {
    assert.fail(`Expected success, but got: ${error.message}`);
  }
  return data;
}

// Expects a Supabase call to fail with an error message matching `pattern`.
function expectError({ error }, pattern) {
  assert.ok(error, `Expected an error matching ${pattern}, but the call succeeded`);
  assert.match(error.message, pattern);
}

// Creates an event owned by `organizer` with the given categories, then
// publishes it (unless publish is false). Returns the event and its categories
// by name, for example categories['5K'].id.
async function createEvent(organizer, { name, categories, publish = true, deadlineIn = 20 * DAY }) {
  const event = expectOk(
    await organizer.client
      .from('events')
      .insert({
        name: `[TEST] ${name} ${new Date().toISOString()}`,
        start_at: new Date(Date.now() + 30 * DAY).toISOString(),
        registration_deadline: new Date(Date.now() + deadlineIn).toISOString(),
        venue_name: 'Test Park',
        latitude: 14.5826,
        longitude: 120.9787,
      })
      .select()
      .single()
  );
  createdEvents.push({ id: event.id, organizer });

  const rows = expectOk(
    await organizer.client
      .from('event_categories')
      .insert(
        categories.map((category) => ({
          event_id: event.id,
          name: category.name,
          distance_km: category.distanceKm ?? 5,
          slot_limit: category.slots ?? 10,
          fee: category.fee ?? 0,
        }))
      )
      .select()
  );

  if (publish) {
    await setEventStatus(organizer, event.id, 'published');
  }

  const byName = Object.fromEntries(rows.map((row) => [row.name, row]));
  return { event, categories: byName };
}

async function setEventStatus(organizer, eventId, status) {
  return expectOk(
    await organizer.client.from('events').update({ status }).eq('id', eventId).select().single()
  );
}

function register(runner, categoryId, shirtSize = 'M') {
  return runner.client.rpc('register_for_event', {
    p_category_id: categoryId,
    p_shirt_size: shirtSize,
    p_waiver_accepted: true,
  });
}

function cancel(runner, registrationId) {
  return runner.client.rpc('cancel_registration', { p_registration_id: registrationId });
}

function updateRegistration(runner, registrationId, categoryId, shirtSize) {
  return runner.client.rpc('update_registration', {
    p_registration_id: registrationId,
    p_category_id: categoryId,
    p_shirt_size: shirtSize,
  });
}

function scan(organizer, ticketToken) {
  return organizer.client.rpc('scan_ticket', { p_ticket_token: ticketToken });
}

function setPayment(organizer, registrationId, status, reference = null) {
  return organizer.client.rpc('set_payment_status', {
    p_registration_id: registrationId,
    p_payment_status: status,
    p_reference: reference,
  });
}

function releaseOne(user, registrationId) {
  return user.client.rpc('release_unpaid_registration', { p_registration_id: registrationId });
}

function releaseOverdue(user, eventId) {
  return user.client.rpc('release_overdue_registrations', { p_event_id: eventId });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function saveResult(organizer, eventId, bibNumber, resultStatus, finishTime = null) {
  return organizer.client.rpc('save_result', {
    p_event_id: eventId,
    p_bib_number: bibNumber,
    p_result_status: resultStatus,
    p_finish_time: finishTime,
  });
}

async function slotsLeft(user, categoryId) {
  const row = expectOk(
    await user.client.from('category_slots').select('slots_left').eq('category_id', categoryId).single()
  );
  return row.slots_left;
}

// ---------------------------------------------------------------------------
// Setup and cleanup
// ---------------------------------------------------------------------------

before(async () => {
  if (!url || !publishableKey || !password) {
    throw new Error(
      'Missing values in .env: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, and TEST_ACCOUNTS_PASSWORD are all required.'
    );
  }

  [organizer1, organizer2, runner1, runner2, runner3] = await Promise.all([
    signIn('test.organizer1@example.com'),
    signIn('test.organizer2@example.com'),
    signIn('test.runner1@example.com'),
    signIn('test.runner2@example.com'),
    signIn('test.runner3@example.com'),
  ]);

  for (const organizer of [organizer1, organizer2]) {
    const profile = expectOk(
      await organizer.client.from('profiles').select('role').eq('id', organizer.id).single()
    );
    if (profile.role !== 'organizer') {
      throw new Error('The test organizers are still runners. Run supabase/06_seed.sql first.');
    }
  }
});

after(async () => {
  // Cancel open test events so they never reach the runners' feed.
  for (const { id, organizer } of createdEvents) {
    await organizer.client
      .from('events')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .in('status', ['published', 'closed']);
  }

  for (const user of [organizer1, organizer2, runner1, runner2, runner3]) {
    await user?.client.auth.signOut({ scope: 'local' });
  }
});

// ---------------------------------------------------------------------------
// Test cases
// ---------------------------------------------------------------------------

test('TC-01: a second registration for the same event is rejected', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-01',
    categories: [{ name: '5K' }, { name: '10K', distanceKm: 10 }],
  });

  const registration = expectOk(await register(runner1, categories['5K'].id));
  assert.equal(registration.status, 'registered');
  assert.equal(registration.bib_number, 1);
  assert.equal(registration.payment_status, 'not_required');

  expectError(await register(runner1, categories['5K'].id), /already registered/);
  // A different category of the same event counts as the same event.
  expectError(await register(runner1, categories['10K'].id), /already registered/);
});

test('TC-02: registering for a full category is rejected', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-02',
    categories: [{ name: '5K', slots: 1 }],
  });

  expectOk(await register(runner1, categories['5K'].id));
  expectError(await register(runner2, categories['5K'].id), /category is full/);
});

test('TC-03: cancelling sets the status to cancelled and frees the slot', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-03',
    categories: [{ name: '5K', slots: 10 }],
  });
  const categoryId = categories['5K'].id;

  const registration = expectOk(await register(runner1, categoryId));
  assert.equal(await slotsLeft(runner1, categoryId), 9);

  const cancelled = expectOk(await cancel(runner1, registration.id));
  assert.equal(cancelled.status, 'cancelled');
  assert.ok(cancelled.cancelled_at, 'cancelled_at should be set');
  assert.equal(await slotsLeft(runner1, categoryId), 10);

  // The row is kept, not deleted.
  const rows = expectOk(await runner1.client.from('registrations').select('status').eq('id', registration.id));
  assert.deepEqual(rows, [{ status: 'cancelled' }]);
});

test('TC-04: editing, cancelling, and registering after the deadline are blocked', async () => {
  const { event, categories } = await createEvent(organizer1, {
    name: 'TC-04',
    categories: [{ name: '5K' }, { name: '10K', distanceKm: 10 }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));

  // The organizer moves the deadline into the past.
  expectOk(
    await organizer1.client
      .from('events')
      .update({ registration_deadline: new Date(Date.now() - HOUR).toISOString() })
      .eq('id', event.id)
      .select()
      .single()
  );

  expectError(
    await updateRegistration(runner1, registration.id, categories['10K'].id, 'L'),
    /deadline has passed/
  );
  expectError(await cancel(runner1, registration.id), /deadline has passed/);
  expectError(await register(runner2, categories['5K'].id), /deadline has passed/);
});

test("TC-05: a runner cannot read or change another runner's registration", async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-05',
    categories: [{ name: '5K' }, { name: '10K', distanceKm: 10 }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));

  // Row-level security hides the row and the profile completely.
  const registrations = expectOk(
    await runner2.client.from('registrations').select('*').eq('id', registration.id)
  );
  assert.equal(registrations.length, 0);

  const profiles = expectOk(await runner2.client.from('profiles').select('*').eq('id', runner1.id));
  assert.equal(profiles.length, 0);

  expectError(await cancel(runner2, registration.id), /Registration not found/);
  expectError(
    await updateRegistration(runner2, registration.id, categories['10K'].id, 'S'),
    /Registration not found/
  );

  // The owner still sees it, unchanged.
  const own = expectOk(
    await runner1.client.from('registrations').select('status, category_id').eq('id', registration.id).single()
  );
  assert.deepEqual(own, { status: 'registered', category_id: categories['5K'].id });
});

test('TC-08: a ticket can be scanned once; the second scan is rejected', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-08',
    categories: [{ name: '5K' }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id, 'L'));

  const scanned = expectOk(await scan(organizer1, registration.ticket_token));
  assert.equal(scanned.bib_number, registration.bib_number);
  assert.equal(scanned.runner_name, 'Test Runner One');
  assert.equal(scanned.category_name, '5K');
  assert.equal(scanned.shirt_size, 'L');
  assert.ok(scanned.kit_claimed_at, 'kit_claimed_at should be set');

  expectError(await scan(organizer1, registration.ticket_token), /already claimed/);
});

test('TC-09: runners cannot see results before they are published', async () => {
  const { event, categories } = await createEvent(organizer1, {
    name: 'TC-09',
    categories: [{ name: '5K' }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));

  await setEventStatus(organizer1, event.id, 'closed');
  expectOk(await saveResult(organizer1, event.id, registration.bib_number, 'finished', '00:30:00'));

  // The organizer sees the saved result; the runner sees nothing yet.
  const organizerView = expectOk(
    await organizer1.client.from('results').select('*').eq('registration_id', registration.id)
  );
  assert.equal(organizerView.length, 1);

  const leaderboardBefore = expectOk(
    await runner1.client.from('leaderboard').select('*').eq('event_id', event.id)
  );
  assert.equal(leaderboardBefore.length, 0);

  const resultsTable = expectOk(
    await runner1.client.from('results').select('*').eq('registration_id', registration.id)
  );
  assert.equal(resultsTable.length, 0, 'runners never read the results table directly');

  expectOk(await organizer1.client.rpc('publish_results', { p_event_id: event.id }));

  const leaderboardAfter = expectOk(
    await runner1.client.from('leaderboard').select('*').eq('event_id', event.id)
  );
  assert.equal(leaderboardAfter.length, 1);
});

test('TC-10: registering again after cancelling gives a new registration and bib', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-10',
    categories: [{ name: '5K' }],
  });

  const first = expectOk(await register(runner1, categories['5K'].id));
  expectOk(await cancel(runner1, first.id));
  const second = expectOk(await register(runner1, categories['5K'].id));

  assert.notEqual(second.id, first.id);
  assert.equal(second.status, 'registered');
  assert.ok(
    second.bib_number > first.bib_number,
    `the new bib (${second.bib_number}) should be higher than the cancelled one (${first.bib_number})`
  );
});

test('TC-11: when three runners race for the last slot, exactly one gets it', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-11',
    categories: [{ name: '5K', slots: 1 }],
  });
  const categoryId = categories['5K'].id;

  // All three requests are sent at the same moment.
  const attempts = await Promise.all([
    register(runner1, categoryId),
    register(runner2, categoryId),
    register(runner3, categoryId),
  ]);

  const succeeded = attempts.filter((attempt) => !attempt.error);
  const failed = attempts.filter((attempt) => attempt.error);
  assert.equal(succeeded.length, 1, 'exactly one registration should succeed');
  for (const attempt of failed) {
    assert.match(attempt.error.message, /category is full/);
  }
  assert.equal(await slotsLeft(organizer1, categoryId), 0);
});

test('TC-12: a runner cannot use organizer functions or change their own role', async () => {
  const { event, categories } = await createEvent(organizer1, {
    name: 'TC-12',
    categories: [{ name: '5K', fee: 300 }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));

  // Create an event.
  expectError(
    await runner1.client
      .from('events')
      .insert({
        name: '[TEST] Runner event',
        start_at: new Date(Date.now() + 30 * DAY).toISOString(),
        registration_deadline: new Date(Date.now() + 20 * DAY).toISOString(),
        venue_name: 'Test Park',
        latitude: 14.5,
        longitude: 121,
      })
      .select()
      .single(),
    /row-level security/
  );

  // Edit someone else's event: no rows match, nothing changes.
  const edited = expectOk(
    await runner1.client.from('events').update({ name: 'Changed by a runner' }).eq('id', event.id).select()
  );
  assert.equal(edited.length, 0);

  // Organizer-only database functions.
  expectError(await setPayment(runner1, registration.id, 'paid'), /Registration not found/);
  expectError(await scan(runner1, registration.ticket_token), /not for one of your events/);
  expectError(await saveResult(runner1, event.id, registration.bib_number, 'finished', '00:20:00'), /Event not found/);
  expectError(await runner1.client.rpc('publish_results', { p_event_id: event.id }), /Event not found/);

  // Change their own role.
  expectError(
    await runner1.client.from('profiles').update({ role: 'organizer' }).eq('id', runner1.id).select(),
    /permission denied/
  );
  const profile = expectOk(await runner1.client.from('profiles').select('role').eq('id', runner1.id).single());
  assert.equal(profile.role, 'runner');

  // The payment status did not change.
  const unchanged = expectOk(
    await runner1.client.from('registrations').select('payment_status').eq('id', registration.id).single()
  );
  assert.equal(unchanged.payment_status, 'unpaid');
});

test("TC-13: an organizer cannot scan a ticket from another organizer's event", async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-13',
    categories: [{ name: '5K' }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));

  expectError(await scan(organizer2, registration.ticket_token), /not for one of your events/);
  // A ticket that does not exist gets the same message.
  expectError(await scan(organizer2, crypto.randomUUID()), /not for one of your events/);

  // The kit is still unclaimed, so the right organizer can scan it.
  expectOk(await scan(organizer1, registration.ticket_token));
});

test('TC-14: an unpaid ticket is rejected until the organizer marks it paid', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-14',
    categories: [{ name: '10K', distanceKm: 10, fee: 600 }],
  });
  const registration = expectOk(await register(runner1, categories['10K'].id));
  assert.equal(registration.payment_status, 'unpaid');

  expectError(await scan(organizer1, registration.ticket_token), /Payment not confirmed/);

  const paid = expectOk(await setPayment(organizer1, registration.id, 'paid'));
  assert.equal(paid.payment_status, 'paid');

  expectOk(await scan(organizer1, registration.ticket_token));
});

test('TC-15: the slot limit cannot go below the active registrations', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'TC-15',
    categories: [{ name: '5K', slots: 3 }],
  });
  const categoryId = categories['5K'].id;
  expectOk(await register(runner1, categoryId));
  expectOk(await register(runner2, categoryId));

  expectError(
    await organizer1.client.from('event_categories').update({ slot_limit: 1 }).eq('id', categoryId).select(),
    /cannot be lower than the 2 active registrations/
  );

  // Lowering it to exactly the number of active registrations is allowed.
  const updated = expectOk(
    await organizer1.client.from('event_categories').update({ slot_limit: 2 }).eq('id', categoryId).select().single()
  );
  assert.equal(updated.slot_limit, 2);
});

test('TC-16: a draft event can be deleted; a published event cannot', async () => {
  const draft = await createEvent(organizer1, {
    name: 'TC-16 draft',
    categories: [{ name: '5K' }],
    publish: false,
  });
  expectOk(await organizer1.client.from('events').delete().eq('id', draft.event.id));
  const remaining = expectOk(await organizer1.client.from('events').select('id').eq('id', draft.event.id));
  assert.equal(remaining.length, 0, 'the draft should be gone');

  const published = await createEvent(organizer1, {
    name: 'TC-16 published',
    categories: [{ name: '5K' }],
  });
  expectError(
    await organizer1.client.from('events').delete().eq('id', published.event.id),
    /Only a draft event can be deleted/
  );
  const stillThere = expectOk(
    await organizer1.client.from('events').select('id').eq('id', published.event.id)
  );
  assert.equal(stillThere.length, 1);
});

test('TC-17: the leaderboard ranks each category separately and ties share a rank', async () => {
  const { event, categories } = await createEvent(organizer1, {
    name: 'TC-17',
    categories: [{ name: '5K' }, { name: '10K', distanceKm: 10 }],
  });
  const fiveK1 = expectOk(await register(runner1, categories['5K'].id));
  const fiveK2 = expectOk(await register(runner2, categories['5K'].id));
  const tenK = expectOk(await register(runner3, categories['10K'].id));

  await setEventStatus(organizer1, event.id, 'closed');
  expectOk(await saveResult(organizer1, event.id, fiveK1.bib_number, 'finished', '00:25:00'));
  expectOk(await saveResult(organizer1, event.id, fiveK2.bib_number, 'finished', '00:25:00'));
  expectOk(await saveResult(organizer1, event.id, tenK.bib_number, 'finished', '00:48:30'));
  expectOk(await organizer1.client.rpc('publish_results', { p_event_id: event.id }));

  const rows = expectOk(await runner3.client.from('leaderboard').select('*').eq('event_id', event.id));
  assert.equal(rows.length, 3);

  const byBib = Object.fromEntries(rows.map((row) => [row.bib_number, row]));
  // Tied 5K runners share rank 1.
  assert.equal(byBib[fiveK1.bib_number].rank, 1);
  assert.equal(byBib[fiveK2.bib_number].rank, 1);
  // The 10K is ranked on its own: rank 1, not 3.
  assert.equal(byBib[tenK.bib_number].rank, 1);
  assert.equal(byBib[tenK.bib_number].category_name, '10K');
  assert.equal(byBib[tenK.bib_number].runner_name, 'Test Runner Three');

  // The view shows no contact details or account ids.
  for (const column of ['user_id', 'contact_number', 'emergency_contact_number', 'ticket_token']) {
    assert.ok(!(column in rows[0]), `the leaderboard should not include ${column}`);
  }
});

test('Extra (FR-08): editing before the deadline keeps the bib and follows the fee', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'FR-08',
    categories: [
      { name: '3K', distanceKm: 3, fee: 0 },
      { name: '10K', distanceKm: 10, fee: 600 },
    ],
  });
  const registration = expectOk(await register(runner1, categories['3K'].id, 'M'));
  assert.equal(registration.payment_status, 'not_required');

  // Free to paid category: payment becomes unpaid, bib stays the same.
  const toPaid = expectOk(await updateRegistration(runner1, registration.id, categories['10K'].id, 'L'));
  assert.equal(toPaid.bib_number, registration.bib_number);
  assert.equal(toPaid.shirt_size, 'L');
  assert.equal(toPaid.payment_status, 'unpaid');

  // Once paid, the fee differs from the free category, so the switch is refused.
  expectOk(await setPayment(organizer1, registration.id, 'paid', 'OR-0600'));
  expectError(
    await updateRegistration(runner1, registration.id, categories['3K'].id, 'L'),
    /already paid/
  );
  const kept = expectOk(
    await organizer1.client
      .from('registrations')
      .select('category_id, payment_status, paid_amount, payment_reference')
      .eq('id', registration.id)
      .single()
  );
  assert.equal(kept.category_id, categories['10K'].id);
  assert.equal(kept.payment_status, 'paid');
  assert.equal(Number(kept.paid_amount), 600);
  assert.equal(kept.payment_reference, 'OR-0600');

  // After the organizer undoes the payment, the switch to the free category works.
  expectOk(await setPayment(organizer1, registration.id, 'unpaid'));
  const toFree = expectOk(await updateRegistration(runner1, registration.id, categories['3K'].id, 'L'));
  assert.equal(toFree.payment_status, 'not_required');
});

test('Extra (payments): a second "paid" is rejected and the first receipt is kept', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'Payments',
    categories: [{ name: '5K', fee: 300 }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));
  assert.equal(registration.payment_status, 'unpaid');

  // Payment is due 3 days after registering (the deadline is 20 days away).
  const dueAfter = new Date(registration.payment_due_at) - new Date(registration.created_at);
  assert.ok(Math.abs(dueAfter - 3 * DAY) < 60 * 1000, 'payment should be due about 3 days later');

  const paid = expectOk(await setPayment(organizer1, registration.id, 'paid', '  OR-1001 '));
  assert.equal(paid.payment_reference, 'OR-1001');
  assert.equal(paid.paid_by, organizer1.id);
  assert.equal(Number(paid.paid_amount), 300);

  expectError(await setPayment(organizer1, registration.id, 'paid'), /already marked as paid/);
  const kept = expectOk(
    await organizer1.client.from('registrations').select('paid_at, payment_reference').eq('id', registration.id).single()
  );
  assert.equal(kept.payment_reference, 'OR-1001');
  assert.equal(new Date(kept.paid_at).getTime(), new Date(paid.paid_at).getTime());

  // Only the event's organizer can change a payment.
  expectError(await setPayment(organizer2, registration.id, 'unpaid'), /Registration not found/);
  expectError(await setPayment(runner1, registration.id, 'unpaid'), /Registration not found/);

  const undone = expectOk(await setPayment(organizer1, registration.id, 'unpaid'));
  assert.equal(undone.paid_at, null);
  assert.equal(undone.payment_reference, null);
  assert.ok(new Date(undone.payment_due_at) > new Date(), 'an undone payment gets a new due date in the future');
  expectError(await setPayment(organizer1, registration.id, 'unpaid'), /already marked as unpaid/);
});

test('Extra (payments): a paid runner can only switch to a category with the same fee', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'Paid switch',
    categories: [
      { name: '5K', fee: 300 },
      { name: '10K', distanceKm: 10, fee: 800 },
      { name: '3K walk', distanceKm: 3, fee: 300 },
    ],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));
  assert.equal(registration.paid_amount, null);
  const paid = expectOk(await setPayment(organizer1, registration.id, 'paid', 'OR-2001'));
  assert.equal(Number(paid.paid_amount), 300);
  const readRow = async () =>
    expectOk(
      await organizer1.client
        .from('registrations')
        .select('category_id, payment_status, paid_amount, payment_reference')
        .eq('id', registration.id)
        .single()
    );

  // A different fee is refused and nothing changes.
  expectError(await updateRegistration(runner1, registration.id, categories['10K'].id, 'M'), /already paid/);
  const refused = await readRow();
  assert.equal(refused.category_id, categories['5K'].id);
  assert.equal(refused.payment_status, 'paid');
  assert.equal(Number(refused.paid_amount), 300);
  assert.equal(refused.payment_reference, 'OR-2001');

  // The same fee is fine and the registration stays paid.
  const sameFee = expectOk(await updateRegistration(runner1, registration.id, categories['3K walk'].id, 'M'));
  assert.equal(sameFee.category_id, categories['3K walk'].id);
  assert.equal(sameFee.payment_status, 'paid');
  assert.equal(Number(sameFee.paid_amount), 300);

  // The organizer undoes the payment: unpaid, with a fresh due date about 3 days away.
  const undone = expectOk(await setPayment(organizer1, registration.id, 'unpaid'));
  assert.equal(undone.paid_amount, null);
  assert.ok(
    Math.abs(new Date(undone.payment_due_at) - (Date.now() + 3 * DAY)) < 5 * 60 * 1000,
    'the due date should be about 3 days from the undo'
  );

  // Now the switch works, the runner owes the new fee, and the new fee is what gets recorded.
  const switched = expectOk(await updateRegistration(runner1, registration.id, categories['10K'].id, 'M'));
  assert.equal(switched.category_id, categories['10K'].id);
  assert.equal(switched.payment_status, 'unpaid');
  assert.ok(new Date(switched.payment_due_at) > new Date(), 'the due date is still ahead');
  const paidAgain = expectOk(await setPayment(organizer1, registration.id, 'paid'));
  assert.equal(Number(paidAgain.paid_amount), 800);
});

test('Extra (payments): "paid" is refused if the runner switched category after the organizer looked', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'Expected category',
    categories: [{ name: '5K', fee: 300 }, { name: '10K', fee: 800 }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));
  expectOk(await updateRegistration(runner1, registration.id, categories['10K'].id, 'M'));
  const markPaid = (expectedCategoryId) =>
    organizer1.client.rpc('set_payment_status', {
      p_registration_id: registration.id,
      p_payment_status: 'paid',
      p_expected_category_id: expectedCategoryId,
    });

  expectError(await markPaid(categories['5K'].id), /changed category/);
  assert.equal(Number(expectOk(await markPaid(categories['10K'].id)).paid_amount), 800);
});

test('Extra (payments): the due date after an undo never passes the registration deadline', async () => {
  const { event, categories } = await createEvent(organizer1, {
    name: 'Undo due date',
    categories: [{ name: '5K', fee: 300 }],
    deadlineIn: DAY,
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));
  expectOk(await setPayment(organizer1, registration.id, 'paid'));

  const undone = expectOk(await setPayment(organizer1, registration.id, 'unpaid'));
  // The deadline is 1 day away, which is sooner than 3 days.
  assert.equal(new Date(undone.payment_due_at).getTime(), new Date(event.registration_deadline).getTime());
});

test('Extra (release): only overdue unpaid registrations are released, by their own organizer', async () => {
  // The payment due date never passes the registration deadline, so a deadline
  // 15 seconds away makes an overdue payment quickly.
  const { event, categories } = await createEvent(organizer1, {
    name: 'Release',
    categories: [{ name: '5K', slots: 5, fee: 300 }],
    deadlineIn: 15 * 1000,
  });
  const categoryId = categories['5K'].id;
  const single = expectOk(await register(runner1, categoryId));
  const paid = expectOk(await register(runner2, categoryId));
  const bulk = expectOk(await register(runner3, categoryId));
  expectOk(await setPayment(organizer1, paid.id, 'paid'));
  assert.equal(await slotsLeft(runner1, categoryId), 2);

  // Not overdue yet.
  expectError(await releaseOne(organizer1, single.id), /not overdue yet/);

  await sleep(new Date(single.payment_due_at) - Date.now() + 500);

  // Runners and other organizers cannot release anything.
  expectError(await releaseOne(runner1, single.id), /Registration not found/);
  expectError(await releaseOne(organizer2, single.id), /Registration not found/);
  expectError(await releaseOverdue(organizer2, event.id), /Event not found/);
  expectError(await releaseOverdue(runner1, event.id), /Event not found/);
  // A paid registration is never released.
  expectError(await releaseOne(organizer1, paid.id), /Only unpaid registrations/);

  const released = expectOk(await releaseOne(organizer1, single.id));
  assert.equal(released.status, 'cancelled');
  assert.equal(released.cancelled_by, organizer1.id);
  assert.equal(expectOk(await releaseOverdue(organizer1, event.id)), 1, 'the other unpaid slot is released in bulk');
  assert.equal(expectOk(await releaseOverdue(organizer1, event.id)), 0, 'nothing is left to release');

  const rows = expectOk(
    await organizer1.client.from('registrations').select('id, status').in('id', [single.id, paid.id, bulk.id])
  );
  const statusById = Object.fromEntries(rows.map((row) => [row.id, row.status]));
  assert.deepEqual(statusById, { [single.id]: 'cancelled', [paid.id]: 'registered', [bulk.id]: 'cancelled' });
  assert.equal(await slotsLeft(runner1, categoryId), 4);
});

test('Extra (accounts): only organizers list accounts, with registrations from their own events only', async () => {
  const { event, categories } = await createEvent(organizer1, { name: 'Accounts', categories: [{ name: '5K' }] });
  expectOk(await register(runner1, categories['5K'].id));

  const signedOut = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  expectError(await signedOut.rpc('list_accounts'), /permission denied/);
  expectError(await runner1.client.rpc('list_accounts'), /Only organizers/);

  const ownList = expectOk(await organizer1.client.rpc('list_accounts'));
  const mine = ownList.find((row) => row.id === runner1.id);
  assert.ok(mine, 'the organizer sees the runner');
  assert.ok(mine.registrations.some((registration) => registration.event_id === event.id));
  // Emails are shown for the organizer's own participants and for themselves.
  assert.equal(mine.email, 'test.runner1@example.com');
  assert.equal(ownList.find((row) => row.id === organizer1.id).email, 'test.organizer1@example.com');
  for (const column of ['contact_number', 'emergency_contact_name', 'emergency_contact_number']) {
    assert.ok(!(column in mine), `the account list should not include ${column}`);
  }

  // Another organizer sees the account, but not this registration.
  const theirs = expectOk(await organizer2.client.rpc('list_accounts')).find((row) => row.id === runner1.id);
  assert.ok(theirs);
  assert.ok(!theirs.registrations.some((registration) => registration.event_id === event.id));
  // That organizer has no registrations from this runner, so no email either.
  assert.equal(theirs.email, null);
});

test('Extra (account deletion): a paid registration for an upcoming race blocks deleting the account', async () => {
  const { event, categories } = await createEvent(organizer1, {
    name: 'Delete account',
    categories: [{ name: '5K', fee: 300 }],
  });

  // A throwaway runner, so a missing rule can never delete a shared test account.
  const email = `delete-check-${Date.now()}@example.com`;
  const client = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signUp({ email, password, options: { data: { full_name: 'Delete Check' } } });
  assert.ok(!error && data.session, `could not create the throwaway runner: ${error?.message}`);
  expectOk(
    await client
      .from('profiles')
      .update({
        contact_number: `+639${String(Date.now()).slice(-9)}`,
        emergency_contact_name: 'Someone Else',
        emergency_contact_number: '+639999999999',
      })
      .eq('id', data.user.id)
  );
  const registration = expectOk(await register({ client }, categories['5K'].id));
  expectOk(await setPayment(organizer1, registration.id, 'paid'));

  expectError(await client.rpc('delete_my_account'), /paid registration for an upcoming race/);
  // An unpaid registration blocks it too: deleting the last bib would hand it to the next runner.
  expectOk(await setPayment(organizer1, registration.id, 'unpaid'));
  expectError(await client.rpc('delete_my_account'), /registered for an upcoming race/);
  // An organizer with a published event cannot delete the account either.
  expectError(await organizer1.client.rpc('delete_my_account'), /still manage events/);

  // Once the race has been held the account can be deleted (this removes the throwaway).
  await setEventStatus(organizer1, event.id, 'completed');
  expectOk(await client.rpc('delete_my_account'));
  const login = await createClient(url, publishableKey, { auth: { persistSession: false } }).auth.signInWithPassword({
    email,
    password,
  });
  assert.ok(login.error, 'the deleted account can no longer log in');
});

test('Extra (event details): finish line, stations, payment and race-day texts are saved and checked', async () => {
  const { event } = await createEvent(organizer1, {
    name: 'Event details',
    categories: [{ name: '5K', fee: 300 }],
  });
  const update = (fields) => organizer1.client.from('events').update(fields).eq('id', event.id).select().single();

  const saved = expectOk(
    await update({
      finish_name: 'Finish arch',
      finish_address: 'Rizal Park',
      finish_latitude: 14.58,
      finish_longitude: 120.98,
      stations: [{ type: 'water', latitude: 14.58, longitude: 120.98, name: 'Km 2' }],
      payment_instructions: 'GCash 0917 000 0000, pay before the deadline',
      race_day_info: 'Parking at gate 2',
    })
  );
  assert.equal(saved.stations.length, 1);
  assert.equal(saved.finish_name, 'Finish arch');

  // A finish line needs a name and both coordinates together.
  expectError(await update({ finish_name: null, finish_latitude: 14.6, finish_longitude: 121 }), /events_finish_complete/);
  expectError(await update({ finish_latitude: 14.6, finish_longitude: null }), /events_finish_complete/);
  // Stations need a known type and numeric coordinates, and at most 20.
  expectError(await update({ stations: [{ type: 'bar', latitude: 1, longitude: 1 }] }), /events_stations_valid/);
  expectError(await update({ stations: [{ type: 'water', latitude: '1', longitude: 1 }] }), /events_stations_valid/);
  const tooMany = Array.from({ length: 21 }, () => ({ type: 'aid', latitude: 1, longitude: 1 }));
  expectError(await update({ stations: tooMany }), /events_stations_valid/);
  expectError(await update({ payment_instructions: 'x'.repeat(501) }), /events_extra_text_length/);
  expectError(await update({ race_day_info: 'x'.repeat(1001) }), /events_extra_text_length/);

  // Runners and other organizers cannot change them (no row is updated).
  for (const user of [runner1, organizer2]) {
    const rows = expectOk(
      await user.client.from('events').update({ race_day_info: 'Changed' }).eq('id', event.id).select()
    );
    assert.equal(rows.length, 0);
  }
});

test('Extra (waitlist): a runner queues for a full category, sees the slot open, and leaves the queue by registering', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'Waitlist',
    categories: [{ name: '5K', slots: 1 }, { name: '10K', slots: 5 }],
  });
  const categoryId = categories['5K'].id;
  const join = (user, id = categoryId) => user.client.rpc('join_waitlist', { p_category_id: id });
  const mine = async (user) =>
    expectOk(await user.client.rpc('my_waitlist')).filter((row) => row.category_id === categoryId);

  // A category with open slots has nothing to wait for.
  expectError(await join(runner1, categories['10K'].id), /still has open slots/);

  const first = expectOk(await register(runner1, categoryId)); // fills the 5K
  expectError(await join(runner1), /already registered/);
  expectError(await join(organizer1), /Organizer accounts cannot/);

  const entry = expectOk(await join(runner2));
  assert.equal(expectOk(await join(runner2)).id, entry.id, 'joining twice keeps one place in line');
  expectOk(await join(runner3));
  const [place] = await mine(runner3);
  assert.equal(Number(place.queue_position), 2);
  assert.equal(place.slots_left, 0);

  // No direct writes; runners read only their own entries; the organizer reads the queue.
  expectError(
    await runner2.client.from('waitlist_entries').insert({ category_id: categoryId, user_id: runner2.id }),
    /permission denied/i
  );
  const own = expectOk(await runner2.client.from('waitlist_entries').select('*')).filter(
    (row) => row.category_id === categoryId
  );
  assert.equal(own.length, 1);
  const queue = (user) => user.client.from('waitlist_entries').select('*').eq('category_id', categoryId);
  assert.equal(expectOk(await queue(organizer1)).length, 2);
  assert.equal(expectOk(await queue(organizer2)).length, 0);

  // The first runner cancels: the slot opens for the queue.
  expectOk(await cancel(runner1, first.id));
  const [open] = await mine(runner2);
  assert.equal(open.slots_left, 1);

  // Registering removes the runner from the queue, and the next runner moves up.
  expectOk(await register(runner2, categoryId));
  assert.equal((await mine(runner2)).length, 0);
  const [moved] = await mine(runner3);
  assert.equal(Number(moved.queue_position), 1);
  assert.equal(moved.slots_left, 0);

  // Leaving works, and leaving twice is harmless.
  expectOk(await runner3.client.rpc('leave_waitlist', { p_category_id: categoryId }));
  expectOk(await runner3.client.rpc('leave_waitlist', { p_category_id: categoryId }));
  assert.equal((await mine(runner3)).length, 0);
});

test('Extra (team): a runner sets a team name on their own registration only', async () => {
  const { categories } = await createEvent(organizer1, { name: 'Team', categories: [{ name: '5K', fee: 0 }] });
  const registration = expectOk(await register(runner1, categories['5K'].id));
  const setTeam = (user, name) =>
    user.client.rpc('set_team_name', { p_registration_id: registration.id, p_team_name: name });

  assert.equal(expectOk(await setTeam(runner1, '  Cebu Striders  ')).team_name, 'Cebu Striders');
  expectError(await setTeam(runner2, 'Intruder'), /Registration not found/);
  expectError(await setTeam(organizer1, 'Mine'), /Registration not found/);
  expectError(await setTeam(runner1, 'x'.repeat(41)), /too long/);

  const seen = expectOk(
    await organizer1.client.from('registrations').select('team_name').eq('id', registration.id).single()
  );
  assert.equal(seen.team_name, 'Cebu Striders');

  expectError(
    await runner1.client.from('registrations').update({ team_name: 'Direct' }).eq('id', registration.id),
    /permission denied/i
  );
  assert.equal(expectOk(await setTeam(runner1, '   ')).team_name, null);
});

test('Extra (waiver): registering needs the waiver and records when it was accepted', async () => {
  const { categories } = await createEvent(organizer1, { name: 'Waiver', categories: [{ name: '5K', fee: 0 }] });
  const categoryId = categories['5K'].id;
  const attempt = (args) =>
    runner1.client.rpc('register_for_event', { p_category_id: categoryId, p_shirt_size: 'M', ...args });

  expectError(await attempt({}), /accept the waiver/);
  expectError(await attempt({ p_waiver_accepted: false }), /accept the waiver/);
  const registration = expectOk(await attempt({ p_waiver_accepted: true }));
  assert.ok(registration.waiver_accepted_at, 'the time is kept');
  expectError(
    await runner1.client.from('registrations').update({ waiver_accepted_at: null }).eq('id', registration.id),
    /permission denied/i
  );
});

test('Extra (announcements): the organizer posts, registered runners read, nobody else does', async () => {
  const { event, categories } = await createEvent(organizer1, { name: 'Announce', categories: [{ name: '5K', fee: 0 }] });
  expectOk(await register(runner1, categories['5K'].id));
  const post = (user, body) => user.client.from('announcements').insert({ event_id: event.id, body });
  const read = (user) => user.client.from('announcements').select('id, body').eq('event_id', event.id);

  expectOk(await post(organizer1, 'Start moved to 5:30 am.'));
  expectError(await post(organizer2, 'Not my event'), /row-level security/i);
  expectError(await post(runner1, 'Runner post'), /row-level security/i);
  expectError(await post(organizer1, '   '), /announcements_body_check/);
  expectError(await post(organizer1, 'x'.repeat(501)), /announcements_body_check/);

  assert.equal(expectOk(await read(runner1)).length, 1, 'a registered runner reads it');
  assert.equal(expectOk(await read(organizer1)).length, 1);
  assert.equal(expectOk(await read(runner2)).length, 0, 'a runner who is not registered sees nothing');
  assert.equal(expectOk(await read(organizer2)).length, 0);

  expectError(
    await organizer1.client.from('announcements').update({ body: 'Edited' }).eq('event_id', event.id),
    /permission denied/i
  );
  const [row] = expectOk(await read(runner1));
  assert.equal(expectOk(await organizer2.client.from('announcements').delete().eq('id', row.id).select()).length, 0);
  assert.equal(expectOk(await organizer1.client.from('announcements').delete().eq('id', row.id).select()).length, 1);
});

test('Extra (limits): texts that are too long are rejected by the database', async () => {
  const long = (length) => 'x'.repeat(length);
  const updateProfile = (fields) => runner2.client.from('profiles').update(fields).eq('id', runner2.id);

  // Every profile update below is rejected, so the test account keeps its details.
  expectError(await updateProfile({ full_name: long(101) }), /profiles_text_length/);
  expectError(await updateProfile({ emergency_contact_name: long(101) }), /profiles_text_length/);

  const { event, categories } = await createEvent(organizer1, { name: 'Limits', categories: [{ name: '5K' }] });
  const updateEvent = (fields) => organizer1.client.from('events').update(fields).eq('id', event.id);
  expectError(await updateEvent({ name: long(121) }), /events_text_length/);
  expectError(await updateEvent({ description: long(2001) }), /events_text_length/);
  expectError(await updateEvent({ venue_name: long(121) }), /events_text_length/);
  expectError(await updateEvent({ venue_address: long(251) }), /events_text_length/);
  const updateCategory = (fields) =>
    organizer1.client.from('event_categories').update(fields).eq('id', categories['5K'].id);
  expectError(await updateCategory({ name: long(41) }), /event_categories_text_length/);

  // Exactly at the limits is accepted (the name keeps its [TEST] prefix for cleanup).
  expectOk(
    await updateEvent({
      name: `[TEST] ${long(113)}`,
      description: long(2000),
      venue_name: long(120),
      venue_address: long(250),
    })
  );
  expectOk(await updateCategory({ name: long(40) }));
});

test('Extra (profile): the phone and emergency contact rules are enforced by the database', async () => {
  const one = expectOk(await runner1.client.from('profiles').select('contact_number').eq('id', runner1.id).single());
  const two = expectOk(
    await runner2.client.from('profiles').select('full_name, contact_number').eq('id', runner2.id).single()
  );
  const update = (fields) => runner2.client.from('profiles').update(fields).eq('id', runner2.id);

  // Every update below is rejected, so the test accounts keep their details.
  expectError(await update({ contact_number: '0917 123 4567' }), /profiles_contact_number_format/);
  expectError(await update({ emergency_contact_number: '+639171234567x' }), /profiles_emergency_number_format/);
  expectError(await update({ emergency_contact_number: two.contact_number }), /profiles_emergency_number_differs/);
  expectError(
    await update({ emergency_contact_name: `  ${two.full_name.toUpperCase()}  ` }),
    /profiles_emergency_name_differs/
  );
  // One mobile number belongs to one account.
  expectError(await update({ contact_number: one.contact_number }), /profiles_unique_contact_number/);
});

test('Extra (event status): an event follows its status path and needs a category to be published', async () => {
  const draft = await createEvent(organizer1, { name: 'Status path', categories: [{ name: '5K' }], publish: false });
  const setStatus = (eventId, status) =>
    organizer1.client.from('events').update({ status }).eq('id', eventId).select().single();

  expectError(await setStatus(draft.event.id, 'closed'), /cannot change from draft to closed/);
  expectOk(await setStatus(draft.event.id, 'published'));
  expectOk(await setStatus(draft.event.id, 'completed'));
  // completed is final.
  expectError(await setStatus(draft.event.id, 'published'), /cannot change from completed to published/);

  // An event without a category cannot be published.
  const empty = expectOk(
    await organizer1.client
      .from('events')
      .insert({
        name: `[TEST] No category ${new Date().toISOString()}`,
        start_at: new Date(Date.now() + 30 * DAY).toISOString(),
        registration_deadline: new Date(Date.now() + 20 * DAY).toISOString(),
        venue_name: 'Test Park',
        latitude: 14.5826,
        longitude: 120.9787,
      })
      .select()
      .single()
  );
  createdEvents.push({ id: empty.id, organizer: organizer1 });
  expectError(await setStatus(empty.id, 'published'), /at least one race category/);
});

test('Extra (category fee): the fee is locked once runners registered, but free to change before', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'Fee lock',
    categories: [
      { name: '5K', fee: 300 },
      { name: '10K', distanceKm: 10, fee: 600 },
    ],
  });
  expectOk(await register(runner1, categories['5K'].id));

  const setFee = (categoryId, fee) =>
    organizer1.client.from('event_categories').update({ fee }).eq('id', categoryId).select().single();
  expectError(await setFee(categories['5K'].id, 400), /fee cannot be changed/);
  expectOk(await setFee(categories['10K'].id, 700));
});

test('Extra (results): saving a result checks the event, the bib, and the time', async () => {
  const { event, categories } = await createEvent(organizer1, { name: 'Result checks', categories: [{ name: '5K' }] });
  const finished = expectOk(await register(runner1, categories['5K'].id));
  const cancelled = expectOk(await register(runner2, categories['5K'].id));
  expectOk(await cancel(runner2, cancelled.id));

  // The event must be closed or completed first.
  expectError(await saveResult(organizer1, event.id, finished.bib_number, 'finished', '00:25:00'), /Close the event/);
  await setEventStatus(organizer1, event.id, 'closed');

  expectError(await saveResult(organizer1, event.id, finished.bib_number, 'finished'), /valid finish time/);
  expectError(await saveResult(organizer1, event.id, finished.bib_number, 'finished', '24:00:00'), /valid finish time/);
  expectError(await saveResult(organizer1, event.id, 999, 'did_not_finish'), /No runner has bib number 999/);
  expectError(await saveResult(organizer1, event.id, cancelled.bib_number, 'did_not_finish'), /cancelled registration/);
  expectError(await saveResult(organizer2, event.id, finished.bib_number, 'did_not_finish'), /Event not found/);

  // Nothing to publish yet.
  expectError(await organizer1.client.rpc('publish_results', { p_event_id: event.id }), /Encode at least one result/);
  expectOk(await saveResult(organizer1, event.id, finished.bib_number, 'finished', '00:25:00'));
  expectOk(await organizer1.client.rpc('publish_results', { p_event_id: event.id }));
});

test('Extra (kit and check-in): check-in works once, and a claimed kit locks the registration', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'Kit lock',
    categories: [{ name: '5K' }, { name: '10K', distanceKm: 10 }],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));
  const checkIn = () =>
    organizer1.client.rpc('scan_ticket', { p_ticket_token: registration.ticket_token, p_mode: 'check_in' });

  expectError(
    await organizer1.client.rpc('scan_ticket', { p_ticket_token: registration.ticket_token, p_mode: 'nonsense' }),
    /Unknown scan mode/
  );
  expectOk(await checkIn());
  expectError(await checkIn(), /already checked in/);

  expectOk(await scan(organizer1, registration.ticket_token));
  expectError(await updateRegistration(runner1, registration.id, categories['10K'].id, 'L'), /already claimed/);
  expectError(await cancel(runner1, registration.id), /already claimed/);
});

test('Extra (organizer removes a runner): only the event organizer, before the race, before the kit', async () => {
  const { event, categories } = await createEvent(organizer1, {
    name: 'Remove runner',
    categories: [{ name: '5K', slots: 5 }],
  });
  const categoryId = categories['5K'].id;
  const removable = expectOk(await register(runner1, categoryId));
  const claimed = expectOk(await register(runner2, categoryId));
  expectOk(await scan(organizer1, claimed.ticket_token));
  assert.equal(await slotsLeft(runner3, categoryId), 3);

  const remove = (user, registrationId) =>
    user.client.rpc('organizer_cancel_registration', { p_registration_id: registrationId });
  expectError(await remove(runner1, removable.id), /Registration not found/);
  expectError(await remove(organizer2, removable.id), /Registration not found/);
  expectError(await remove(organizer1, claimed.id), /kit was already claimed/);

  const removed = expectOk(await remove(organizer1, removable.id));
  assert.equal(removed.status, 'cancelled');
  assert.equal(removed.cancelled_by, organizer1.id);
  assert.equal(await slotsLeft(runner3, categoryId), 4);
  expectError(await remove(organizer1, removable.id), /already cancelled/);

  // After the race nothing can be removed any more.
  await setEventStatus(organizer1, event.id, 'completed');
  expectError(await remove(organizer1, claimed.id), /before the race/);
});

test('Extra (registration limit): a runner can register for the same event 3 times at most', async () => {
  const { categories } = await createEvent(organizer1, { name: 'Registration limit', categories: [{ name: '5K' }] });
  const categoryId = categories['5K'].id;

  for (let round = 0; round < 3; round += 1) {
    const registration = expectOk(await register(runner1, categoryId));
    expectOk(await cancel(runner1, registration.id));
  }
  expectError(await register(runner1, categoryId), /already registered for this event 3 times/);
  // Another runner is not affected.
  expectOk(await register(runner2, categoryId));
});

test('Extra (results hidden when empty): removing the last result hides the leaderboard again', async () => {
  const { event, categories } = await createEvent(organizer1, { name: 'Empty leaderboard', categories: [{ name: '5K' }] });
  const registration = expectOk(await register(runner1, categories['5K'].id));
  await setEventStatus(organizer1, event.id, 'closed');
  expectOk(await saveResult(organizer1, event.id, registration.bib_number, 'finished', '00:30:00'));
  expectOk(await organizer1.client.rpc('publish_results', { p_event_id: event.id }));

  const published = expectOk(await organizer1.client.from('events').select('results_published').eq('id', event.id).single());
  assert.equal(published.results_published, true);

  const result = expectOk(
    await organizer1.client.from('results').select('id').eq('registration_id', registration.id).single()
  );
  expectOk(await organizer1.client.from('results').delete().eq('id', result.id));

  const hidden = expectOk(await organizer1.client.from('events').select('results_published').eq('id', event.id).single());
  assert.equal(hidden.results_published, false, 'the last result is gone, so the results are hidden again');
  const leaderboard = expectOk(await runner1.client.from('leaderboard').select('*').eq('event_id', event.id));
  assert.equal(leaderboard.length, 0);
});

// ---------------------------------------------------------------------------
// Raffle prizes
// ---------------------------------------------------------------------------

// Adds `count` prizes to an event; resolves to { data: [{ id }], error }.
function insertPrizes(user, eventId, count = 1) {
  const rows = Array.from({ length: count }, (_, index) => ({
    event_id: eventId,
    name: `Test prize ${index + 1}`,
    sponsor: 'Test sponsor',
  }));
  return user.client.from('event_prizes').insert(rows).select('id');
}

function drawPrize(user, prizeId, redraw = false) {
  return user.client.rpc('draw_prize', { p_prize_id: prizeId, p_redraw: redraw });
}

function claimPrize(user, prizeId, claimed) {
  return user.client.rpc('set_prize_claimed', { p_prize_id: prizeId, p_claimed: claimed });
}

function removeRegistration(organizer, registrationId) {
  return organizer.client.rpc('organizer_cancel_registration', { p_registration_id: registrationId });
}

function checkInRunner(organizer, registration) {
  return organizer.client.rpc('scan_ticket', { p_ticket_token: registration.ticket_token, p_mode: 'check_in' });
}

// What `user` sees of one prize in the prize_board view.
async function prizeBoardRow(user, prizeId) {
  return expectOk(await user.client.from('prize_board').select('*').eq('prize_id', prizeId).single());
}

// A published free event with the runners registered, in order. `checkedIn`
// lists the positions of the runners who are checked in.
async function prizeEvent(name, runners, checkedIn = []) {
  const { event, categories } = await createEvent(organizer1, { name, categories: [{ name: '5K' }] });
  const registrations = [];
  for (const runner of runners) {
    registrations.push(expectOk(await register(runner, categories['5K'].id)));
  }
  for (const position of checkedIn) {
    expectOk(await checkInRunner(organizer1, registrations[position]));
  }
  return { event, registrations };
}

// Registration is closed and the race has started. The deadline moves into the
// past together with the start, so the deadline never ends up after the start.
async function startRaceNow(eventId) {
  expectOk(
    await organizer1.client
      .from('events')
      .update({
        status: 'closed',
        registration_deadline: new Date(Date.now() - 2 * HOUR).toISOString(),
        start_at: new Date(Date.now() - HOUR).toISOString(),
      })
      .eq('id', eventId)
      .select()
      .single()
  );
}

test('Extra (prizes: protected columns): the winner, claim, and skipped list cannot be written directly', async () => {
  const { event, registrations } = await prizeEvent('Prize columns', [runner1]);
  const [prize] = expectOk(await insertPrizes(organizer1, event.id));
  const table = () => organizer1.client.from('event_prizes');
  const update = (values) => table().update(values).eq('id', prize.id).select();

  expectError(await update({ winner_registration_id: registrations[0].id }), /permission denied/i);
  expectError(await update({ claimed_at: new Date().toISOString() }), /permission denied/i);
  expectError(await update({ skipped_registration_ids: [registrations[0].id] }), /permission denied/i);
  expectError(
    await table().insert({ event_id: event.id, name: 'Rigged', winner_registration_id: registrations[0].id }),
    /permission denied/i
  );
  expectError(
    await table().insert({ event_id: event.id, name: 'Rigged', claimed_at: new Date().toISOString() }),
    /permission denied/i
  );

  // The name and sponsor can still be edited before the draw.
  const [renamed] = expectOk(await update({ name: 'Renamed prize', sponsor: null }));
  assert.equal(renamed.name, 'Renamed prize');
  assert.equal(renamed.sponsor, null);
  assert.equal((await prizeBoardRow(organizer1, prize.id)).winner_bib, null);
});

test('Extra (prizes: access): runners read no prize table, and other organizers cannot add, draw, or claim', async () => {
  const { event } = await prizeEvent('Prize access', [runner1], [0]);
  const [prize] = expectOk(await insertPrizes(organizer1, event.id));
  await startRaceNow(event.id);

  for (const user of [runner1, organizer2]) {
    const rows = expectOk(await user.client.from('event_prizes').select('*').eq('event_id', event.id));
    assert.equal(rows.length, 0, 'only the event organizer reads event_prizes');
    expectError(await insertPrizes(user, event.id), /Event not found|row-level security/i);
    expectError(await drawPrize(user, prize.id), /Prize not found/);
    expectError(await claimPrize(user, prize.id, true), /Prize not found/);
  }

  // A delete by another organizer matches no row, so the prize is still there, undrawn.
  expectOk(await organizer2.client.from('event_prizes').delete().eq('id', prize.id));
  assert.equal((await prizeBoardRow(organizer1, prize.id)).winner_bib, null);
});

test('Extra (prizes: timing): drawing needs a closed event and a race that has started', async () => {
  const { event } = await prizeEvent('Prize timing', [runner1], [0]);
  const [prize] = expectOk(await insertPrizes(organizer1, event.id));

  expectError(await drawPrize(organizer1, prize.id), /Close registration first/);
  await setEventStatus(organizer1, event.id, 'closed');
  expectError(await drawPrize(organizer1, prize.id), /Drawing opens when the race starts/);

  await startRaceNow(event.id);
  expectOk(await drawPrize(organizer1, prize.id));
});

test('Extra (prizes: eligibility): only checked-in runners with an active registration can win, one prize each', async () => {
  // runner1 is checked in; runner2 only registered; runner3 checked in, then cancelled.
  const { event, registrations } = await prizeEvent('Prize eligibility', [runner1, runner2, runner3], [0, 2]);
  expectOk(await cancel(runner3, registrations[2].id));
  const [first, second] = expectOk(await insertPrizes(organizer1, event.id, 2));
  await startRaceNow(event.id);

  const won = expectOk(await drawPrize(organizer1, first.id));
  assert.equal(won.winner_registration_id, registrations[0].id);
  // runner1 already has a prize, and nobody else qualifies.
  expectError(await drawPrize(organizer1, second.id), /Nobody can win this prize/);

  assert.equal((await prizeBoardRow(organizer1, first.id)).winner_bib, registrations[0].bib_number);
  assert.equal((await prizeBoardRow(organizer1, second.id)).winner_bib, null);
});

test('Extra (prizes: redraw): a drawn prize needs a redraw, the old winner is skipped, a claimed prize is final', async () => {
  const { event, registrations } = await prizeEvent('Prize redraw', [runner1, runner2], [0]);
  const [first, second] = expectOk(await insertPrizes(organizer1, event.id, 2));
  await startRaceNow(event.id);

  expectOk(await drawPrize(organizer1, first.id));
  expectError(await drawPrize(organizer1, first.id), /already drawn/);
  // Nobody else is checked in, so the redraw has nobody to pick and changes nothing.
  expectError(await drawPrize(organizer1, first.id, true), /Nobody can win this prize/);
  const unchanged = await prizeBoardRow(organizer1, first.id);
  assert.equal(unchanged.winner_registration_id, registrations[0].id);
  assert.equal(unchanged.redraw_count, 0);

  // runner2 arrives: the redraw replaces runner1, who is skipped for every prize.
  expectOk(await checkInRunner(organizer1, registrations[1]));
  const redrawn = expectOk(await drawPrize(organizer1, first.id, true));
  assert.equal(redrawn.winner_registration_id, registrations[1].id);
  assert.equal((await prizeBoardRow(organizer1, first.id)).redraw_count, 1);
  expectError(await drawPrize(organizer1, second.id), /Nobody can win this prize/);

  // Claiming: needs a winner, can be undone, and blocks a redraw.
  expectError(await claimPrize(organizer1, second.id, true), /no winner/);
  assert.ok(expectOk(await claimPrize(organizer1, first.id, true)).claimed_at, 'claimed_at should be set');
  expectError(await drawPrize(organizer1, first.id, true), /already claimed/);
  assert.equal(expectOk(await claimPrize(organizer1, first.id, false)).claimed_at, null);
});

test('Extra (prizes: winner stays registered): a winner cannot be removed until the prize is redrawn', async () => {
  const { event, registrations } = await prizeEvent('Prize winner removal', [runner1, runner2], [0, 1]);
  const [prize] = expectOk(await insertPrizes(organizer1, event.id));
  await startRaceNow(event.id);

  const firstWinner = expectOk(await drawPrize(organizer1, prize.id)).winner_registration_id;
  expectError(await removeRegistration(organizer1, firstWinner), /won a raffle prize/);

  // The redraw picks the other runner; the old winner can then be removed.
  const secondWinner = expectOk(await drawPrize(organizer1, prize.id, true)).winner_registration_id;
  assert.notEqual(secondWinner, firstWinner);
  assert.ok(registrations.some((registration) => registration.id === secondWinner));
  const removed = expectOk(await removeRegistration(organizer1, firstWinner));
  assert.equal(removed.status, 'cancelled');
  expectError(await removeRegistration(organizer1, secondWinner), /won a raffle prize/);
});

test('Extra (prizes: drawn prize is locked): renaming or deleting a prize with a winner gives a clear error', async () => {
  const { event } = await prizeEvent('Prize locked', [runner1], [0]);
  const [drawn, undrawn] = expectOk(await insertPrizes(organizer1, event.id, 2));
  await startRaceNow(event.id);
  expectOk(await drawPrize(organizer1, drawn.id));

  const rename = organizer1.client.from('event_prizes').update({ name: 'New name' }).eq('id', drawn.id).select();
  expectError(await rename, /already has a winner/);
  expectError(await organizer1.client.from('event_prizes').delete().eq('id', drawn.id), /already has a winner/);
  assert.notEqual((await prizeBoardRow(organizer1, drawn.id)).winner_bib, null, 'the winner is still there');

  // A prize nobody has won can still be removed.
  expectOk(await organizer1.client.from('event_prizes').delete().eq('id', undrawn.id));
  const left = expectOk(await organizer1.client.from('prize_board').select('prize_id').eq('event_id', event.id));
  assert.deepEqual(left, [{ prize_id: drawn.id }]);
});

test('Extra (prizes: board): winners are shown to runners without ids, and the organizer sees the registration', async () => {
  const { event, registrations } = await prizeEvent('Prize board', [runner1, runner2], [0]);
  const [prize] = expectOk(await insertPrizes(organizer1, event.id));

  // Before the draw everyone sees the prize and nobody is the winner.
  for (const viewer of [runner1, runner2, organizer1]) {
    const row = await prizeBoardRow(viewer, prize.id);
    assert.equal(row.name, 'Test prize 1');
    assert.equal(row.sponsor, 'Test sponsor');
    assert.equal(row.winner_bib, null);
    assert.equal(row.winner_name, null);
    assert.equal(row.claimed_at, null);
    assert.equal(row.redraw_count, 0);
    assert.equal(row.is_mine, false);
    assert.equal(row.winner_registration_id, null);
  }

  await startRaceNow(event.id);
  expectOk(await drawPrize(organizer1, prize.id));
  expectOk(await claimPrize(organizer1, prize.id, true));

  const other = await prizeBoardRow(runner2, prize.id);
  assert.equal(other.winner_bib, registrations[0].bib_number);
  assert.equal(other.winner_name, 'Test Runner One');
  assert.equal(other.is_mine, false);
  assert.equal(other.winner_registration_id, null, 'runners never get the registration id');
  assert.ok(other.claimed_at, 'claimed_at shows once there is a winner');

  const winner = await prizeBoardRow(runner1, prize.id);
  assert.equal(winner.is_mine, true);
  assert.equal(winner.winner_registration_id, null);

  const organizerView = await prizeBoardRow(organizer1, prize.id);
  assert.equal(organizerView.winner_registration_id, registrations[0].id);
  assert.equal(organizerView.is_mine, false);
});

test('Extra (prizes: drafts): prizes of a draft event are visible to its organizer only', async () => {
  const { event } = await createEvent(organizer1, { name: 'Prize draft', categories: [{ name: '5K' }], publish: false });
  expectOk(await insertPrizes(organizer1, event.id));
  const board = (user) => user.client.from('prize_board').select('prize_id').eq('event_id', event.id);

  assert.equal(expectOk(await board(runner1)).length, 0);
  assert.equal(expectOk(await board(organizer1)).length, 1);
  // Publishing the event shows the prize list ("what you can win").
  await setEventStatus(organizer1, event.id, 'published');
  assert.equal(expectOk(await board(runner1)).length, 1);
});

test('Extra (prizes: limits): at most 50 prizes, none on a cancelled event, and text length limits', async () => {
  const { event } = await createEvent(organizer1, { name: 'Prize limit', categories: [{ name: '5K' }] });
  const table = () => organizer1.client.from('event_prizes');

  expectError(await table().insert({ event_id: event.id, name: 'x'.repeat(81) }), /event_prizes_text_length/);
  expectError(await table().insert({ event_id: event.id, name: 'Prize', sponsor: 'x'.repeat(81) }), /event_prizes_text_length/);
  expectError(await table().insert({ event_id: event.id, name: '   ' }), /check constraint/);

  expectOk(await insertPrizes(organizer1, event.id, 50));
  expectError(await insertPrizes(organizer1, event.id), /at most 50 prizes/);
  const rows = expectOk(await table().select('id').eq('event_id', event.id));
  assert.equal(rows.length, 50);

  const cancelled = await createEvent(organizer1, { name: 'Prize cancelled', categories: [{ name: '5K' }] });
  expectOk(await insertPrizes(organizer1, cancelled.event.id));
  await setEventStatus(organizer1, cancelled.event.id, 'cancelled');
  expectError(await insertPrizes(organizer1, cancelled.event.id), /cancelled event/);
});

test('Extra (prizes: parallel draws): two draws at the same moment with one eligible runner give one winner', async () => {
  const { event } = await prizeEvent('Prize parallel', [runner1, runner2], [0]);
  const [first, second] = expectOk(await insertPrizes(organizer1, event.id, 2));
  await startRaceNow(event.id);

  const attempts = await Promise.all([drawPrize(organizer1, first.id), drawPrize(organizer1, second.id)]);

  assert.equal(attempts.filter((attempt) => !attempt.error).length, 1, 'exactly one draw should succeed');
  for (const attempt of attempts.filter((item) => item.error)) {
    assert.match(attempt.error.message, /Nobody can win this prize/);
  }
  const board = expectOk(await organizer1.client.from('prize_board').select('winner_bib').eq('event_id', event.id));
  assert.equal(board.filter((row) => row.winner_bib !== null).length, 1);
});
