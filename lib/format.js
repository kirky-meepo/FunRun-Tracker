// Display formats for dates (local time zone), money, distances, and bibs.

const LOCALE = 'en-PH';

// "Sun, Nov 27, 2026"
export function formatDate(iso) {
  return new Date(iso).toLocaleDateString(LOCALE, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// "5:30 AM"
export function formatTime(iso) {
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
}

// "Sun, Nov 27, 2026 · 5:30 AM"
export function formatDateTime(iso) {
  return `${formatDate(iso)} · ${formatTime(iso)}`;
}

// For the date blocks on cards: { month: 'NOV', day: '27' }
export function dateBlock(iso) {
  const date = new Date(iso);
  return {
    month: date.toLocaleDateString(LOCALE, { month: 'short' }).toUpperCase(),
    day: String(date.getDate()),
  };
}

// 0 -> "Free", 500 -> "₱500", 1250.5 -> "₱1,250.50"
export function formatMoney(amount) {
  const value = Number(amount);
  if (!value) return 'Free';
  const hasCents = value % 1 !== 0;
  return (
    '₱' +
    value.toLocaleString(LOCALE, {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}

// Totals: 0 -> "₱0", 12500 -> "₱12,500" (formatMoney says "Free" for 0).
export function formatPeso(amount) {
  return '₱' + Number(amount || 0).toLocaleString(LOCALE, { maximumFractionDigits: 2 });
}

// Fee range of an event's categories: "Free", "₱500", or "Free – ₱800".
export function formatPriceRange(categories) {
  if (!categories || categories.length === 0) return '';
  const fees = categories.map((category) => Number(category.fee));
  const lowest = Math.min(...fees);
  const highest = Math.max(...fees);
  if (lowest === highest) return formatMoney(lowest);
  return `${formatMoney(lowest)} – ${formatMoney(highest)}`;
}

// 5 -> "5 km", 21.1 -> "21.1 km"
export function formatDistance(km) {
  const value = Number(km);
  return `${Number.isInteger(value) ? value : value.toFixed(1)} km`;
}

// 5 -> "5K", 21.1 -> "21.1K" (filter chips, personal bests)
export function formatDistanceK(km) {
  return `${Number(km)}K`;
}

// 4 -> "004"
export function formatBib(number) {
  return String(number).padStart(3, '0');
}

// Slip number from the registration id: "FR-1A2B3C4D".
export function slipReference(registrationId) {
  return `FR-${registrationId.slice(0, 8).toUpperCase()}`;
}

// Calendar days from today until the date: 0 = today, 1 = tomorrow.
export function daysUntil(iso, now = Date.now()) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = new Date(iso);
  day.setHours(0, 0, 0, 0);
  return Math.round((day - today) / (24 * 60 * 60 * 1000));
}

// "Registration closes in 3 days", "... closes today", or "Registration closed".
export function deadlineText(iso) {
  if (new Date(iso).getTime() <= Date.now()) return 'Registration closed';
  const days = daysUntil(iso);
  if (days === 0) return `Registration closes today at ${formatTime(iso)}`;
  if (days === 1) return `Registration closes tomorrow at ${formatTime(iso)}`;
  return `Registration closes in ${days} days (${formatDate(iso)})`;
}

// "just now", "5 min ago", "3 h ago", "2 days ago", or the date after a week.
export function timeAgo(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return formatDate(iso);
}

// "1 runner" / "5 runners"
export function plural(count, word, many = `${word}s`) {
  return `${count} ${count === 1 ? word : many}`;
}
