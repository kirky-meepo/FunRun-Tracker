// Overview data: the organizer's events and their registrations, summarized
// in the app (totals, attention items, upcoming races, latest registrations).
// RLS limits the query to the organizer's own data.
import { fetchMyEvents } from './events';
import { isPaymentOverdue } from './status';
import { fetchAllPages, supabase } from './supabase';

const REGISTRATION_COLUMNS =
  'id, event_id, bib_number, status, payment_status, payment_due_at, paid_at, paid_amount, kit_claimed_at, ' +
  'checked_in_at, created_at, cancelled_at, cancelled_by, user_id, ' +
  'runner:profiles!registrations_user_id_fkey(full_name), category:event_categories(name, fee)';

function sumFees(registrations) {
  return registrations.reduce((total, registration) => total + Number(registration.category?.fee || 0), 0);
}

// What the organizer recorded as received, not the category's current fee.
function sumPaid(registrations) {
  return registrations.reduce((total, registration) => total + Number(registration.paid_amount || 0), 0);
}

function isUpcoming(event) {
  return (event.status === 'published' || event.status === 'closed') && new Date(event.start_at).getTime() > Date.now();
}

// Action items, most urgent first, each linking to the screen that fixes it.
function attentionItems(events, registrationsByEvent) {
  const items = [];
  const now = Date.now();

  for (const event of events) {
    const active = (registrationsByEvent[event.id] || []).filter((r) => r.status === 'registered');
    const overdue = active.filter(isPaymentOverdue);
    const unpaid = active.filter((r) => r.payment_status === 'unpaid' && !isPaymentOverdue(r));
    const started = new Date(event.start_at).getTime() <= now;
    const deadlinePassed = new Date(event.registration_deadline).getTime() <= now;

    if (overdue.length > 0 && !started && event.status !== 'cancelled') {
      items.push({
        key: `${event.id}-overdue`,
        level: 'danger',
        text: `${overdue.length} overdue ${overdue.length === 1 ? 'payment' : 'payments'}`,
        event,
        action: 'Review',
        href: `/manage/${event.id}/participants?filter=overdue`,
      });
    }
    if (unpaid.length > 0 && !started && event.status !== 'cancelled') {
      items.push({
        key: `${event.id}-unpaid`,
        level: 'warning',
        text: `${unpaid.length} ${unpaid.length === 1 ? 'runner has' : 'runners have'} not paid yet`,
        event,
        action: 'View',
        href: `/manage/${event.id}/participants?filter=unpaid`,
      });
    }
    if ((event.status === 'published' || event.status === 'closed') && started) {
      items.push({
        key: `${event.id}-finish`,
        level: 'warning',
        text: 'Race day has passed: mark the race as finished',
        event,
        action: 'Open',
        href: `/manage/${event.id}`,
      });
    } else if (event.status === 'published' && deadlinePassed) {
      items.push({
        key: `${event.id}-close`,
        level: 'info',
        text: 'Registration deadline passed: close registration',
        event,
        action: 'Open',
        href: `/manage/${event.id}`,
      });
    }
    if (event.status === 'completed' && !event.results_published) {
      items.push({
        key: `${event.id}-results`,
        level: 'info',
        text: 'Results are not published yet',
        event,
        action: 'Results',
        href: `/manage/${event.id}/results`,
      });
    }
    if (event.status === 'draft') {
      items.push({
        key: `${event.id}-draft`,
        level: 'neutral',
        text: 'Still a draft: runners cannot see it',
        event,
        action: 'Open',
        href: `/manage/${event.id}`,
      });
    }
    if (event.status === 'published' && !deadlinePassed) {
      for (const category of event.categories) {
        if (category.slots_left > 0 && category.slots_left / category.slot_limit <= 0.1) {
          items.push({
            key: `${event.id}-${category.category_id}-full`,
            level: 'info',
            text: `${category.name} is almost full (${category.slots_left} left)`,
            event,
            action: 'Open',
            href: `/manage/${event.id}`,
          });
        }
      }
    }
  }

  const order = { danger: 0, warning: 1, info: 2, neutral: 3 };
  return items.sort((a, b) => order[a.level] - order[b.level]);
}

function summarize(events, registrations) {
  const registrationsByEvent = {};
  for (const registration of registrations) {
    if (!registrationsByEvent[registration.event_id]) registrationsByEvent[registration.event_id] = [];
    registrationsByEvent[registration.event_id].push(registration);
  }
  const eventById = Object.fromEntries(events.map((event) => [event.id, event]));

  // Money counts active registrations of events that were not cancelled.
  const counted = registrations.filter(
    (r) => r.status === 'registered' && eventById[r.event_id]?.status !== 'cancelled'
  );
  const paid = counted.filter((r) => r.payment_status === 'paid');
  const unpaid = counted.filter((r) => r.payment_status === 'unpaid');

  const upcoming = events
    .filter(isUpcoming)
    .sort((a, b) => new Date(a.start_at) - new Date(b.start_at))
    .map((event) => {
      const active = (registrationsByEvent[event.id] || []).filter((r) => r.status === 'registered');
      return {
        event,
        registered: active.length,
        slotLimit: event.categories.reduce((total, category) => total + category.slot_limit, 0),
        unpaid: active.filter((r) => r.payment_status === 'unpaid').length,
        collected: sumPaid(active.filter((r) => r.payment_status === 'paid')),
      };
    });

  const upcomingIds = new Set(upcoming.map((item) => item.event.id));
  const upcomingActive = counted.filter((r) => upcomingIds.has(r.event_id));

  return {
    stats: {
      upcomingRaces: upcoming.length,
      drafts: events.filter((event) => event.status === 'draft').length,
      registered: upcomingActive.length,
      slotLimit: upcoming.reduce((total, item) => total + item.slotLimit, 0),
      collected: sumPaid(paid),
      pendingAmount: sumFees(unpaid),
      unpaidCount: unpaid.length,
      kitsClaimed: upcomingActive.filter((r) => r.kit_claimed_at).length,
      kitsToClaim: upcomingActive.filter((r) => r.payment_status !== 'unpaid').length,
    },
    attention: attentionItems(events, registrationsByEvent),
    upcoming,
    recent: registrations
      .filter((registration) => eventById[registration.event_id]?.status !== 'cancelled')
      .slice(0, 8)
      .map((registration) => ({ ...registration, event: eventById[registration.event_id] })),
    eventCount: events.length,
  };
}

export async function fetchOrganizerOverview(organizerId) {
  const { data: events, error } = await fetchMyEvents(organizerId);
  if (error) return { data: null, error };

  let registrations = [];
  if (events.length > 0) {
    const eventIds = events.map((event) => event.id);
    const result = await fetchAllPages((from, to) =>
      supabase
        .from('registrations')
        .select(REGISTRATION_COLUMNS)
        .in('event_id', eventIds)
        .order('created_at')
        .order('id')
        .range(from, to)
    );
    if (result.error) return { data: null, error: result.error };
    // Newest first: "recent" shows the first rows.
    registrations = result.data.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  return { data: summarize(events, registrations), error: null };
}
