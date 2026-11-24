// Loads screen data on focus and exposes loading, error, and pull-to-refresh
// state. `load` returns { data, error } and must be wrapped in useCallback.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

export function useLoader(load) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(async () => {
    const { data, error } = await load();
    // Keep the previous data when a reload fails.
    setState((previous) => ({
      data: error ? previous.data : data,
      error: error || null,
      loading: false,
    }));
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  async function refresh() {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }

  return { ...state, refreshing, refresh, reload };
}
