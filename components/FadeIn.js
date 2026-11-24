import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { nativeDriver, useReduceMotion } from '../lib/animation';
import { motion } from '../lib/theme';

// Fades and slightly lifts its content on mount; `delay` staggers blocks.
// Fade only when "reduce motion" is on.
export default function FadeIn({ children, delay = 0, style }) {
  const progress = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: motion.enter,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
  }, [progress, delay]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [reduceMotion ? 0 : 10, 0],
  });

  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
