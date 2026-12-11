// Category picker (registration): one card per category with distance, fee,
// and slots left. Full categories explain why they cannot be picked.
// categories: rows from the category_slots view. lockedIds: categories that
// cannot be picked (a paid runner's different-fee categories).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDistance, formatMoney, plural } from '../lib/format';
import { colors, radius, spacing, type } from '../lib/theme';
import Badge from './Badge';

export default function CategoryPicker({
  categories,
  value,
  onChange,
  onFullPress,
  currentCategoryId,
  lockedIds = [],
}) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {categories.map((category) => {
        const selected = category.category_id === value;
        // When editing, the runner's own current category always counts as available.
        const full = category.slots_left <= 0 && category.category_id !== currentCategoryId;
        const locked = lockedIds.includes(category.category_id);
        const blocked = full || locked;

        return (
          <Pressable
            key={category.category_id}
            onPress={() => {
              if (full) onFullPress?.(category);
              else if (!locked) onChange(category.category_id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled: blocked }}
            accessibilityLabel={`${category.name}, ${formatDistance(category.distance_km)}, ${formatMoney(category.fee)}`}
            style={({ pressed }) => [
              styles.card,
              selected && styles.cardSelected,
              blocked && styles.cardFull,
              pressed && !selected && !blocked && styles.cardPressed,
            ]}
          >
            <View style={[styles.radio, selected && styles.radioSelected]}>
              {selected ? <View style={styles.radioDot} /> : null}
            </View>
            <View style={styles.text}>
              <Text style={[styles.name, blocked && styles.muted]}>
                {category.name} · {formatDistance(category.distance_km)}
              </Text>
              <Text style={styles.meta}>
                {full ? 'No slots left' : locked ? 'Different fee' : `${plural(category.slots_left, 'slot')} left`}
              </Text>
            </View>
            {full ? (
              <Badge label="Full" tone="danger" />
            ) : (
              <Text style={[styles.fee, selected && styles.feeSelected]}>{formatMoney(category.fee)}</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  cardPressed: {
    backgroundColor: colors.subtle,
  },
  cardFull: {
    backgroundColor: colors.canvas,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.textTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: colors.primary,
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...type.bodyStrong,
    color: colors.text,
  },
  muted: {
    color: colors.textSecondary,
  },
  meta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  fee: {
    ...type.bodyStrong,
    color: colors.text,
  },
  feeSelected: {
    color: colors.primaryStrong,
  },
});
