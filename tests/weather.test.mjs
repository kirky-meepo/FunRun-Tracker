// Unit tests for lib/weather.js (no network): `npm run test:unit`.
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { describeWeather, fetchForecast, hydrationTip, showsWeather } from '../lib/weather.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.parse('2026-11-24T10:00:00Z');
const FIRST_HOUR = Date.parse('2026-11-24T00:00:00Z');
const realFetch = globalThis.fetch;

// 16 days of hourly data from today 00:00 UTC, like the API. The temperature
// is the hour number, so a test can tell which hour was picked.
function apiAnswer({ rain = 20, code = 2 } = {}) {
  const time = [];
  const temperature_2m = [];
  for (let hour = 0; hour < 16 * 24; hour++) {
    time.push(new Date(FIRST_HOUR + hour * HOUR).toISOString().slice(0, 16));
    temperature_2m.push(hour);
  }
  return {
    hourly: {
      time,
      temperature_2m,
      precipitation_probability: time.map(() => rain),
      weather_code: time.map(() => code),
    },
  };
}

// Replaces fetch; returns the list of requested URLs.
function stubFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(url);
    return handler(url, options);
  };
  return calls;
}

const answers = (body) => async () => ({ ok: true, json: async () => body });
const forecastAt = (iso, options) => fetchForecast(14.5826, 120.9787, iso, { now: NOW, ...options });

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('fetchForecast', () => {
  it('asks for hourly values in UTC and picks the hour closest to the start', async () => {
    const calls = stubFetch(answers(apiAnswer({ rain: 35, code: 61 })));
    // Nov 27 at 05:40 UTC: the closest hour is 06:00, which is hour 78 of the data.
    const result = await forecastAt('2026-11-27T05:40:00Z');

    const url = new URL(calls[0]);
    assert.equal(url.origin + url.pathname, 'https://api.open-meteo.com/v1/forecast');
    assert.equal(url.searchParams.get('timezone'), 'GMT');
    assert.equal(url.searchParams.get('hourly'), 'temperature_2m,precipitation_probability,weather_code');
    assert.equal(url.searchParams.get('latitude'), '14.5826');
    assert.equal(url.searchParams.get('longitude'), '120.9787');

    assert.equal(result.status, 'ok');
    assert.equal(result.temperature, 3 * 24 + 6);
    assert.equal(result.rainChance, 35);
    assert.equal(result.label, 'Light rain');
    assert.equal(result.icon, 'rain');
    assert.equal(typeof result.tip, 'string');
  });

  it('uses the hour entry, not an average', async () => {
    stubFetch(answers(apiAnswer()));
    assert.equal((await forecastAt('2026-11-25T05:00:00Z')).temperature, 29);
    assert.equal((await forecastAt('2026-11-25T05:29:00Z')).temperature, 29);
    assert.equal((await forecastAt('2026-11-25T05:31:00Z')).temperature, 30);
  });

  it('still calls the API on the last forecast day', async () => {
    const calls = stubFetch(answers(apiAnswer()));
    const result = await forecastAt('2026-12-09T23:00:00Z');
    assert.equal(calls.length, 1);
    assert.equal(result.status, 'ok');
    assert.equal(result.temperature, 15 * 24 + 23);
  });

  it('returns too_far without calling the API when the race is past the forecast range', async () => {
    const calls = stubFetch(answers(apiAnswer()));
    const result = await forecastAt('2026-12-14T05:30:00Z'); // 20 days ahead
    assert.equal(calls.length, 0);
    assert.equal(result.status, 'too_far');
    // Race day Dec 14 is inside the 16-day window from Nov 29 on.
    assert.equal(result.availableFrom, '2026-11-29T00:00:00.000Z');
  });

  it('switches to too_far at the first moment the data does not cover', async () => {
    const calls = stubFetch(answers(apiAnswer()));
    assert.equal((await forecastAt('2026-12-10T00:00:00Z')).status, 'too_far');
    assert.equal(calls.length, 0);
  });

  it('returns past without calling the API when the race has started', async () => {
    const calls = stubFetch(answers(apiAnswer()));
    const result = await forecastAt('2026-11-24T09:00:00Z');
    assert.equal(calls.length, 0);
    assert.deepEqual(result, { status: 'past' });
  });

  it('returns error when the request fails', async () => {
    stubFetch(async () => {
      throw new TypeError('Network request failed');
    });
    assert.deepEqual(await forecastAt('2026-11-27T05:30:00Z'), { status: 'error' });
  });

  it('returns error for a bad status, a bad body, or missing values', async () => {
    stubFetch(async () => ({ ok: false, json: async () => ({}) }));
    assert.equal((await forecastAt('2026-11-27T05:30:00Z')).status, 'error');

    stubFetch(async () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    }));
    assert.equal((await forecastAt('2026-11-27T05:30:00Z')).status, 'error');

    stubFetch(answers({ reason: 'no hourly data' }));
    assert.equal((await forecastAt('2026-11-27T05:30:00Z')).status, 'error');

    const body = apiAnswer();
    body.hourly.temperature_2m = body.hourly.temperature_2m.map(() => null);
    stubFetch(answers(body));
    assert.equal((await forecastAt('2026-11-27T05:30:00Z')).status, 'error');
  });

  it('returns error when there is no hourly entry near the start', async () => {
    const body = apiAnswer();
    body.hourly.time = body.hourly.time.slice(0, 24); // only today
    stubFetch(answers(body));
    assert.equal((await forecastAt('2026-11-27T05:30:00Z')).status, 'error');
  });

  it('returns error when there is no answer in time', async () => {
    stubFetch(
      (url, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        })
    );
    assert.deepEqual(await forecastAt('2026-11-27T05:30:00Z', { timeoutMs: 20 }), { status: 'error' });
  });
});

