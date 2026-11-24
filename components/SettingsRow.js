import { ChevronRight } from './icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, type } from '../lib/theme';

// Settings row: icon tile, label, chevron. tone 'danger' for destructive rows.
export default function SettingsRow({ icon: Icon, label, onPress, tone = 'default', disabled = false }) {
  const danger = tone === 'danger';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <View style={[styles.tile, danger && styles.tileDanger]}>
        <Icon size={sizes.iconSmall} color={danger ? colors.danger : colors.primaryStrong} />
      </View>
      <Text style={[styles.label, danger && styles.labelDanger]}>{label}</Text>
      <ChevronRight size={sizes.iconSmall} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderRadius: radius.lg,
  },
  pressed: {
    backgroundColor: colors.subtle,
  },
  disabled: {
    opacity: 0.5,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileDanger: {
    backgroundColor: colors.dangerSoft,
  },
  label: {
    flex: 1,
    ...type.bodyStrong,
    color: colors.text,
  },
  labelDanger: {
    color: colors.danger,
  },
});
