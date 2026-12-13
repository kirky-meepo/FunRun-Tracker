// Personal bests and the finish certificate. Plain code with no app imports,
// so Node can load it for tests; the database calls are in results.js.

// Postgres interval text -> seconds: "00:27:45", "01:02:03.5", "1 day 02:03:04".
// null when the text is not an interval.
export function parseInterval(text) {
  const match = /^(?:(\d+) days? )?(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec((text || '').trim());
  if (!match) return null;
  const [, days, hours, minutes, seconds] = match;
  return Number(days || 0) * 86400 + Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

// 1665 -> "27:45", 3723 -> "1:02:03". Fractions are cut off, not rounded, like
// the leaderboard.
export function formatDuration(seconds) {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = String(Math.floor((whole % 3600) / 60)).padStart(2, '0');
  const rest = String(whole % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${minutes}:${rest}` : `${Number(minutes)}:${rest}`;
}

// 1 -> "1st", 2 -> "2nd", 11 -> "11th", 21 -> "21st", 111 -> "111th"
export function ordinal(number) {
  const lastTwo = number % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[number % 10] || 'th';
  return `${number}${suffix}`;
}

// The runner's own finished results: leaderboard rows whose event and bib
// belong to one of their registrations (registrations carry `event`).
export function matchMyResults(registrations, boardRows) {
  const rows = [];
  for (const row of boardRows) {
    if (row.result_status !== 'finished') continue;
    const registration = registrations.find(
      (item) => item.event_id === row.event_id && item.bib_number === row.bib_number
    );
    if (!registration) continue;
    rows.push({
      event_id: row.event_id,
      event_name: registration.event.name,
      start_at: registration.event.start_at,
      distance_km: row.distance_km,
      category_name: row.category_name,
      runner_name: row.runner_name,
      finish_time: row.finish_time,
      rank: row.rank,
    });
  }
  return rows;
}

// The fastest finish per distance, shortest distance first. On equal times
// the earlier race keeps the record.
export function personalBests(rows) {
  const best = new Map();
  for (const row of rows) {
    const seconds = parseInterval(row.finish_time);
    if (seconds === null) continue;
    const distance = Number(row.distance_km);
    const current = best.get(distance);
    const faster =
      !current ||
      seconds < current.seconds ||
      (seconds === current.seconds && Date.parse(row.start_at) < Date.parse(current.start_at));
    if (faster) {
      best.set(distance, {
        distance_km: distance,
        seconds,
        time: formatDuration(seconds),
        event_id: row.event_id,
        event_name: row.event_name,
        start_at: row.start_at,
        category_name: row.category_name,
        rank: row.rank,
      });
    }
  }
  return [...best.values()].sort((a, b) => a.distance_km - b.distance_km);
}
