// Raffle prizes. Everyone reads the prize_board view (winner details only after
// the draw). The organizer adds and removes prizes; draw_prize() picks the
// winner inside the database, so the app cannot steer it.
import { fetchAllPages, supabase } from './supabase';

const PRIZE_COLUMNS =
  'prize_id, event_id, name, sponsor, winner_bib, winner_name, claimed_at, redraw_count, is_mine, created_at';

// Prizes of one event in creation order.
export async function fetchPrizes(eventId) {
  return supabase
    .from('prize_board')
    .select(PRIZE_COLUMNS)
    .eq('event_id', eventId)
    .order('created_at', { ascending: true })
    .order('prize_id', { ascending: true });
}

// Runners' Prizes tab: races that are not drafts or cancelled, upcoming or from
// the last 60 days, that have prizes, newest race first, each with its prizes.
export async function fetchPrizeEvents() {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const { data: events, error } = await supabase
    .from('events')
    .select('id, name, start_at, venue_name, status')
    .in('status', ['published', 'closed', 'completed'])
    .gte('start_at', since)
    .order('start_at', { ascending: false });
  if (error) return { data: null, error };
  if (events.length === 0) return { data: [], error: null };

  const { data: prizes, error: prizeError } = await fetchAllPages((from, to) =>
    supabase
      .from('prize_board')
      .select(PRIZE_COLUMNS)
      .in('event_id', events.map((event) => event.id))
      .order('created_at', { ascending: true })
      .order('prize_id', { ascending: true })
      .range(from, to)
  );
  if (prizeError) return { data: null, error: prizeError };

  const withPrizes = events
    .map((event) => ({ ...event, prizes: prizes.filter((prize) => prize.event_id === event.id) }))
    .filter((event) => event.prizes.length > 0);
  return { data: withPrizes, error: null };
}

// One request with `quantity` identical rows, so all of them are added or none.
export async function addPrizes(eventId, name, sponsor, quantity) {
  const rows = Array.from({ length: quantity }, () => ({
    event_id: eventId,
    name,
    sponsor: sponsor || null,
  }));
  return supabase.from('event_prizes').insert(rows);
}

// The database refuses to remove a prize that already has a winner.
export async function deletePrize(prizeId) {
  return supabase.from('event_prizes').delete().eq('id', prizeId);
}

// redraw = true replaces the current winner of an already drawn prize.
export async function drawPrize(prizeId, redraw = false) {
  return supabase.rpc('draw_prize', { p_prize_id: prizeId, p_redraw: redraw });
}

export async function setPrizeClaimed(prizeId, claimed) {
  return supabase.rpc('set_prize_claimed', { p_prize_id: prizeId, p_claimed: claimed });
}
