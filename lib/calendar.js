// "Add to calendar" link for Google Calendar. Plain code with no app imports,
// so Node can load it for tests.
const SITE = 'https://funruntracker.expo.app';
const HOUR = 60 * 60 * 1000;

// 2026-11-12T22:00:00.000Z -> "20261112T220000Z"
function calendarDate(milliseconds) {
  return new Date(milliseconds).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function googleCalendarUrl(event) {
  const start = new Date(event.start_at).getTime();
  // shortcut: events have no end time, so the entry lasts 3 hours; add an end
  // time to the event if races need exact lengths.
  const end = start + 3 * HOUR;
  const details = [event.description, `${SITE}/event/${event.id}`].filter(Boolean).join('\n\n');
  const location = [event.venue_name, event.venue_address].filter(Boolean).join(', ');

  return (
    'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    `&text=${encodeURIComponent(event.name)}` +
    // The slash between the two dates stays as it is.
    `&dates=${calendarDate(start)}/${calendarDate(end)}` +
    `&details=${encodeURIComponent(details)}` +
    `&location=${encodeURIComponent(location)}`
  );
}
