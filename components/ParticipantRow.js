// Participant list row: initials, name, bib/category/shirt, status badge.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatBib } from '../lib/format';
import { registrationBadges } from '../lib/status';
import { colors, radius, sizes, spacing, type } from '../lib/theme';
import Badge from './Badge';
import { ChevronRight } from './icons';

export function initials(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (parts[0][0] + last).toUpperCase();
}

export default function ParticipantRow({ participant, onPress }) {
  const name = participant.runner?.full_name || 'Runner';
  const badge = registrationBadges(participant)[0];
  const cancelled = participant.status === 'cancelled';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, bib ${formatBib(participant.bib_number)}, ${badge.label}`}
      style={({ hovered, pressed }) => [styles.row, (hovered || pressed) && styles.rowHover]}
    >
      <View style={[styles.avatar, cancelled && styles.avatarMuted]}>
        <Text style={[styles.avatarText, cancelled && styles.muted]}>{initials(name)}</Text>
      </View>
      <View style={styles.text}>
        <Text style={[styles.name, cancelled && styles.muted]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.meta}>
          Bib {formatBib(participant.bib_number)} · {participant.category?.name} · {participant.shirt_size}
          {participant.team_name ? ` · ${participant.team_name}` : ''}
        </Text>
      </View>
      <Badge label={badge.label} tone={badge.tone} style={styles.badge} />
      <ChevronRight size={sizes.iconSmall} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderRadius: radius.lg,
  },
  rowHover: {
    backgroundColor: colors.subtle,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMuted: {
    backgroundColor: colors.subtle,
  },
  avatarText: {
    ...type.small,
    color: colors.primaryStrong,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...type.bodyStrong,
    color: colors.text,
  },
  meta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  muted: {
    color: colors.textTertiary,
  },
  badge: {
    alignSelf: 'center',
  },
});
