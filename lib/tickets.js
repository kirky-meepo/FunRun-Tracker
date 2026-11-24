// Offline tickets (TC-07): the runner's registrations are cached in
// AsyncStorage while online and cleared on log out.
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'funrun:ticket:';

// Supabase retries for ~15 s when offline; screens with a saved ticket stop
// waiting after this and show the saved copy.
export const OFFLINE_WAIT_MS = 5000;

// Resolves with the request's result, or { timedOut: true } after `ms`.
export function withTimeout(promise, ms = OFFLINE_WAIT_MS) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), ms))]);
}

export async function rememberTicket(registration) {
  try {
    await AsyncStorage.setItem(
      PREFIX + registration.id,
      JSON.stringify({ registration, savedAt: new Date().toISOString() })
    );
  } catch {
    // Storage full or blocked: the ticket still works while online.
  }
}

// { registration, savedAt } or null.
export async function savedTicket(registrationId) {
  try {
    const text = await AsyncStorage.getItem(PREFIX + registrationId);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export async function forgetTicket(registrationId) {
  try {
    await AsyncStorage.removeItem(PREFIX + registrationId);
  } catch {
    // Nothing saved, or storage blocked.
  }
}

// Every registration saved on this phone (for My runs without internet).
export async function allSavedTickets() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(PREFIX));
    const pairs = await AsyncStorage.multiGet(keys);
    return pairs.map(([, text]) => JSON.parse(text)).filter(Boolean);
  } catch {
    return [];
  }
}

export async function forgetAllTickets() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const tickets = keys.filter((key) => key.startsWith(PREFIX));
    if (tickets.length > 0) await AsyncStorage.multiRemove(tickets);
  } catch {
    // Nothing saved, or storage blocked.
  }
}
