// Maps Supabase errors to user-facing messages. Messages raised by the
// database functions are already readable and pass through unchanged.

// True when the request never reached Supabase (no internet, server down).
export function isNetworkError(error) {
  const lower = (error?.message || '').toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('network request failed') ||
    lower.includes('networkerror') ||
    lower.includes('load failed')
  );
}

export function friendlyError(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;

  const code = error.code || '';
  const message = error.message || '';
  const lower = message.toLowerCase();

  if (code === 'invalid_credentials' || lower.includes('invalid login credentials')) {
    return 'Wrong email or password.';
  }
  // Not just "already registered": register_for_event raises "You are already registered for this event."
  if (code === 'user_already_exists' || lower.includes('user already registered')) {
    return 'An account with this email already exists. Try logging in instead.';
  }
  // "Require current password when changing password" Auth setting.
  if (lower.includes('current password required')) {
    return 'Your current password is needed to change it. If you forgot it, please ask the FunRun Tracker team for help.';
  }
  if (code === 'same_password') {
    return 'The new password must be different from your current password.';
  }
  // Supabase password policy rejected the password; reasons explain why.
  if (code === 'weak_password') {
    const reasons = error.reasons || [];
    if (reasons.includes('pwned')) return 'This password has appeared in a data leak. Choose a different one.';
    if (reasons.includes('length')) return 'This password is too short. Use at least 8 characters.';
    if (reasons.includes('characters')) {
      return 'This password needs a lowercase letter, an uppercase letter, a number, and a symbol (like ! @ # ?).';
    }
    return 'Choose a stronger password: at least 8 characters with a lowercase letter, an uppercase letter, a number, and a symbol.';
  }
  if (code === 'email_address_invalid') {
    return 'That email address is not valid.';
  }
  // Forgot password (app/forgot-password.js).
  if (code === 'otp_expired' || lower.includes('token has expired or is invalid')) {
    return 'That code is wrong or has expired. Check the newest email, or send a new code.';
  }
  if (code === 'over_email_send_rate_limit') {
    // "For security purposes, you can only request this after 42 seconds."
    if (lower.includes('for security purposes')) {
      return 'A code was sent to this email a moment ago. Please wait a minute, then try again.';
    }
    // Project-wide hourly email limit.
    return 'Too many emails were sent in the last hour. Please try again later.';
  }
  // The built-in email sender only delivers to the project's team members
  // until custom SMTP is configured.
  if (code === 'email_address_not_authorized') {
    return 'We cannot send emails to this address yet. Please ask the FunRun Tracker team for help.';
  }
  if (code === 'over_request_rate_limit' || error.status === 429 || lower.includes('rate limit')) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (isNetworkError(error)) {
    return 'Cannot reach the server. Check your internet connection and try again.';
  }
  // Database rules (01_schema.sql) that the forms normally catch first.
  if (lower.includes('event_categories_unique_name')) {
    return 'Each race category in an event needs a different name.';
  }
  if (lower.includes('events_deadline_before_start')) {
    return 'The registration deadline must be on or before the race start.';
  }
  if (lower.includes('profiles_unique_contact_number')) {
    return 'This mobile number is already used by another account. Please use a different number.';
  }
  if (lower.includes('profiles_emergency_number_differs')) {
    return 'Your emergency contact needs a different phone number from yours. Please try a new phone number.';
  }
  if (lower.includes('profiles_emergency_name_differs')) {
    return 'Your emergency contact should be someone else, not you.';
  }
  if (lower.includes('profiles_contact_number_format') || lower.includes('profiles_emergency_number_format')) {
    return 'Enter a Philippine mobile number: 10 digits starting with 9, for example 917 123 4567.';
  }
  if (lower.includes('events_stations_valid')) {
    return 'Each station needs a type and a spot on the map, and an event can have at most 20 stations.';
  }
  if (lower.includes('events_finish_complete')) {
    return 'The finish line needs a name and a spot on the map.';
  }
  if (lower.includes('events_finish_ranges')) {
    return 'The finish line coordinates are not valid.';
  }
  // The forms stop typing at these limits; this covers requests that skip them
  // (profiles_, events_, events_extra_, event_categories_, and event_prizes_text_length).
  if (lower.includes('_text_length')) {
    return 'One of the texts is too long. Please shorten it and try again.';
  }
  if (lower.includes('permission denied') || lower.includes('row-level security')) {
    return 'You are not allowed to do that.';
  }
  if (lower.includes('jwt expired')) {
    return 'Your session expired. Please log in again.';
  }
  return message || 'Something went wrong. Please try again.';
}
