// Client-side form validation.
import { isValidMobile, phoneDigits } from './phone.js';

const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_HINT = `At least ${MIN_PASSWORD_LENGTH} characters with a lowercase letter, an uppercase letter, a number, and a symbol (like ! @ # ?).`;

// Symbol set used by Supabase's password policy (lowercase, uppercase, digits,
// symbols); keep in sync with the Auth setting.
const SYMBOL = /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/;

// "a lowercase letter, a number, and a symbol"
function listOf(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')}${items.length > 2 ? ',' : ''} and ${items[items.length - 1]}`;
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// Passwords people guess first. Anything containing one of these is refused.
const COMMON_PASSWORDS = ['password', 'qwerty', 'asdfgh', 'letmein', 'iloveyou', 'welcome', 'admin', 'funrun', 'abc123'];
// Keyboard runs: "12345678", "abcdefgh", "87654321"...
const RUNS = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

function hasLongRun(text) {
  for (const run of RUNS) {
    for (const sequence of [run, [...run].reverse().join('')]) {
      for (let start = 0; start + 5 <= sequence.length; start += 1) {
        if (text.includes(sequence.slice(start, start + 5))) return true;
      }
    }
  }
  return false;
}

// Validates a new password; returns a one-sentence problem or null.
export function passwordProblem(password, email = '') {
  const lower = password.toLowerCase();
  const emailName = email.trim().toLowerCase().split('@')[0];

  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  const missing = [];
  if (!/[a-z]/.test(password)) missing.push('a lowercase letter');
  if (!/[A-Z]/.test(password)) missing.push('an uppercase letter');
  if (!/[0-9]/.test(password)) missing.push('a number');
  if (!SYMBOL.test(password)) missing.push('a symbol (like ! @ # ?)');
  if (missing.length) return `Add ${listOf(missing)}.`;
  // The same character or chunk over and over: "aaaaaaa1", "123123123", "ab12ab12".
  if (/^(.+?)\1+$/.test(lower)) return 'Do not repeat the same pattern (like 123123123).';
  if (new Set(lower).size < 4) return 'Use more different characters.';
  if (COMMON_PASSWORDS.some((word) => lower.includes(word))) return 'This password is too easy to guess.';
  if (hasLongRun(lower)) return 'Avoid runs like 12345 or abcde.';
  if (emailName.length >= 3 && lower.includes(emailName)) return 'Do not use your email in your password.';
  return null;
}

function filled(value) {
  return (value || '').trim() !== '';
}

function sameName(a, b) {
  const clean = (name) => (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return clean(a) !== '' && clean(a) === clean(b);
}

const PHONE_ERROR = 'Enter a Philippine mobile number: 10 digits starting with 9, for example 917 123 4567.';

// Validates contact details (digits from phoneDigits()). requireAll: true when
// registering. Returns { field: message } for each problem.
export function validateContactDetails(
  { fullName, contactDigits, emergencyName, emergencyDigits },
  { requireAll = false } = {}
) {
  const errors = {};

  if (!filled(fullName)) errors.fullName = 'Enter your full name.';

  if (!contactDigits) {
    if (requireAll) errors.contactNumber = 'Enter your mobile number.';
  } else if (!isValidMobile(contactDigits)) {
    errors.contactNumber = PHONE_ERROR;
  }

  // The emergency contact's name and number go together.
  const hasEmergencyName = filled(emergencyName);
  if (!hasEmergencyName && (requireAll || emergencyDigits)) {
    errors.emergencyName = "Enter your emergency contact's name.";
  } else if (hasEmergencyName && sameName(emergencyName, fullName)) {
    errors.emergencyName = 'Your emergency contact should be someone else, not you.';
  }

  if (!emergencyDigits) {
    if (requireAll || hasEmergencyName) errors.emergencyNumber = "Enter your emergency contact's mobile number.";
  } else if (!isValidMobile(emergencyDigits)) {
    errors.emergencyNumber = PHONE_ERROR;
  } else if (emergencyDigits === contactDigits) {
    errors.emergencyNumber =
      'This is the same as your own number. Your emergency contact needs a different phone number. Please try a new phone number.';
  }

  return errors;
}

// Complete = name, valid mobile number, and a different emergency contact
// (also checked by register_for_event()).
export function isProfileComplete(profile) {
  if (!profile) return false;
  const errors = validateContactDetails(
    {
      fullName: profile.full_name,
      contactDigits: phoneDigits(profile.contact_number),
      emergencyName: profile.emergency_contact_name,
      emergencyDigits: phoneDigits(profile.emergency_contact_number),
    },
    { requireAll: true }
  );
  return Object.keys(errors).length === 0;
}

// Longest text each field accepts. The same limits are check constraints in
// supabase/01_schema.sql, so they hold even when the app is bypassed.
export const LIMITS = {
  personName: 100,
  eventName: 120,
  description: 2000,
  venueName: 120,
  venueAddress: 250,
  finishName: 120,
  finishAddress: 250,
  paymentInstructions: 500,
  raceDayInfo: 1000,
  stationName: 40,
  teamName: 40,
  categoryName: 40,
  prizeName: 80,
  prizeSponsor: 80,
};

// Most course stations (water, first aid, ...) one event can have.
export const MAX_STATIONS = 20;
