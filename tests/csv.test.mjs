// Unit tests for lib/csv.js (no database): `npm run test:unit`.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { csvFilename, participantsCsv } from '../lib/csv.js';

function participant(overrides = {}) {
  return {
    id: '1a2b3c4d-0000-0000-0000-000000000000',
    status: 'registered',
    bib_number: 4,
    shirt_size: 'M',
    team_name: 'Team Cruz',
    payment_status: 'paid',
    paid_amount: 300,
    payment_reference: 'OR-1001',
    kit_claimed_at: null,
    checked_in_at: '2026-12-01T01:00:00Z',
    ticket_token: 'secret-ticket-token',
    runner: {
      full_name: 'Maria Cruz',
      contact_number: '+639171234567',
      emergency_contact_name: 'Pedro Cruz',
      emergency_contact_number: '+639998887777',
    },
    category: { name: '5K' },
    ...overrides,
  };
}

describe('participantsCsv', () => {
  it('starts with a BOM, quotes every field, and ends lines with CRLF', () => {
    const text = participantsCsv([participant()]);
    assert.equal(text[0], '﻿');
    const lines = text.slice(1).split('\r\n');
    assert.equal(lines.length, 3); // header, one row, empty after the last CRLF
    assert.equal(
      lines[0],
      '"Bib","Name","Category","Shirt","Team","Payment","Paid amount","Receipt reference","Kit claimed","Checked in","Mobile"'
    );
    assert.equal(lines[1], '"004","Maria Cruz","5K","M","Team Cruz","Paid","300","OR-1001","No","Yes","0917 123 4567"');
    assert.ok(!text.replace(/\r\n/g, '').includes('\n'), 'no bare line feeds');
  });

  it('doubles quotes and keeps commas inside one field', () => {
    const text = participantsCsv([participant({ runner: { full_name: 'Dela Cruz, "Jun" Jr.' } })]);
    assert.ok(text.includes('"Dela Cruz, ""Jun"" Jr."'));
  });

  it('puts an apostrophe before cells that start like a formula', () => {
    for (const start of ['=', '+', '-', '@', '\t', '\r']) {
      const text = participantsCsv([participant({ payment_reference: `${start}1+1` })]);
      assert.ok(text.includes(`"'${start}1+1"`), `guard for ${JSON.stringify(start)}`);
    }
  });

  it('lists only active registrations', () => {
    const text = participantsCsv([
      participant({ bib_number: 1 }),
      participant({ bib_number: 2, status: 'cancelled' }),
    ]);
    assert.ok(text.includes('"001"'));
    assert.ok(!text.includes('"002"'));
  });

  it('shows the mobile as typed on screen and leaves out private data', () => {
    const text = participantsCsv([participant()]);
    assert.ok(text.includes('0917 123 4567'));
    for (const secret of ['+63', 'secret-ticket-token', '999', 'Pedro']) {
      assert.ok(!text.includes(secret), `the file should not contain ${secret}`);
    }
  });

  it('gives empty cells for missing values', () => {
    const text = participantsCsv([
      participant({ payment_status: 'not_required', paid_amount: null, payment_reference: null }),
    ]);
    assert.ok(text.includes('"Free","","","No","Yes"'));
  });
});

describe('csvFilename', () => {
  it('uses a slug of the event name and the local date', () => {
    const now = new Date(2026, 11, 5, 9, 30);
    assert.equal(csvFilename('Rizal Park Sunrise Run!', now), 'participants-rizal-park-sunrise-run-2026-12-05.csv');
    assert.equal(csvFilename('Café 5K -- Fun Run', now), 'participants-cafe-5k-fun-run-2026-12-05.csv');
    assert.equal(csvFilename('???', now), 'participants-event-2026-12-05.csv');
  });
});
