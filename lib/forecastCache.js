// Last forecast shown for each event (FR-17), kept in AsyncStorage so the card
// can still show something when the weather request fails.
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'funrun:forecast:';

// The forecast is for one start time; startAt lets a changed start time
// invalidate the saved copy.
export async function saveForecast(eventId, startAt, forecast) {
  try {
    await AsyncStorage.setItem(
      PREFIX + eventId,
      JSON.stringify({ forecast, startAt, savedAt: new Date().toISOString() })
    );
  } catch {
    // Storage full or blocked: the forecast still shows while online.
  }
}

// { forecast, savedAt } or null.
export async function savedForecast(eventId, startAt) {
  try {
    const text = await AsyncStorage.getItem(PREFIX + eventId);
    const saved = text ? JSON.parse(text) : null;
    return saved && saved.startAt === startAt ? saved : null;
  } catch {
    return null;
  }
}
