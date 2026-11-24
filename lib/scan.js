// Kit claiming and check-in (FR-16, FR-19) via scan_ticket(), which rejects
// foreign, unpaid, cancelled, and already-scanned tickets (TC-08, TC-13, TC-14).
import { supabase } from './supabase';

export const SCAN_MODES = [
  { value: 'kit_claim', label: 'Kit claim' },
  { value: 'check_in', label: 'Race-day check-in' },
];

// Ticket QR codes contain only the ticket token (a UUID).
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isTicketToken(text) {
  return TOKEN.test((text || '').trim());
}

// Returns { data: { registration_id, bib_number, runner_name, category_name,
// shirt_size, kit_claimed_at, checked_in_at }, error }.
export async function scanTicket(token, mode) {
  return supabase.rpc('scan_ticket', { p_ticket_token: token.trim(), p_mode: mode });
}
