// Status badges and registration rules (see the design system's badge table).

const EVENT_BADGES = {
  draft: { label: 'Draft', tone: 'neutral' },
  published: { label: 'Open', tone: 'success' },
  closed: { label: 'Closed', tone: 'info' },
  completed: { label: 'Completed', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export function eventBadge(status) {
  return EVENT_BADGES[status] || { label: status, tone: 'neutral' };
}

const PAYMENT_BADGES = {
  paid: { label: 'Paid', tone: 'success' },
  unpaid: { label: 'Unpaid', tone: 'warning' },
  not_required: { label: 'Free', tone: 'neutral' },
};

export function paymentBadge(paymentStatus) {
  return PAYMENT_BADGES[paymentStatus] || { label: paymentStatus, tone: 'neutral' };
}

// Unpaid and past its payment due date: the organizer may release the slot.
export function isPaymentOverdue(registration) {
  return (
    registration.status === 'registered' &&
    registration.payment_status === 'unpaid' &&
    !!registration.payment_due_at &&
    new Date(registration.payment_due_at).getTime() < Date.now()
  );
}

// Cancelled by the organizer (a released unpaid slot).
export function cancelledByOrganizer(registration) {
  return (
    registration.status === 'cancelled' &&
    !!registration.cancelled_by &&
    registration.cancelled_by !== registration.user_id
  );
}

// The organizer cancelled an unpaid registration whose payment was overdue
// (released), as opposed to removing the runner for another reason.
export function wasReleasedForPayment(registration) {
  return (
    cancelledByOrganizer(registration) &&
    registration.payment_status === 'unpaid' &&
    !!registration.payment_due_at &&
    // "Remove from event" before the due date is not a release.
    new Date(registration.cancelled_at).getTime() >= new Date(registration.payment_due_at).getTime()
  );
}

// All badges for a registration, most important first.
// `event` is the registration's event (needs `status`).
export function registrationBadges(registration, event) {
  if (event?.status === 'cancelled') return [{ label: 'Event cancelled', tone: 'danger' }];
  if (registration.status === 'cancelled') {
    return [{ label: wasReleasedForPayment(registration) ? 'Released by organizer' : cancelledByOrganizer(registration) ? 'Removed by organizer' : 'Cancelled', tone: 'danger' }];
  }

  const badges = [
    isPaymentOverdue(registration) ? { label: 'Payment overdue', tone: 'danger' } : paymentBadge(registration.payment_status),
  ];
  if (registration.kit_claimed_at) badges.push({ label: 'Kit claimed', tone: 'success' });
  if (registration.checked_in_at) badges.push({ label: 'Checked in', tone: 'info' });
  return badges;
}

// Can runners register for this event right now?
export function isRegistrationOpen(event) {
  return event.status === 'published' && new Date(event.registration_deadline).getTime() > Date.now();
}

// Same rules as update_registration in 04_functions.sql.
export function canEditRegistration(registration, event) {
  return (
    registration.status === 'registered' &&
    !registration.kit_claimed_at &&
    event.status === 'published' &&
    new Date(event.registration_deadline).getTime() > Date.now()
  );
}

// Same rules as cancel_registration in 04_functions.sql.
export function canCancelRegistration(registration, event) {
  return (
    registration.status === 'registered' &&
    !registration.kit_claimed_at &&
    (event.status === 'published' || event.status === 'closed') &&
    new Date(event.registration_deadline).getTime() > Date.now()
  );
}

export const SHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
