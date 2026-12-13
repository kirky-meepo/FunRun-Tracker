// Unit tests for lib/stations.js (no database): `npm run test:unit`.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanStations, STATION_TYPES, stationLabel, validateStations } from '../lib/stations.js';
import { LIMITS, MAX_STATIONS } from '../lib/validation.js';

const water = { type: 'water', latitude: 14.5826, longitude: 120.9787, name: 'Km 2' };

describe('validateStations', () => {
  it('accepts an empty list and a valid list', () => {
    assert.equal(validateStations([]), '');
    assert.equal(validateStations([water, { type: 'parking', latitude: '14.6', longitude: '121' }]), '');
  });

  it('accepts exactly the maximum and refuses one more', () => {
    assert.equal(validateStations(Array.from({ length: MAX_STATIONS }, () => water)), '');
    assert.match(validateStations(Array.from({ length: MAX_STATIONS + 1 }, () => water)), /at most 20 stations/);
  });

  it('refuses an unknown or missing type and says which station', () => {
    assert.match(validateStations([water, { ...water, type: 'bar' }]), /^Station 2 needs a type/);
    assert.match(validateStations([{ latitude: 1, longitude: 1 }]), /^Station 1 needs a type/);
  });

  it('refuses coordinates that are missing, not numbers, or out of range', () => {
    const bad = [
      { latitude: 91, longitude: 120 },
      { latitude: -90.5, longitude: 120 },
      { latitude: 14, longitude: 181 },
      { latitude: NaN, longitude: 120 },
      { latitude: 'north', longitude: 120 },
      { latitude: '', longitude: 120 },
      { latitude: null, longitude: 120 },
      { latitude: 14 },
    ];
    for (const spot of bad) {
      assert.match(validateStations([{ type: 'aid', ...spot }]), /needs a spot on the map/, JSON.stringify(spot));
    }
  });

  it('refuses a name that is too long after trimming, and allows one at the limit', () => {
    assert.equal(validateStations([{ ...water, name: `  ${'x'.repeat(LIMITS.stationName)}  ` }]), '');
    assert.match(validateStations([{ ...water, name: 'x'.repeat(LIMITS.stationName + 1) }]), /name can have at most 40/);
  });
});

describe('cleanStations', () => {
  it('trims names, turns text into numbers, rounds to 6 decimals, and drops form-only fields', () => {
    const result = cleanStations([
      { key: 'new-1', type: 'water', latitude: '14.58260049', longitude: ' 120.9787 ', name: '  Km 2  ' },
    ]);
    assert.deepEqual(result, [{ type: 'water', latitude: 14.5826, longitude: 120.9787, name: 'Km 2' }]);
    assert.equal(typeof result[0].latitude, 'number');
  });

  it('keeps a station with a blank name but leaves the name key out', () => {
    const result = cleanStations([
      { type: 'toilet', latitude: 1, longitude: 2, name: '   ' },
      { type: 'kit', latitude: 3, longitude: 4 },
      { type: 'aid', latitude: 5, longitude: 6, name: null },
    ]);
    assert.equal(result.length, 3);
    for (const station of result) assert.equal('name' in station, false);
  });
});

describe('station types', () => {
  it('has a label for every type and a fallback for unknown ones', () => {
    assert.deepEqual(
      STATION_TYPES.map((item) => item.value),
      ['water', 'aid', 'kit', 'toilet', 'parking']
    );
    assert.equal(stationLabel('aid'), 'First aid');
    assert.equal(stationLabel('nope'), 'Station');
  });
});
