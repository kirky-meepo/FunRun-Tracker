// Maps (FR-20): Geoapify static maps, routing, and place search, plus Google
// Maps links. Key: EXPO_PUBLIC_GEOAPIFY_KEY. Without it, staticMapUrl()
// returns null and the UI falls back to text and the Open in Maps link.
import { Linking } from 'react-native';
import { CEBU_FILTER, isCebuPlace } from './cebu';
import { colors } from './theme';

const GEOAPIFY_KEY = process.env.EXPO_PUBLIC_GEOAPIFY_KEY;

// Map look: Geoapify styles include 'osm-bright', 'osm-bright-grey',
// 'positron', 'klokantech-basic' (see https://apidocs.geoapify.com/docs/maps/map-tiles/).
const MAP_STYLE = 'osm-bright-grey';
// 15 shows the streets around the venue; higher = closer.
const MAP_ZOOM = 15;
// Geoapify only accepts lowercase hex colors.
const PIN_COLOR = colors.primary.toLowerCase();

export const hasMapKey = Boolean(GEOAPIFY_KEY);

// Pin color and letter for the start, the finish, and each station type. The
// map pictures and the legends (StationDot, VenueMap) use the same table.
export const MARKER_LOOKS = {
  start: { color: colors.primary, letter: 'S', label: 'Start' },
  finish: { color: colors.accent, letter: 'F', label: 'Finish' },
  water: { color: colors.info, letter: 'W' },
  aid: { color: colors.danger, letter: 'A' },
  kit: { color: colors.warning, letter: 'K' },
  toilet: { color: colors.textSecondary, letter: 'T' },
  parking: { color: colors.text, letter: 'P' },
};

// One marker for the map address: a pin with a letter.
function letterPin(look, latitude, longitude, size) {
  const color = encodeURIComponent(look.color.toLowerCase());
  return `lonlat:${longitude},${latitude};type:awesome;color:${color};size:${size};text:${look.letter}`;
}

// One small pin per station (the letter shows the type, never the name).
function stationPins(stations = []) {
  return stations
    .filter((station) => MARKER_LOOKS[station.type])
    .map((station) => letterPin(MARKER_LOOKS[station.type], station.latitude, station.longitude, 'small'));
}

// The finish line as { latitude, longitude }, or null when it is the start line.
export function finishPoint(event) {
  if (event.finish_latitude == null || event.finish_longitude == null) return null;
  return { latitude: Number(event.finish_latitude), longitude: Number(event.finish_longitude) };
}

// Map image URL centred on the venue with a pin. Size in points, rendered at
// 2x for sharp screens. `finish` ({ latitude, longitude }) and `stations` add
// pins; then no centre or zoom is sent, so Geoapify fits every pin.
export function staticMapUrl(latitude, longitude, { width = 640, height = 320, finish, stations } = {}) {
  if (!GEOAPIFY_KEY) return null;
  const withExtras = Boolean(finish) || (stations || []).length > 0;
  // Stations first, then the finish, then the start, so the start is drawn on top.
  const markers = withExtras
    ? [
        ...stationPins(stations),
        ...(finish ? [letterPin(MARKER_LOOKS.finish, finish.latitude, finish.longitude, 'large')] : []),
        letterPin(MARKER_LOOKS.start, latitude, longitude, 'large'),
      ]
    : [`lonlat:${longitude},${latitude};type:awesome;color:${encodeURIComponent(PIN_COLOR)};size:large`];
  const params = [
    `style=${MAP_STYLE}`,
    `width=${width}`,
    `height=${height}`,
    ...(withExtras ? [] : [`center=lonlat:${longitude},${latitude}`, `zoom=${MAP_ZOOM}`]),
    `marker=${markers.join('|')}`,
    'scaleFactor=2',
    `apiKey=${GEOAPIFY_KEY}`,
  ];
  return `https://maps.geoapify.com/v1/staticmap?${params.join('&')}`;
}

// ---------------------------------------------------------------------------
// Race routes. A route is saved on a race category (event_categories.route):
//   { waypoints: [{ name, latitude, longitude }, ...]  start, stops, finish
//     path: [[latitude, longitude], ...]              the road path to draw
//     distance_km: 5.1, loop: true }                  measured length, finish = start
// ---------------------------------------------------------------------------
const ROUTE_COLOR = colors.primary.toLowerCase();
const FINISH_COLOR = colors.accent.toLowerCase();
const MAX_SAVED_POINTS = 300; // the database allows up to 400
const MAX_DRAWN_POINTS = 120; // keeps the map picture's address short

// Keeps every n-th point (and always the last one) so the list stays short.
function thinOut(points, max) {
  if (points.length <= max) return points;
  const step = Math.ceil(points.length / max);
  return points.filter((point, index) => index % step === 0 || index === points.length - 1);
}

