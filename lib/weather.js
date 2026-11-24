// Weather forecast (FR-17): the Open-Meteo hourly forecast (no API key) for the
// hour closest to the race start. No app imports, so Node can load it for tests.
//
// fetchForecast() resolves to one of:
//   { status: 'ok', temperature, rainChance, label, icon, tip }
//   { status: 'too_far', availableFrom }   race is beyond the forecast range
//   { status: 'past' }                     race has already started
//   { status: 'error' }                    request failed or took too long

const API_URL = 'https://api.open-meteo.com/v1/forecast';
const HOURLY = 'temperature_2m,precipitation_probability,weather_code';
const FORECAST_DAYS = 16; // the most Open-Meteo gives
const REQUEST_TIMEOUT_MS = 8000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// WMO weather code -> [label, icon key]. Icon keys are used by WeatherCard.
const CONDITIONS = {
  0: ['Clear sky', 'sun'],
  1: ['Mainly clear', 'sun'],
  2: ['Partly cloudy', 'cloud-sun'],
  3: ['Overcast', 'cloud'],
  45: ['Fog', 'fog'],
  48: ['Freezing fog', 'fog'],
  51: ['Light drizzle', 'drizzle'],
  53: ['Drizzle', 'drizzle'],
  55: ['Heavy drizzle', 'drizzle'],
  56: ['Freezing drizzle', 'drizzle'],
  57: ['Heavy freezing drizzle', 'drizzle'],
  61: ['Light rain', 'rain'],
  63: ['Rain', 'rain'],
  65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'rain'],
  67: ['Heavy freezing rain', 'rain'],
  71: ['Light snow', 'snow'],
  73: ['Snow', 'snow'],
  75: ['Heavy snow', 'snow'],
  77: ['Snow grains', 'snow'],
  80: ['Light rain showers', 'rain'],
  81: ['Rain showers', 'rain'],
  82: ['Heavy rain showers', 'rain'],
  85: ['Snow showers', 'snow'],
  86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'],
  96: ['Thunderstorm with hail', 'storm'],
  99: ['Thunderstorm with heavy hail', 'storm'],
};

export function describeWeather(code) {
  const [label, icon] = CONDITIONS[code] || ['Unknown conditions', 'cloud'];
  return { label, icon };
}

// Short reminder for runners, from the temperature (C) and chance of rain (%).
export function hydrationTip(temperature, rainChance) {
  const tips = [];
  if (temperature >= 30) tips.push('It will be hot, so drink water before and during the run.');
  if (rainChance >= 50) tips.push('Rain is likely, so bring a light rain jacket.');
  if (tips.length === 0) tips.push('Drink water before the run and sip along the way.');
  return tips.join(' ');
}

// Whether an event gets a forecast card: not cancelled, race not started yet.
export function showsWeather(event) {
  return event.status !== 'cancelled' && new Date(event.start_at).getTime() > Date.now();
}

// Index of the hourly time (UTC, like "2026-12-01T21:00") closest to the start,
// or -1 when none is within an hour.
function nearestHour(times, startMs) {
  let best = -1;
  let bestGap = HOUR_MS;
  times.forEach((time, index) => {
    const gap = Math.abs(Date.parse(`${time}:00Z`) - startMs);
    if (gap <= bestGap) {
      best = index;
      bestGap = gap;
    }
  });
  return best;
}

// startAt: the event's start_at (ISO string). `now` and `timeoutMs` exist for tests.
export async function fetchForecast(latitude, longitude, startAt, { now = Date.now(), timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const startMs = new Date(startAt).getTime();
  if (Number.isNaN(startMs)) return { status: 'error' };
  if (startMs < now) return { status: 'past' };

  // The forecast covers 16 whole UTC days starting today. Past that, no call.
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  if (startMs >= today + FORECAST_DAYS * DAY_MS) {
    const raceDay = Math.floor(startMs / DAY_MS) * DAY_MS;
    return { status: 'too_far', availableFrom: new Date(raceDay - (FORECAST_DAYS - 1) * DAY_MS).toISOString() };
  }

  const params = new URLSearchParams({
    latitude,
    longitude,
    hourly: HOURLY,
    timezone: 'GMT', // hourly times come back in UTC, like start_at
    forecast_days: FORECAST_DAYS,
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_URL}?${params}`, { signal: controller.signal });
    if (!response.ok) return { status: 'error' };
    const { hourly } = await response.json();
    const index = nearestHour(hourly.time, startMs);
    const temperature = hourly.temperature_2m[index];
    const rainChance = hourly.precipitation_probability[index];
    const code = hourly.weather_code[index];
    if (index < 0 || [temperature, rainChance, code].some((value) => typeof value !== 'number')) {
      return { status: 'error' };
    }
    return {
      status: 'ok',
      temperature: Math.round(temperature),
      rainChance: Math.round(rainChance),
      ...describeWeather(code),
      tip: hydrationTip(temperature, rainChance),
    };
  } catch {
    return { status: 'error' };
  } finally {
    clearTimeout(timer);
  }
}
