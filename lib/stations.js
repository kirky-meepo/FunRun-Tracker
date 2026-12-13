// Course stations (water, first aid, ...) saved on events.stations as jsonb:
// [{ type, latitude, longitude, name? }]. Pure functions, no React.
import { LIMITS, MAX_STATIONS } from './validation.js';

export const STATION_TYPES = [
  { value: 'water', label: 'Water' },
  { value: 'aid', label: 'First aid' },
  { value: 'kit', label: 'Kit claim' },
  { value: 'toilet', label: 'Toilets' },
  { value: 'parking', label: 'Parking' },
];

export function stationLabel(type) {
  return STATION_TYPES.find((item) => item.value === type)?.label || 'Station';
}

// 14.5 or "14.5" -> 14.5; empty text, null, and words -> NaN.
function toNumber(value) {
  return typeof value === 'number' || (typeof value === 'string' && value.trim() !== '') ? Number(value) : NaN;
}

function inRange(value, limit) {
  return Number.isFinite(value) && Math.abs(value) <= limit;
}

// Returns the first problem as a sentence, or '' when the list can be saved.
export function validateStations(list) {
  if (!Array.isArray(list)) return 'The stations must be a list.';
  if (list.length > MAX_STATIONS) return `An event can have at most ${MAX_STATIONS} stations.`;
  for (const [index, station] of list.entries()) {
    const label = `Station ${index + 1}`;
    if (!STATION_TYPES.some((item) => item.value === station?.type)) return `${label} needs a type.`;
    if (!inRange(toNumber(station.latitude), 90) || !inRange(toNumber(station.longitude), 180)) {
      return `${label} needs a spot on the map (latitude -90 to 90, longitude -180 to 180).`;
    }
    if (String(station.name ?? '').trim().length > LIMITS.stationName) {
      return `${label}: the name can have at most ${LIMITS.stationName} characters.`;
    }
  }
  return '';
}

const round6 = (value) => Number(toNumber(value).toFixed(6));

// The array to save: numbers instead of text, trimmed names (a blank name is
// left out), and nothing else from the form rows.
export function cleanStations(list) {
  return list.map((station) => {
    const name = String(station.name ?? '').trim();
    return {
      type: station.type,
      latitude: round6(station.latitude),
      longitude: round6(station.longitude),
      ...(name ? { name } : null),
    };
  });
}
