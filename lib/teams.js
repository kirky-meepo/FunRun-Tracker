// Teams for the organizer's participant list: runners who typed the same team
// name on their registration. Plain code, so Node can test it.

// "  Team   Cruz " and "team cruz" are the same team.
export function teamKey(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

// The active registrations whose team name equals the search text, with the
// unpaid ones and what they owe; null when the text is not a team name.
export function teamForQuery(participants, query) {
  const key = teamKey(query);
  if (!key) return null;
  const members = participants.filter((p) => p.status === 'registered' && teamKey(p.team_name) === key);
  if (members.length === 0) return null;
  const unpaid = members.filter((p) => p.payment_status === 'unpaid');
  const unpaidTotal = unpaid.reduce((sum, p) => sum + Number(p.category?.fee || 0), 0);
  return { name: members[0].team_name, members, unpaid, unpaidTotal };
}
