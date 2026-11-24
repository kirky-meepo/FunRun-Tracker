import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, sizes, spacing, type } from '../lib/theme';

// 36px pill used for shirt sizes and filters; selected = green.
export default function Chip({ label, selected = false, onPress, disabled = false }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.selected,
        pressed && !selected && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: sizes.chip,
    minWidth: 52,
    // Long labels truncate instead of overflowing.
    maxWidth: '100%',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  pressed: {
    backgroundColor: colors.subtle,
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    ...type.bodyStrong,
    color: colors.textSecondary,
  },
  labelSelected: {
    color: colors.primaryStrong,
  },
});
