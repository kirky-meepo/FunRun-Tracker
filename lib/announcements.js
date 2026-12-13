// Organizer announcements for an event. Runners with an active registration
// and the organizer can read them; only the organizer posts and deletes (RLS).
import { supabase } from './supabase';

export async function fetchAnnouncements(eventId) {
  return supabase
    .from('announcements')
    .select('id, body, created_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(20);
}

export async function postAnnouncement(eventId, body) {
  return supabase.from('announcements').insert({ event_id: eventId, body });
}

export async function deleteAnnouncement(id) {
  return supabase.from('announcements').delete().eq('id', id);
}
