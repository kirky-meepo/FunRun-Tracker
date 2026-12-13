import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CEBU_FILTER, isCebuPlace } from '../lib/cebu.js';

test('the search box is a Geoapify rect filter', () => {
  assert.match(CEBU_FILTER, /^rect:123\.2,9\.4,124\.6,11\.4$/);
});

test('Cebu places are kept, neighbouring provinces are removed', () => {
  assert.equal(isCebuPlace({ state: 'Cebu', formatted: 'Rizal Park, Bogo, 6010 Cebu, Philippines' }), true);
  assert.equal(isCebuPlace({ state: 'Central Visayas', formatted: 'Mactan, Lapu-Lapu, Philippines' }), true);
  assert.equal(isCebuPlace({ state: 'Negros Oriental', formatted: 'Rizal Park, Tanjay, Philippines' }), false);
  assert.equal(isCebuPlace({ state: 'Bohol', formatted: 'Plaza Rizal, Tagbilaran, Bohol, Philippines' }), false);
  assert.equal(isCebuPlace({ formatted: 'Somewhere, Siquijor, Philippines' }), false);
  assert.equal(isCebuPlace({ state: 'Leyte', formatted: 'Palompon, Leyte, Philippines' }), false);
  assert.equal(isCebuPlace({ formatted: 'Poro, Cebu, Philippines' }), true);
  assert.equal(isCebuPlace({}), true);
});
