// Search and filters of the runners' events feed. Plain code with no app
// imports, so Node can load it for tests.

// Distinct category distances (km) of the events, shortest first.
export function distanceOptions(events) {
  const all = events.flatMap((event) => (event.categories || []).map((category) => Number(category.distance_km)));
  return [...new Set(all)].sort((a, b) => a - b);
}

export function hasFreeCategory(events) {
  return events.some((event) => (event.categories || []).some((category) => Number(category.fee) === 0));
}

// query: part of the name or venue (any case); distance: km or null for all;
// freeOnly: only events with a free category. With both set, one category has
// to be that distance and free.
export function filterEvents(events, { query = '', distance = null, freeOnly = false } = {}) {
  const text = query.trim().toLowerCase();
  return events.filter((event) => {
    if (text && ![event.name, event.venue_name].some((value) => (value || '').toLowerCase().includes(text))) {
      return false;
    }
    if (distance === null && !freeOnly) return true;
    return (event.categories || []).some(
      (category) =>
        (distance === null || Number(category.distance_km) === distance) &&
        (!freeOnly || Number(category.fee) === 0)
    );
  });
}
