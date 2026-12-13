// Unit tests for the runner features (no database): calendar link, events
// filter, My runs notices, personal bests, and the certificate helpers.
// `npm run test:unit`.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { googleCalendarUrl } from '../lib/calendar.js';
import { distanceOptions, filterEvents, hasFreeCategory } from '../lib/eventFilter.js';
import { formatDistanceK, formatDateTime } from '../lib/format.js';
import { buildNotices } from '../lib/notices.js';
import { formatDuration, matchMyResults, ordinal, parseInterval, personalBests } from '../lib/records.js';

const HOUR = 60 * 60 * 1000;

describe('googleCalendarUrl', () => {
  it('builds the exact link: UTC dates, 3 hours long, encoded text', () => {
    const url = googleCalendarUrl({
      id: 'abc-123',
      name: 'Rizal Park Sunrise Run',
      description: 'Bring water & a smile.',
      start_at: '2026-11-12T22:00:00+00:00',
      venue_name: 'Rizal Park',
      venue_address: 'Roxas Blvd, Manila',
    });
    assert.equal(
      url,
      'https://calendar.google.com/calendar/render?action=TEMPLATE' +
        '&text=Rizal%20Park%20Sunrise%20Run' +
        '&dates=20261112T220000Z/20261113T010000Z' +
        '&details=Bring%20water%20%26%20a%20smile.%0A%0Ahttps%3A%2F%2Ffunruntracker.expo.app%2Fevent%2Fabc-123' +
        '&location=Rizal%20Park%2C%20Roxas%20Blvd%2C%20Manila'
    );
  });

  it('works without a description or an address, and converts other offsets to UTC', () => {
    const url = googleCalendarUrl({
      id: 'x1',
      name: 'Fun Run',
      description: null,
      start_at: '2026-12-31T23:30:00+08:00',
      venue_name: 'City Hall',
      venue_address: '',
    });
    assert.ok(url.includes('&dates=20261231T153000Z/20261231T183000Z'));
    assert.ok(url.includes('&details=https%3A%2F%2Ffunruntracker.expo.app%2Fevent%2Fx1&'));
    assert.ok(url.endsWith('&location=City%20Hall'));
  });
});

describe('filterEvents', () => {
  const events = [
    {
      id: 1,
      name: 'Rizal Park Sunrise Run',
      venue_name: 'Rizal Park',
      categories: [
        { distance_km: 5, fee: 300 },
        { distance_km: '10.00', fee: 0 },
      ],
    },
    { id: 2, name: 'Marikina River Fun Run', venue_name: 'Riverbanks', categories: [{ distance_km: 5, fee: 0 }] },
    { id: 3, name: 'Quezon City Dash', venue_name: 'Circle', categories: [{ distance_km: 3, fee: 150 }] },
    { id: 4, name: 'No categories yet', venue_name: null },
  ];
  const ids = (list) => list.map((event) => event.id);

  it('returns everything without filters', () => {
    assert.deepEqual(ids(filterEvents(events, {})), [1, 2, 3, 4]);
    assert.deepEqual(ids(filterEvents(events, { query: '   ' })), [1, 2, 3, 4]);
    assert.deepEqual(ids(filterEvents(events)), [1, 2, 3, 4]);
  });

  it('searches the name or the venue, ignoring case', () => {
    assert.deepEqual(ids(filterEvents(events, { query: 'RIZAL' })), [1]);
    assert.deepEqual(ids(filterEvents(events, { query: 'riverbanks' })), [2]);
    assert.deepEqual(ids(filterEvents(events, { query: 'fun run' })), [2]);
    assert.deepEqual(ids(filterEvents(events, { query: 'nothing like this' })), []);
  });

  it('filters by distance', () => {
    assert.deepEqual(ids(filterEvents(events, { distance: 5 })), [1, 2]);
    assert.deepEqual(ids(filterEvents(events, { distance: 10 })), [1]);
    assert.deepEqual(ids(filterEvents(events, { distance: 42 })), []);
  });

  it('filters by free categories', () => {
    assert.deepEqual(ids(filterEvents(events, { freeOnly: true })), [1, 2]);
  });

  it('wants one category that is both the distance and free', () => {
    // Event 1 has a 5K and a free 10K, but no free 5K.
    assert.deepEqual(ids(filterEvents(events, { distance: 5, freeOnly: true })), [2]);
    assert.deepEqual(ids(filterEvents(events, { distance: 10, freeOnly: true })), [1]);
  });

  it('combines the search with the filters', () => {
    assert.deepEqual(ids(filterEvents(events, { query: 'run', distance: 5 })), [1, 2]);
    assert.deepEqual(ids(filterEvents(events, { query: 'marikina', distance: 10 })), []);
  });

  it('lists each distance once, shortest first', () => {
    assert.deepEqual(distanceOptions(events), [3, 5, 10]);
    assert.deepEqual(distanceOptions([]), []);
  });

  it('knows whether any category is free', () => {
    assert.equal(hasFreeCategory(events), true);
    assert.equal(hasFreeCategory([events[2], events[3]]), false);
  });

  it('labels distances for the chips', () => {
    assert.equal(formatDistanceK(5), '5K');
    assert.equal(formatDistanceK('10.00'), '10K');
    assert.equal(formatDistanceK(21.1), '21.1K');
  });
});

