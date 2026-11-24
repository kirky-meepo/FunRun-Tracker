// Animated success check (spring); static when "reduce motion" is on.
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { nativeDriver, useReduceMotion } from '../lib/animation';
import { colors } from '../lib/theme';
import { Check } from './icons';

export default function SuccessCheck({ size = 72 }) {
  const reduceMotion = useReduceMotion();
  const scale = useRef(new Animated.Value(reduceMotion ? 1 : 0.4)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 80,
      useNativeDriver: nativeDriver,
    }).start();
  }, [scale]);

  return (
    <Animated.View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, transform: [{ scale }] },
      ]}
    >
      <Check size={size * 0.5} color={colors.textOnBrand} strokeWidth={2.4} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
