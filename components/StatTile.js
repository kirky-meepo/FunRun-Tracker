import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow, spacing, type } from '../lib/theme';

// Stat tile: label, value, and an optional line below.
export default function StatTile({ label, value, sub }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minWidth: 120,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.card,
    gap: 2,
    ...shadow.card,
  },
  label: {
    ...type.overline,
    color: colors.textSecondary,
  },
  value: {
    ...type.title,
    color: colors.text,
  },
  sub: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