// Walking route through the waypoints (Geoapify Routing).
// Returns { data: { path, distanceKm }, error }.
export async function calculateRoute(waypoints) {
  if (!GEOAPIFY_KEY) return { data: null, error: { message: 'Routes need the Geoapify key in .env.' } };
  const points = waypoints.map((point) => `${point.latitude},${point.longitude}`).join('|');
  try {
    const response = await fetch(
      `https://api.geoapify.com/v1/routing?waypoints=${points}&mode=walk&apiKey=${GEOAPIFY_KEY}`
    );
    if (!response.ok) return { data: null, error: { message: 'No route was found between these places. Try other stops.' } };
    const json = await response.json();
    const feature = json.features && json.features[0];
    if (!feature) return { data: null, error: { message: 'No route was found between these places. Try other stops.' } };
    // Geoapify gives [longitude, latitude] pairs: one list per leg
    // (MultiLineString), or a single list (LineString).
    const pairs =
      feature.geometry.type === 'LineString' ? feature.geometry.coordinates : feature.geometry.coordinates.flat();
    const path = pairs.map(([longitude, latitude]) => [
      Number(latitude.toFixed(6)),
      Number(longitude.toFixed(6)),
    ]);
    return {
      data: { path: thinOut(path, MAX_SAVED_POINTS), distanceKm: Math.round(feature.properties.distance / 100) / 10 },
      error: null,
    };
  } catch {
    return { data: null, error: { message: 'Cannot reach the route service. Check your internet connection.' } };
  }
}

// Map image with the route, a start pin, and a finish flag (one pin for a
// loop), plus the event's station pins; zoomed to fit.
export function routeMapUrl(route, { width = 640, height = 320, stations } = {}) {
  if (!GEOAPIFY_KEY || !route || !route.path || route.path.length < 2) return null;
  const line = thinOut(route.path, MAX_DRAWN_POINTS)
    .map(([latitude, longitude]) => `${longitude},${latitude}`)
    .join(',');
  const start = route.waypoints[0];
  const finish = route.waypoints[route.waypoints.length - 1];
  const markers = [
    ...stationPins(stations),
    `lonlat:${start.longitude},${start.latitude};type:awesome;color:${encodeURIComponent(ROUTE_COLOR)};size:large;icon:play`,
  ];
  if (!route.loop) {
    markers.push(
      `lonlat:${finish.longitude},${finish.latitude};type:awesome;color:${encodeURIComponent(FINISH_COLOR)};size:large;icon:flag-checkered`
    );
  }
  const params = [
    `style=${MAP_STYLE}`,
    `width=${width}`,
    `height=${height}`,
    `geometry=polyline:${line};linecolor:${encodeURIComponent(ROUTE_COLOR)};linewidth:5`,
    `marker=${markers.join('|')}`,
    'scaleFactor=2',
    `apiKey=${GEOAPIFY_KEY}`,
  ];
  return `https://maps.geoapify.com/v1/staticmap?${params.join('&')}`;
}

// "Rizal Park → Roxas Boulevard → Rizal Park"
export function routeStops(route) {
  return route.waypoints.map((point) => point.name).join(' → ');
}

// Place search limited to Cebu (Geoapify autocomplete; see lib/cebu.js).
// Returns { data: [{ id, name, address, latitude, longitude }], error }.
export async function searchPlaces(text) {
  if (!GEOAPIFY_KEY) {
    return { data: [], error: { message: 'Place search needs a Geoapify key (EXPO_PUBLIC_GEOAPIFY_KEY in .env).' } };
  }
  const params = new URLSearchParams({
    text,
    filter: CEBU_FILTER,
    format: 'json',
    // Asks for extra results because the neighbouring-province ones are removed below.
    limit: '12',
    lang: 'en',
    apiKey: GEOAPIFY_KEY,
  });
  try {
    const response = await fetch(`https://api.geoapify.com/v1/geocode/autocomplete?${params.toString()}`);
    if (!response.ok) return { data: [], error: { message: 'Place search is not available right now. Try again later.' } };
    const json = await response.json();
    const places = (json.results || [])
      .filter(isCebuPlace)
      .slice(0, 6)
      .map((result) => ({
        id: result.place_id,
        name: result.name || result.address_line1,
        address: result.address_line2 || result.formatted,
        latitude: result.lat,
        longitude: result.lon,
      }));
    return { data: places, error: null };
  } catch {
    return { data: [], error: { message: 'Cannot reach the place search. Check your internet connection.' } };
  }
}

// Google Maps search link for the coordinates.
function mapsLink(latitude, longitude) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

export function openInMaps(latitude, longitude) {
  return Linking.openURL(mapsLink(latitude, longitude));
}
