// Supabase client. URL and publishable key come from .env (EXPO_PUBLIC_
// variables are bundled into the app). Never use the service_role key here.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Supabase keys are missing. Copy .env.example to .env, fill in ' +
      'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart "npx expo start".'
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    // Persists the session (AsyncStorage on phones, localStorage on the web).
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

const PAGE_SIZE = 1000;

// One request returns at most 1000 rows, so long lists are read page by page.
// buildQuery(from, to) must return a fresh query that ends with .range(from, to)
// and is ordered by a unique stable key, so rows cannot repeat or vanish
// between pages. Stops at the first error.
export async function fetchAllPages(buildQuery) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...data);
    if (data.length < PAGE_SIZE) return { data: rows, error: null };
  }
}

// Phones: refresh tokens only while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
