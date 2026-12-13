// Runner registrations. Create, change, and cancel go through RPCs that check
// the deadline, slots, and duplicates in one transaction.
import { supabase } from './supabase';

// Includes the event and category so lists need one request.
const REGISTRATION_COLUMNS =
  'id, user_id, event_id, category_id, shirt_size, bib_number, ticket_token, status, payment_status, ' +
  'payment_due_at, paid_at, paid_amount, payment_reference, ' +
  'kit_claimed_at, checked_in_at, created_at, cancelled_at, cancelled_by, team_name, ' +
  'event:events(id, name, start_at, venue_name, venue_address, payment_instructions, registration_deadline, status, results_published), ' +
  'category:event_categories(id, name, distance_km, fee)';

// FR-07: every registration of the runner, including cancelled ones.
export async function fetchMyRegistrations(userId) {
  return supabase
    .from('registrations')
    .select(REGISTRATION_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
}

export async function fetchRegistration(registrationId) {
  const { data, error } = await supabase
    .from('registrations')
    .select(REGISTRATION_COLUMNS)
    .eq('id', registrationId)
    .maybeSingle();
  if (!error && !data) return { data: null, error: { message: 'This registration was not found.' } };
  return { data, error };
}

// The runner's active registration for one event, or null.
export async function fetchActiveRegistrationForEvent(userId, eventId) {
  return supabase
    .from('registrations')
    .select('id, bib_number, category_id')
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .eq('status', 'registered')
    .maybeSingle();
}

// FR-05, FR-06: assigns the bib number, or explains why not (full, deadline,
// already registered, incomplete profile). The register screen only enables
// the button once the waiver is ticked; the database refuses without it too.
export async function registerForEvent(categoryId, shirtSize, waiverAccepted) {
  return supabase.rpc('register_for_event', {
    p_category_id: categoryId,
    p_shirt_size: shirtSize,
    p_waiver_accepted: waiverAccepted === true,
  });
}

// FR-08: change category and/or shirt size before the deadline.
export async function updateRegistration(registrationId, categoryId, shirtSize) {
  return supabase.rpc('update_registration', {
    p_registration_id: registrationId,
    p_category_id: categoryId,
    p_shirt_size: shirtSize,
  });
}

// Optional team name shown to the organizer (an empty name clears it).
export async function setTeamName(registrationId, teamName) {
  return supabase.rpc('set_team_name', { p_registration_id: registrationId, p_team_name: teamName });
}

// FR-09: cancel before the deadline. The row is kept with status "cancelled".
export async function cancelRegistration(registrationId) {
  return supabase.rpc('cancel_registration', { p_registration_id: registrationId });
}
