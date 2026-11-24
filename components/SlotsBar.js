import { StyleSheet, Text, View } from 'react-native';
import { plural } from '../lib/format';
import { colors, radius, spacing, type } from '../lib/theme';

// Slots-left text and fill bar; peach below 20% left, rose when full.
export default function SlotsBar({ slotsLeft, slotLimit, showText = true }) {
  const taken = Math.max(0, slotLimit - slotsLeft);
  const share = slotLimit > 0 ? Math.min(1, taken / slotLimit) : 1;
  const full = slotsLeft <= 0;
  const almostFull = !full && slotsLeft / slotLimit < 0.2;
  const barColor = full ? colors.danger : almostFull ? colors.accent : colors.primary;

  return (
    <View style={styles.wrap}>
      {showText ? (
        <Text style={[styles.text, full && styles.fullText]}>
          {full ? 'Full' : `${plural(slotsLeft, 'slot')} left of ${slotLimit}`}
        </Text>
      ) : null}
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: barColor }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
  },
  text: {
    ...type.caption,
    color: colors.textSecondary,
  },
  fullText: {
    color: colors.danger,
  },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.subtle,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
});
