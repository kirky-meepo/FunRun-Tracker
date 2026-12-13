// Organizer registrations: participant list (FR-11), payments (FR-14), and
// releasing overdue unpaid slots. Changes go through ownership-checked RPCs.
import { fetchAllPages, supabase } from './supabase';

// registrations has several profile foreign keys; name the runner's one.
const PARTICIPANT_COLUMNS =
  'id, user_id, category_id, shirt_size, bib_number, ticket_token, status, payment_status, ' +
  'payment_due_at, paid_at, paid_amount, payment_reference, kit_claimed_at, checked_in_at, created_at, ' +
  'cancelled_at, cancelled_by, team_name, waiver_accepted_at, ' +
  'runner:profiles!registrations_user_id_fkey(full_name, contact_number, emergency_contact_name, emergency_contact_number), ' +
  'category:event_categories(id, name, distance_km, fee)';

// Every registration of the event, including cancelled ones, by bib number.
// A bib is unique within an event and never changes, so it is a safe paging key.
export async function fetchParticipants(eventId) {
  return fetchAllPages((from, to) =>
    supabase
      .from('registrations')
      .select(PARTICIPANT_COLUMNS)
      .eq('event_id', eventId)
      .order('bib_number', { ascending: true })
      .order('id')
      .range(from, to)
  );
}

export async function fetchParticipant(registrationId) {
  const { data, error } = await supabase
    .from('registrations')
    .select(`${PARTICIPANT_COLUMNS}, event:events(id, name, start_at, status, registration_deadline)`)
    .eq('id', registrationId)
    .maybeSingle();
  if (!error && !data) return { data: null, error: { message: 'This participant was not found.' } };
  return { data, error };
}

// Paid (with an optional official receipt / GCash reference) or unpaid again.
// expectedCategoryId: the category whose fee the organizer saw; the database
// refuses "paid" if the runner has switched category since.
export async function setPaymentStatus(registrationId, paymentStatus, reference, expectedCategoryId) {
  return supabase.rpc('set_payment_status', {
    p_registration_id: registrationId,
    p_payment_status: paymentStatus,
    p_reference: reference || null,
    ...(expectedCategoryId ? { p_expected_category_id: expectedCategoryId } : {}),
  });
}

// Cancels one registration whose payment is overdue, freeing the slot.
export async function releaseUnpaidRegistration(registrationId) {
  return supabase.rpc('release_unpaid_registration', { p_registration_id: registrationId });
}

// Removes one registration from the organizer's event before the race.
export async function organizerCancelRegistration(registrationId) {
  return supabase.rpc('organizer_cancel_registration', { p_registration_id: registrationId });
}

// Releases every overdue unpaid registration of the event; returns how many.
export async function releaseOverdueRegistrations(eventId) {
  return supabase.rpc('release_overdue_registrations', { p_event_id: eventId });
}