describe('buildNotices', () => {
  // Local time, so calendar-day cases do not depend on the machine's zone.
  const NOW = new Date(2026, 11, 14, 12, 0).getTime();
  const local = (month, day, hour = 6) => new Date(2026, month - 1, day, hour, 0).toISOString();
  const later = (hours) => new Date(NOW + hours * HOUR).toISOString();

  // Defaults: an active, paid registration for a race on Dec 30 (no notice).
  function registration(overrides = {}, event = {}) {
    return {
      id: 'r1',
      user_id: 'u1',
      event_id: 'e1',
      status: 'registered',
      payment_status: 'paid',
      payment_due_at: null,
      cancelled_at: null,
      cancelled_by: null,
      event: { name: 'Sunrise Run', start_at: local(12, 30), status: 'published', results_published: false, ...event },
      ...overrides,
    };
  }
  const build = (...registrations) => buildNotices(registrations, NOW);
  const kinds = (notices) => notices.map((notice) => notice.id);

  it('has nothing to say about a paid registration far from race day', () => {
    assert.deepEqual(build(registration()), []);
    assert.deepEqual(build(), []);
  });

  it('uses the current time when no time is given', () => {
    const soon = registration({}, { start_at: new Date(Date.now() + 2 * HOUR).toISOString() });
    assert.equal(buildNotices([soon]).length, 1);
  });

  it('warns in red when the event is cancelled', () => {
    const [notice, ...rest] = build(registration({}, { status: 'cancelled' }));
    assert.equal(rest.length, 0);
    assert.deepEqual(notice, {
      id: 'r1-event-cancelled',
      tone: 'danger',
      title: 'Event cancelled',
      text: 'Sunrise Run was cancelled by the organizer.',
      registrationId: 'r1',
    });
  });

  it('skips a cancelled event that is over, or that the runner left earlier', () => {
    assert.deepEqual(build(registration({}, { status: 'cancelled', start_at: local(12, 10) })), []);
    assert.deepEqual(build(registration({ status: 'cancelled', cancelled_by: 'u1' }, { status: 'cancelled' })), []);
  });

  it('tells a runner the organizer removed them', () => {
    const [notice, ...rest] = build(registration({ status: 'cancelled', cancelled_by: 'org1', cancelled_at: later(-5) }));
    assert.equal(rest.length, 0);
    assert.equal(notice.id, 'r1-removed');
    assert.equal(notice.tone, 'danger');
    assert.equal(notice.title, 'Removed from event');
  });

  it('tells a runner their unpaid slot was released', () => {
    const [notice] = build(
      registration({
        status: 'cancelled',
        cancelled_by: 'org1',
        payment_status: 'unpaid',
        payment_due_at: later(-30),
        cancelled_at: later(-5),
      })
    );
    assert.equal(notice.id, 'r1-released');
    assert.equal(notice.tone, 'danger');
    assert.equal(notice.title, 'Slot released');
  });

  it('says nothing when the runner cancelled, the race is over, or they registered again', () => {
    assert.deepEqual(build(registration({ status: 'cancelled', cancelled_by: 'u1', cancelled_at: later(-5) })), []);
    assert.deepEqual(
      build(registration({ status: 'cancelled', cancelled_by: 'org1', cancelled_at: later(-5) }, { start_at: local(12, 10) })),
      []
    );
    const released = registration({ status: 'cancelled', cancelled_by: 'org1', cancelled_at: later(-5) });
    const again = registration({ id: 'r2' });
    assert.deepEqual(build(released, again), []);
  });

  it('warns in red when a payment is overdue', () => {
    const [notice, ...rest] = build(registration({ payment_status: 'unpaid', payment_due_at: later(-1) }));
    assert.equal(rest.length, 0);
    assert.equal(notice.id, 'r1-payment-overdue');
    assert.equal(notice.tone, 'danger');
    assert.equal(notice.title, 'Payment overdue');
  });

  it('warns in amber when the payment is due within 48 hours', () => {
    const due = later(47);
    const [notice, ...rest] = build(registration({ payment_status: 'unpaid', payment_due_at: due }));
    assert.equal(rest.length, 0);
    assert.equal(notice.id, 'r1-payment-due');
    assert.equal(notice.tone, 'warning');
    assert.equal(notice.title, `Pay by ${formatDateTime(due)}`);
    assert.equal(build(registration({ payment_status: 'unpaid', payment_due_at: later(48) }))[0].tone, 'warning');
  });

  it('leaves later or settled payments alone', () => {
    assert.deepEqual(build(registration({ payment_status: 'unpaid', payment_due_at: later(49) })), []);
    assert.deepEqual(build(registration({ payment_status: 'paid', payment_due_at: later(-1) })), []);
    assert.deepEqual(build(registration({ payment_status: 'not_required', payment_due_at: null })), []);
    // The race is over, so the payment no longer matters.
    assert.deepEqual(
      build(registration({ payment_status: 'unpaid', payment_due_at: later(-1) }, { start_at: local(12, 10) })),
      []
    );
  });

  it('says how many days are left when the race is within 3 days', () => {
    const titles = [
      [local(12, 14, 18), 'Sunrise Run starts today'],
      [local(12, 15), 'Sunrise Run starts tomorrow'],
      [local(12, 16), 'Sunrise Run starts in 2 days'],
      [local(12, 17), 'Sunrise Run starts in 3 days'],
    ];
    for (const [start_at, title] of titles) {
      const [notice, ...rest] = build(registration({}, { start_at }));
      assert.equal(rest.length, 0, title);
      assert.equal(notice.id, 'r1-starts-soon');
      assert.equal(notice.tone, 'info');
      assert.equal(notice.title, title);
      assert.ok(notice.text.includes(formatDateTime(start_at)));
    }
  });

  it('does not announce a race that is 4 days away, started, or cancelled', () => {
    assert.deepEqual(build(registration({}, { start_at: local(12, 18) })), []);
    assert.deepEqual(build(registration({}, { start_at: local(12, 14, 8) })), []);
    assert.deepEqual(build(registration({}, { start_at: local(12, 15), status: 'cancelled' })).map((n) => n.id), [
      'r1-event-cancelled',
    ]);
    assert.deepEqual(build(registration({ status: 'cancelled', cancelled_by: 'u1' }, { start_at: local(12, 15) })), []);
  });

  it('announces published results of a race from the last 30 days', () => {
    const [notice, ...rest] = build(registration({}, { start_at: local(12, 1), results_published: true }));
    assert.equal(rest.length, 0);
    assert.equal(notice.id, 'r1-results');
    assert.equal(notice.tone, 'success');
    assert.equal(notice.title, 'Results are out for Sunrise Run');
  });

  it('skips results that are old, unpublished, or of a race the runner left', () => {
    assert.deepEqual(build(registration({}, { start_at: local(11, 10), results_published: true })), []);
    assert.deepEqual(build(registration({}, { start_at: local(12, 1), results_published: false })), []);
    assert.deepEqual(
      build(registration({ status: 'cancelled', cancelled_by: 'u1' }, { start_at: local(12, 1), results_published: true })),
      []
    );
  });

  it('sorts the most urgent first, then the soonest race', () => {
    const results = registration({ id: 'win' }, { name: 'A', start_at: local(12, 1), results_published: true });
    const soon = registration({ id: 'soon', event_id: 'e2' }, { name: 'B', start_at: local(12, 16) });
    const overdueLate = registration(
      { id: 'late', event_id: 'e3', payment_status: 'unpaid', payment_due_at: later(-1) },
      { name: 'C', start_at: local(12, 28) }
    );
    const overdueEarly = registration(
      { id: 'early', event_id: 'e4', payment_status: 'unpaid', payment_due_at: later(-2) },
      { name: 'D', start_at: local(12, 20) }
    );
    const dueSoon = registration(
      { id: 'due', event_id: 'e5', payment_status: 'unpaid', payment_due_at: later(10) },
      { name: 'E', start_at: local(12, 24) }
    );
    const notices = build(results, soon, overdueLate, dueSoon, overdueEarly);
    assert.deepEqual(kinds(notices), [
      'early-payment-overdue',
      'late-payment-overdue',
      'due-payment-due',
      'soon-starts-soon',
      'win-results',
    ]);
    assert.deepEqual(
      notices.map((notice) => notice.tone),
      ['danger', 'danger', 'warning', 'info', 'success']
    );
  });
});

