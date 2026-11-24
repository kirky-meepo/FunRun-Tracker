// Segmented control with a sliding indicator (250 ms).
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { nativeDriver } from '../lib/animation';
import { colors, motion, radius, shadow, type } from '../lib/theme';

const PADDING = 4;

export default function Segmented({ options, value, onChange }) {
  const [width, setWidth] = useState(0);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const position = useRef(new Animated.Value(selectedIndex)).current;

  useEffect(() => {
    Animated.timing(position, {
      toValue: selectedIndex,
      duration: motion.tab,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
  }, [position, selectedIndex]);

  const segmentWidth = width > 0 ? (width - PADDING * 2) / options.length : 0;

  return (
    <View
      style={styles.track}
      accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          style={[
            styles.indicator,
            { width: segmentWidth, transform: [{ translateX: Animated.multiply(position, segmentWidth) }] },
          ]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={styles.segment}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.subtle,
    borderRadius: radius.md,
    padding: PADDING,
  },
  indicator: {
    position: 'absolute',
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  segment: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...type.bodyStrong,
    color: colors.textSecondary,
  },
  labelSelected: {
    color: colors.text,
  },
});
