// Waitlist for full categories. Nothing is reserved: when a slot opens the
// runner sees it here and whoever registers first gets it (04_functions.sql).
import { supabase } from './supabase';

// The signed-in runner's entries for races that still take registrations:
// { category_id, event_id, event_name, category_name, queue_position, waiting, slots_left }.
export async function fetchMyWaitlist() {
  return supabase.rpc('my_waitlist');
}

export async function joinWaitlist(categoryId) {
  return supabase.rpc('join_waitlist', { p_category_id: categoryId });
}

export async function leaveWaitlist(categoryId) {
  return supabase.rpc('leave_waitlist', { p_category_id: categoryId });
}
