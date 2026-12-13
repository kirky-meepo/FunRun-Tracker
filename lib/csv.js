// Participant list as CSV (the fallback when there is no signal on race day).
// Plain code with no app imports besides small helpers, so Node can load it for
// tests; saving or sharing the file is in exportCsv.js. Imports keep ".js"
// because plain Node needs the extension.
import { formatBib } from './format.js';
import { displayPhone } from './phone.js';
import { paymentBadge } from './status.js';

const COLUMNS = [
  'Bib',
  'Name',
  'Category',
  'Shirt',
  'Team',
  'Payment',
  'Paid amount',
  'Receipt reference',
  'Kit claimed',
  'Checked in',
  'Mobile',
];

// Every field is quoted. A leading = + - @ tab or CR would run as a formula in
// a spreadsheet, so those cells start with an apostrophe.
function csvCell(value) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

// Active registrations only, in the given order. The BOM makes Excel read the
// file as UTF-8 (names with accents). No ticket token, no emergency contact.
export function participantsCsv(participants) {
  const rows = participants
    .filter((p) => p.status === 'registered')
    .map((p) => [
      formatBib(p.bib_number),
      p.runner?.full_name,
      p.category?.name,
      p.shirt_size,
      p.team_name,
      paymentBadge(p.payment_status).label,
      p.paid_amount,
      p.payment_reference,
      p.kit_claimed_at ? 'Yes' : 'No',
      p.checked_in_at ? 'Yes' : 'No',
      displayPhone(p.runner?.contact_number),
    ]);
  const lines = [COLUMNS, ...rows].map((row) => row.map(csvCell).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

// "participants-rizal-park-run-2026-12-11.csv" (today's date, local time).
export function csvFilename(eventName, now = new Date()) {
  const slug =
    String(eventName || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'event';
  const two = (number) => String(number).padStart(2, '0');
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  return `participants-${slug}-${day}.csv`;
}