describe('parseInterval and formatDuration', () => {
  it('reads Postgres intervals as seconds', () => {
    assert.equal(parseInterval('00:27:45'), 1665);
    assert.equal(parseInterval('01:02:03'), 3723);
    assert.equal(parseInterval('01:02:03.5'), 3723.5);
    assert.equal(parseInterval('1 day 02:03:04'), 93784);
    assert.equal(parseInterval('2 days 00:00:01'), 172801);
  });

  it('gives null for anything else', () => {
    for (const text of [null, undefined, '', 'abc', '27:45', '1:2:3']) {
      assert.equal(parseInterval(text), null, String(text));
    }
  });

  it('formats minutes, or hours with minutes', () => {
    assert.equal(formatDuration(1665), '27:45');
    assert.equal(formatDuration(3723), '1:02:03');
    assert.equal(formatDuration(5), '0:05');
    assert.equal(formatDuration(3600), '1:00:00');
    assert.equal(formatDuration(93784), '26:03:04');
  });

  it('cuts fractions off like the leaderboard instead of rounding', () => {
    assert.equal(formatDuration(parseInterval('00:27:45.9')), '27:45');
    assert.equal(formatDuration(parseInterval('01:02:03.5')), '1:02:03');
  });
});

describe('personalBests', () => {
  const row = (overrides) => ({
    event_id: 'e1',
    event_name: 'Marikina River Fun Run',
    start_at: '2026-11-12T22:00:00Z',
    distance_km: 5,
    category_name: '5K',
    finish_time: '00:27:45',
    rank: 3,
    ...overrides,
  });

  it('is empty without results', () => {
    assert.deepEqual(personalBests([]), []);
  });

  it('keeps the fastest time per distance, shortest distance first', () => {
    const bests = personalBests([
      row({ event_id: 'e2', event_name: 'Later Run', start_at: '2026-12-01T22:00:00Z', finish_time: '00:29:00', rank: 9 }),
      row({ event_id: 'e3', event_name: '10K Run', distance_km: '10.00', category_name: '10K', finish_time: '01:02:03', rank: 1 }),
      row(),
    ]);
    assert.equal(bests.length, 2);
    assert.deepEqual(bests[0], {
      distance_km: 5,
      seconds: 1665,
      time: '27:45',
      event_id: 'e1',
      event_name: 'Marikina River Fun Run',
      start_at: '2026-11-12T22:00:00Z',
      category_name: '5K',
      rank: 3,
    });
    assert.equal(bests[1].distance_km, 10);
    assert.equal(bests[1].time, '1:02:03');
    assert.equal(bests[1].event_name, '10K Run');
  });

  it('compares fractions of a second and lets the earlier race keep an equal time', () => {
    const faster = personalBests([row({ finish_time: '00:27:45.9' }), row({ event_id: 'e2', finish_time: '00:27:45.2' })]);
    assert.equal(faster[0].event_id, 'e2');
    const tie = personalBests([
      row({ event_id: 'late', start_at: '2026-12-01T22:00:00Z' }),
      row({ event_id: 'early', start_at: '2026-10-01T22:00:00Z' }),
    ]);
    assert.equal(tie[0].event_id, 'early');
  });

  it('ignores rows without a usable time', () => {
    assert.deepEqual(personalBests([row({ finish_time: null }), row({ finish_time: 'oops' })]), []);
  });
});

