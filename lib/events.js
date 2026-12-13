// Events and race categories. Every function returns { data, error }.
// Permissions are enforced by the database (RLS, grants, triggers).
import { supabase } from './supabase';

const EVENT_COLUMNS =
  'id, organizer_id, name, description, start_at, venue_name, venue_address, ' +
  'latitude, longitude, finish_name, finish_address, finish_latitude, finish_longitude, stations, ' +
  'payment_instructions, race_day_info, registration_deadline, status, results_published';

// Slot counts come from the category_slots view (no runner details).
async function fetchCategories(eventIds) {
  if (eventIds.length === 0) return { data: [], error: null };
  return supabase
    .from('category_slots')
    .select('category_id, event_id, name, distance_km, fee, slot_limit, active_registrations, slots_left')
    .in('event_id', eventIds)
    .order('distance_km', { ascending: true });
}

// Adds a `categories` list to each event.
async function withCategories(events) {
  const { data: categories, error } = await fetchCategories(events.map((event) => event.id));
  if (error) return { data: null, error };
  const result = events.map((event) => ({
    ...event,
    categories: categories.filter((category) => category.event_id === event.id),
  }));
  return { data: result, error: null };
}

// Runner feed (FR-03): published events that have not started yet, soonest first.
export async function fetchOpenEvents() {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('status', 'published')
    .gt('start_at', new Date().toISOString())
    .order('start_at', { ascending: true });
  if (error) return { data: null, error };
  return withCategories(data);
}

// One event with its categories (FR-04).
export async function fetchEvent(eventId) {
  const { data, error } = await supabase.from('events').select(EVENT_COLUMNS).eq('id', eventId).maybeSingle();
  if (error) return { data: null, error };
  if (!data) return { data: null, error: { message: 'This event was not found.' } };
  const { data: list, error: categoryError } = await withCategories([data]);
  if (categoryError) return { data: null, error: categoryError };

  // Routes are not in the slots view, so they are read from event_categories.
  const { data: routes, error: routeError } = await supabase
    .from('event_categories')
    .select('id, route')
    .eq('event_id', eventId);
  if (routeError) return { data: null, error: routeError };
  const event = list[0];
  event.categories = event.categories.map((category) => ({
    ...category,
    route: routes.find((row) => row.id === category.category_id)?.route || null,
  }));
  return { data: event, error: null };
}

// Saves (or, with null, removes) the race route of one category.
export async function saveCategoryRoute(categoryId, route) {
  return supabase.from('event_categories').update({ route }).eq('id', categoryId);
}

// The organizer's own events, every status, newest race first.
export async function fetchMyEvents(organizerId) {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('organizer_id', organizerId)
    .order('start_at', { ascending: false });
  if (error) return { data: null, error };
  return withCategories(data);
}

// Editable columns only; organizer_id, status, and results_published are set
// by the database.
function eventRow(fields) {
  return {
    name: fields.name,
    description: fields.description,
    start_at: fields.start_at,
    venue_name: fields.venue_name,
    venue_address: fields.venue_address,
    latitude: fields.latitude,
    longitude: fields.longitude,
    finish_name: fields.finish_name,
    finish_address: fields.finish_address,
    finish_latitude: fields.finish_latitude,
    finish_longitude: fields.finish_longitude,
    stations: fields.stations,
    payment_instructions: fields.payment_instructions,
    race_day_info: fields.race_day_info,
    registration_deadline: fields.registration_deadline,
  };
}

// New events always start as drafts.
async function createEvent(fields) {
  return supabase.from('events').insert(eventRow(fields)).select(EVENT_COLUMNS).single();
}

async function updateEvent(eventId, fields) {
  return supabase.from('events').update(eventRow(fields)).eq('id', eventId).select(EVENT_COLUMNS).single();
}

// Status change; allowed transitions are enforced by check_event_update.
export async function setEventStatus(eventId, status) {
  return supabase.from('events').update({ status }).eq('id', eventId).select(EVENT_COLUMNS).single();
}

// Only drafts can be deleted (check_event_delete trigger).
export async function deleteEvent(eventId) {
  return supabase.from('events').delete().eq('id', eventId);
}

function categoryRow(fields) {
  return {
    name: fields.name,
    distance_km: fields.distance_km,
    slot_limit: fields.slot_limit,
    fee: fields.fee,
  };
}

async function addCategory(eventId, fields) {
  return supabase.from('event_categories').insert({ event_id: eventId, ...categoryRow(fields) });
}

async function updateCategory(categoryId, fields) {
  return supabase.from('event_categories').update(categoryRow(fields)).eq('id', categoryId);
}

async function deleteCategory(categoryId) {
  return supabase.from('event_categories').delete().eq('id', categoryId);
}

// Saves the event, then its categories (deletions first so names can be
// reused). Category failures are collected in `problems`.
//   eventId: null for a new event
//   categories: [{ category_id (null if new), name, distance_km, slot_limit, fee, changed }]
export async function saveEvent({ eventId, fields, categories, removedCategoryIds }) {
  const { data: event, error } = eventId ? await updateEvent(eventId, fields) : await createEvent(fields);
  if (error) return { data: null, error, problems: [] };

  const problems = [];
  for (const categoryId of removedCategoryIds) {
    const { error: removeError } = await deleteCategory(categoryId);
    if (removeError) problems.push(removeError.message);
  }
  for (const category of categories) {
    if (category.category_id && !category.changed) continue;
    const { error: categoryError } = category.category_id
      ? await updateCategory(category.category_id, category)
      : await addCategory(event.id, category);
    if (categoryError) problems.push(`${category.name}: ${categoryError.message}`);
  }
  return { data: event, error: null, problems };
}
