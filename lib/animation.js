import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Native driver on phones only (not available on the web).
export const nativeDriver = Platform.OS !== 'web';

// True when the system "reduce motion" setting is on (slides become fades).
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduce(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduce;
}
