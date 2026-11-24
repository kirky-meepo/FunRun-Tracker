// One-time message for the next focused screen: setFlash() in a form,
// useFlash() on the screen it returns to.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

let pending = null;

// type: 'success', 'warning', 'error', or 'info' (Notice types).
export function setFlash(text, type = 'success') {
  pending = { text, type };
}

export function useFlash() {
  const [flash, setFlashState] = useState(null);
  useFocusEffect(
    useCallback(() => {
      if (pending) {
        setFlashState(pending);
        pending = null;
      }
    }, [])
  );
  return flash;
}