describe('matchMyResults', () => {
  const registrations = [
    { event_id: 'e1', bib_number: 7, event: { name: 'Run One', start_at: '2026-11-12T22:00:00Z' } },
    { event_id: 'e2', bib_number: 12, event: { name: 'Run Two', start_at: '2026-12-01T22:00:00Z' } },
  ];
  const board = (overrides) => ({
    event_id: 'e1',
    category_name: '5K',
    distance_km: 5,
    rank: 2,
    bib_number: 7,
    runner_name: 'Maria Cruz',
    finish_time: '00:27:45',
    result_status: 'finished',
    ...overrides,
  });

  it('matches by event and bib number and adds the event name and date', () => {
    assert.deepEqual(matchMyResults(registrations, [board()]), [
      {
        event_id: 'e1',
        event_name: 'Run One',
        start_at: '2026-11-12T22:00:00Z',
        distance_km: 5,
        category_name: '5K',
        runner_name: 'Maria Cruz',
        finish_time: '00:27:45',
        rank: 2,
      },
    ]);
  });

  it('skips the same bib in another race, other runners, and unfinished results', () => {
    const rows = matchMyResults(registrations, [
      board({ event_id: 'e2' }), // bib 7 was somebody else's in race two
      board({ bib_number: 99 }),
      board({ result_status: 'did_not_finish', finish_time: null, rank: null }),
    ]);
    assert.deepEqual(rows, []);
  });
});

describe('ordinal', () => {
  it('adds st, nd, rd, and th', () => {
    const expected = {
      1: '1st',
      2: '2nd',
      3: '3rd',
      4: '4th',
      10: '10th',
      11: '11th',
      12: '12th',
      13: '13th',
      21: '21st',
      22: '22nd',
      23: '23rd',
      101: '101st',
      111: '111th',
      112: '112th',
      113: '113th',
      121: '121st',
    };
    for (const [number, text] of Object.entries(expected)) {
      assert.equal(ordinal(Number(number)), text);
    }
  });
});
