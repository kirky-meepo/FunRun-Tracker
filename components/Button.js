import { useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { nativeDriver } from '../lib/animation';
import { colors, motion, radius, sizes, spacing, type } from '../lib/theme';

const VARIANTS = {
  primary: { background: colors.primary, pressed: colors.primaryStrong, text: colors.textOnBrand, border: colors.primary },
  secondary: { background: colors.primarySoft, pressed: colors.primarySoftPressed, text: colors.primaryStrong, border: colors.primarySoft },
  outline: { background: colors.surface, pressed: colors.subtle, text: colors.text, border: colors.border },
  danger: { background: colors.dangerSoft, pressed: colors.dangerSoftPressed, text: colors.danger, border: colors.dangerSoft },
  ghost: { background: 'transparent', pressed: colors.subtle, text: colors.primary, border: 'transparent' },
};

// Button: 52px tall, optional leading icon (components/icons.js), press fade,
// and a spinner while `loading`.
export default function Button({
  title,
  onPress,
  variant = 'primary',
  icon: Icon,
  loading = false,
  disabled = false,
  style,
}) {
  const opacity = useRef(new Animated.Value(1)).current;
  const look = VARIANTS[variant] || VARIANTS.primary;
  const isDisabled = disabled || loading;

  function fadeTo(value) {
    Animated.timing(opacity, {
      toValue: value,
      duration: motion.press,
      easing: Easing.out(Easing.quad),
      useNativeDriver: nativeDriver,
    }).start();
  }

  return (
    <Animated.View style={[{ opacity }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => fadeTo(0.85)}
        onPressOut={() => fadeTo(1)}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        style={({ pressed }) => [
          styles.base,
          { backgroundColor: pressed ? look.pressed : look.background, borderColor: look.border },
          isDisabled && styles.disabled,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={look.text} />
        ) : (
          <View style={styles.row}>
            {Icon ? <Icon size={sizes.iconSmall} color={look.text} /> : null}
            <Text style={[styles.label, { color: look.text }]}>{title}</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.control,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  label: {
    ...type.bodyStrong,
  },
  disabled: {
    opacity: 0.5,
  },
});
