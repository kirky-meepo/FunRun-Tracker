// Philippine mobile numbers: typed as 10 digits after "+63", stored as
// "+639171234567", shown as "0917 123 4567". Pasted formats are normalized.

// Whatever was typed or pasted -> up to 10 digits, without the leading 0 or 63.
export function phoneDigits(text) {
  let digits = String(text || '').replace(/\D/g, '');
  if (digits.startsWith('63') && digits.length > 10) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

// "9171234567" -> "917 123 4567" (while typing, too)
export function formatPhoneDigits(digits) {
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 10)].filter(Boolean).join(' ');
}

// A Philippine mobile number: 10 digits after +63, starting with 9.
export function isValidMobile(digits) {
  return /^9\d{9}$/.test(digits);
}

// "9171234567" -> "+639171234567" (what is saved), or null when empty.
export function toStoredPhone(digits) {
  return digits ? `+63${digits}` : null;
}

// Saved number -> "0917 123 4567" for showing on screen.
export function displayPhone(stored) {
  const digits = phoneDigits(stored);
  if (!isValidMobile(digits)) return stored || '';
  return `0${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

export const PHONE_HINT = '10 digits after +63, starting with 9. Example: 917 123 4567';
