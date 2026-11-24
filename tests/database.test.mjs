// Database tests (npm run test:db): TC-01 to TC-05, TC-08 to TC-17, and extra
// cases for editing, payments, releasing unpaid slots, removing a runner, the
// registration limit, the account list, account deletion, text limits, the
// event status path, the fee lock, results, and the phone rules.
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

  // Back to the free category: no payment needed.
  expectOk(await setPayment(organizer1, registration.id, 'paid'));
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
  expectError(await setPayment(organizer1, registration.id, 'unpaid'), /already marked as unpaid/);
});

test('Extra (payments): the amount received stays when a paid runner changes category', async () => {
  const { categories } = await createEvent(organizer1, {
    name: 'Paid amount',
    categories: [
      { name: '5K', fee: 300 },
      { name: '10K', distanceKm: 10, fee: 800 },
    ],
  });
  const registration = expectOk(await register(runner1, categories['5K'].id));
  assert.equal(registration.paid_amount, null);
  const paid = expectOk(await setPayment(organizer1, registration.id, 'paid'));
  assert.equal(Number(paid.paid_amount), 300);

  const switched = expectOk(await updateRegistration(runner1, registration.id, categories['10K'].id, 'M'));
  assert.equal(switched.payment_status, 'paid');
  assert.equal(Number(switched.paid_amount), 300, 'the runner paid 300, not the 10K fee of 800');

  const undone = expectOk(await setPayment(organizer1, registration.id, 'unpaid'));
  assert.equal(undone.paid_amount, null);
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
