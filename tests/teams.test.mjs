// Unit tests for lib/teams.js (no database): `npm run test:unit`.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { teamForQuery, teamKey } from '../lib/teams.js';

const run = (team, extra = {}) => ({
  status: 'registered',
  payment_status: 'unpaid',
  team_name: team,
  category: { fee: 300 },
  ...extra,
});

describe('teams', () => {
  it('ignores case and extra spaces in a team name', () => {
    assert.equal(teamKey('  Team   Cruz '), 'team cruz');
    assert.equal(teamKey(null), '');
  });

  it('finds the unpaid members and what they owe', () => {
    const list = [
      run('Team Cruz'),
      run('team  cruz', { payment_status: 'paid' }),
      run('Team Cruz', { category: { fee: 500 } }),
      run('Team Cruz', { status: 'cancelled' }),
      run('Other Team'),
      run(null),
    ];
    const team = teamForQuery(list, ' team cruz ');
    assert.equal(team.members.length, 3);
    assert.equal(team.unpaid.length, 2);
    assert.equal(team.unpaidTotal, 800);
    assert.equal(team.name, 'Team Cruz');
  });

  it('returns null for an empty or unknown team', () => {
    assert.equal(teamForQuery([run('Team Cruz')], ''), null);
    assert.equal(teamForQuery([run('Team Cruz')], 'cru'), null);
  });
});
