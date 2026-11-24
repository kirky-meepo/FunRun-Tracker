// My runs row: date block, event name, category and bib, status badge.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatBib } from '../lib/format';
import { registrationBadges } from '../lib/status';
import { colors, radius, shadow, sizes, spacing, type } from '../lib/theme';
import Badge from './Badge';
import DateBlock from './DateBlock';
import { ChevronRight } from './icons';

export default function RegistrationRow({ registration, onPress }) {
  const { event, category } = registration;
  const badge = registrationBadges(registration, event)[0];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${event.name}, ${category.name}, bib ${formatBib(registration.bib_number)}, ${badge.label}`}
      style={({ hovered, pressed }) => [styles.row, (hovered || pressed) && styles.rowRaised]}
    >
      <DateBlock iso={event.start_at} tone="brand" size={52} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {event.name}
        </Text>
        <Text style={styles.meta}>
          {category.name} · Bib {formatBib(registration.bib_number)}
        </Text>
        <Badge label={badge.label} tone={badge.tone} />
      </View>
      <ChevronRight size={sizes.iconSmall} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  rowRaised: {
    ...shadow.raised,
  },
  text: {
    flex: 1,
    gap: 4,
  },
  name: {
    ...type.bodyStrong,
    color: colors.text,
  },
  meta: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
