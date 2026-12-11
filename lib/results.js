// Race results (FR-12, FR-13): organizers save, correct, and publish results
// via save_result()/publish_results(); everyone reads the ranked
// `leaderboard` view, which is empty until published (TC-09).
import { fetchAllPages, supabase } from './supabase';

export const RESULT_STATUSES = [
  { value: 'finished', label: 'Finished', short: 'Finished' },
  { value: 'did_not_finish', label: 'Did not finish', short: 'DNF' },
  { value: 'did_not_start', label: 'Did not start', short: 'DNS' },
];

export function resultLabel(status, { short = false } = {}) {
  const found = RESULT_STATUSES.find((item) => item.value === status);
  if (!found) return status;
  return short ? found.short : found.label;
}

// "27:45" -> "00:27:45", "1:02:03" -> "01:02:03"; null for invalid times.
export function parseFinishTime(text) {
  const parts = (text || '').trim().split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  if (!parts.every((part) => /^\d{1,2}$/.test(part))) return null;
  const numbers = parts.map(Number);
  const [hours, minutes, seconds] = numbers.length === 3 ? numbers : [0, ...numbers];
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  if (hours + minutes + seconds === 0) return null;
  return [hours, minutes, seconds].map((number) => String(number).padStart(2, '0')).join(':');
}

// "00:27:45" -> "27:45", "01:02:03" -> "1:02:03".
export function formatFinishTime(interval) {
  if (!interval) return '';
  const match = /^(\d+):(\d{2}):(\d{2})/.exec(interval);
  if (!match) return interval;
  const hours = Number(match[1]);
  return hours > 0 ? `${hours}:${match[2]}:${match[3]}` : `${Number(match[2])}:${match[3]}`;
}

// Organizer: every result of one event (only their own events are readable).
export async function fetchEventResults(eventId) {
  return supabase
    .from('results')
    .select('id, registration_id, finish_time, result_status, updated_at, registration:registrations!inner(event_id)')
    .eq('registration.event_id', eventId);
}

// Organizer: how many active runners and results each event has (Results tab).
export async function fetchResultCounts(eventIds) {
  if (eventIds.length === 0) return { data: {}, error: null };
  const { data, error } = await fetchAllPages((from, to) =>
    supabase
      .from('registrations')
      .select('event_id, results(id)')
      .in('event_id', eventIds)
      .eq('status', 'registered')
      .order('created_at')
      .order('id')
      .range(from, to)
  );
  if (error) return { data: null, error };
  const counts = {};
  data.forEach((row) => {
    const entry = counts[row.event_id] || { runners: 0, results: 0 };
    entry.runners += 1;
    const hasResult = Array.isArray(row.results) ? row.results.length > 0 : !!row.results;
    if (hasResult) entry.results += 1;
    counts[row.event_id] = entry;
  });
  return { data: counts, error: null };
}

// Insert or correct one result. finishTime is "HH:MM:SS" (only for finished).
export async function saveResult(eventId, bibNumber, resultStatus, finishTime) {
  return supabase.rpc('save_result', {
    p_event_id: eventId,
    p_bib_number: bibNumber,
    p_result_status: resultStatus,
    p_finish_time: resultStatus === 'finished' ? finishTime : null,
  });
}

export async function deleteResult(resultId) {
  return supabase.from('results').delete().eq('id', resultId);
}

// publish = false hides the results from runners again.
export async function publishResults(eventId, publish) {
  return supabase.rpc('publish_results', { p_event_id: eventId, p_publish: publish });
}

// Everyone: events whose results are published, latest race first.
export async function fetchPublishedResultEvents() {
  return supabase
    .from('events')
    .select('id, name, start_at, venue_name, status, results_published')
    .eq('results_published', true)
    .order('start_at', { ascending: false });
}

// Everyone: the ranked results of one event, per category.
export async function fetchLeaderboard(eventId) {
  return supabase
    .from('leaderboard')
    .select('category_id, category_name, distance_km, rank, bib_number, runner_name, finish_time, result_status, status_order')
    .eq('event_id', eventId)
    .order('distance_km', { ascending: true })
    .order('category_name', { ascending: true })
    .order('status_order', { ascending: true })
    .order('rank', { ascending: true, nullsFirst: false })
    .order('bib_number', { ascending: true });
}
