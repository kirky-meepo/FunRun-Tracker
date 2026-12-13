// In-app notices for My runs, built from the runner's registrations. Plain
// code, so Node can load it for tests; `now` is a parameter for the same reason.
import { daysUntil, formatDateTime } from './format.js';
import { cancelledByOrganizer, wasReleasedForPayment } from './status.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// Most urgent first.
const TONE_ORDER = { danger: 0, warning: 1, info: 2, success: 3 };

function startsText(name, days) {
  if (days === 0) return `${name} starts today`;
  if (days === 1) return `${name} starts tomorrow`;
  return `${name} starts in ${days} days`;
}

function noticesFor(registration, now, activeEvents) {
  const event = registration.event;
  if (!event) return [];
  const start = new Date(event.start_at).getTime();
  const upcoming = start > now;
  const active = registration.status === 'registered';
  const cancelled = event.status === 'cancelled';
  const notices = [];
  const add = (kind, tone, title, text) =>
    notices.push({ id: `${registration.id}-${kind}`, tone, title, text, registrationId: registration.id });

  if (upcoming && cancelled && active) {
    add('event-cancelled', 'danger', 'Event cancelled', `${event.name} was cancelled by the organizer.`);
  }

  // A runner who registered again after a release already has a new ticket.
  if (upcoming && !cancelled && cancelledByOrganizer(registration) && !activeEvents.has(registration.event_id)) {
    if (wasReleasedForPayment(registration)) {
      add('released', 'danger', 'Slot released', `The organizer released your unpaid slot in ${event.name}.`);
    } else {
      add('removed', 'danger', 'Removed from event', `The organizer removed you from ${event.name}.`);
    }
  }

  if (upcoming && !cancelled && active && registration.payment_status === 'unpaid' && registration.payment_due_at) {
    const due = new Date(registration.payment_due_at).getTime();
    if (due < now) {
      add(
        'payment-overdue',
        'danger',
        'Payment overdue',
        `Your payment for ${event.name} was due ${formatDateTime(due)}. Pay the organizer or your slot may be released.`
      );
    } else if (due - now <= 48 * HOUR) {
      add('payment-due', 'warning', `Pay by ${formatDateTime(due)}`, `Your slot in ${event.name} is held until then.`);
    }
  }

  if (upcoming && !cancelled && active && event.status !== 'completed') {
    const days = daysUntil(event.start_at, now);
    if (days <= 3) {
      add('starts-soon', 'info', startsText(event.name, days), `${formatDateTime(event.start_at)}. Bring your QR ticket.`);
    }
  }

  if (!upcoming && active && event.results_published && now - start <= 30 * DAY) {
    add('results', 'success', `Results are out for ${event.name}`, 'See your time and place on the leaderboard.');
  }

  return notices;
}

// [{ id, tone: 'info' | 'warning' | 'danger' | 'success', title, text,
// registrationId }], most urgent first, then the soonest race first.
export function buildNotices(registrations, now = Date.now()) {
  const activeEvents = new Set(
    registrations.filter((registration) => registration.status === 'registered').map((registration) => registration.event_id)
  );
  return registrations
    .flatMap((registration) =>
      noticesFor(registration, now, activeEvents).map((notice) => ({
        notice,
        start: new Date(registration.event.start_at).getTime(),
      }))
    )
    .sort((a, b) => TONE_ORDER[a.notice.tone] - TONE_ORDER[b.notice.tone] || a.start - b.start)
    .map(({ notice }) => notice);
}