describe('describeWeather', () => {
  it('maps WMO codes to a label and an icon key', () => {
    assert.deepEqual(describeWeather(0), { label: 'Clear sky', icon: 'sun' });
    assert.deepEqual(describeWeather(1), { label: 'Mainly clear', icon: 'sun' });
    assert.deepEqual(describeWeather(2), { label: 'Partly cloudy', icon: 'cloud-sun' });
    assert.deepEqual(describeWeather(3), { label: 'Overcast', icon: 'cloud' });
    assert.deepEqual(describeWeather(45), { label: 'Fog', icon: 'fog' });
    assert.deepEqual(describeWeather(53), { label: 'Drizzle', icon: 'drizzle' });
    assert.deepEqual(describeWeather(63), { label: 'Rain', icon: 'rain' });
    assert.deepEqual(describeWeather(81), { label: 'Rain showers', icon: 'rain' });
    assert.deepEqual(describeWeather(73), { label: 'Snow', icon: 'snow' });
    assert.deepEqual(describeWeather(95), { label: 'Thunderstorm', icon: 'storm' });
    assert.deepEqual(describeWeather(99), { label: 'Thunderstorm with heavy hail', icon: 'storm' });
  });

  it('falls back for a code it does not know', () => {
    assert.deepEqual(describeWeather(123), { label: 'Unknown conditions', icon: 'cloud' });
  });
});

describe('hydrationTip', () => {
  it('tells runners to drink water when it is 30 C or more', () => {
    assert.match(hydrationTip(30, 10), /drink water before and during/);
    assert.doesNotMatch(hydrationTip(29, 10), /before and during/);
  });

  it('suggests a rain jacket when rain is 50% or more likely', () => {
    assert.match(hydrationTip(26, 50), /rain jacket/);
    assert.doesNotMatch(hydrationTip(26, 49), /rain jacket/);
  });

  it('gives both reminders when it is hot and rainy, and a general tip otherwise', () => {
    const both = hydrationTip(32, 80);
    assert.match(both, /drink water/);
    assert.match(both, /rain jacket/);
    assert.match(hydrationTip(25, 10), /Drink water before the run/);
  });
});

describe('showsWeather', () => {
  const future = new Date(Date.now() + 3 * DAY).toISOString();
  const past = new Date(Date.now() - DAY).toISOString();

  it('hides the card for cancelled events and for races that already started', () => {
    assert.equal(showsWeather({ status: 'published', start_at: future }), true);
    assert.equal(showsWeather({ status: 'cancelled', start_at: future }), false);
    assert.equal(showsWeather({ status: 'published', start_at: past }), false);
  });
});
