// Raffle prizes. Everyone reads the prize_board view (winner details only after
// the draw). The organizer adds and removes prizes; draw_prize() picks the
// winner inside the database, so the app cannot steer it.
import { supabase } from './supabase';

// Prizes of one event in creation order.
export async function fetchPrizes(eventId) {
  return supabase
    .from('prize_board')
    .select('prize_id, event_id, name, sponsor, winner_bib, winner_name, claimed_at, redraw_count, is_mine, created_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: true })
    .order('prize_id', { ascending: true });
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
