// Accounts tab data: list_accounts() (organizers only) returns every account
// with its last log-in from auth.users and its registrations in the caller's
// events. The email is included only for the caller's own participants.
// No phone numbers or emergency contacts.
import { supabase } from './supabase';

export async function fetchAccounts() {
  return supabase.rpc('list_accounts');
}
