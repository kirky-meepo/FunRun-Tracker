// Event card: venue map, date block, name, venue and time, distances, price
// range, and slots left. Lifts on hover (web).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDistance, formatPriceRange, formatTime } from '../lib/format';
import { eventBadge } from '../lib/status';
import { colors, radius, shadow, spacing, type } from '../lib/theme';
import Badge from './Badge';
import DateBlock from './DateBlock';
import { Clock, MapPin } from './icons';
import InfoRow from './InfoRow';
import MapImage from './MapImage';
import SlotsBar from './SlotsBar';

export default function EventCard({ event, onPress, showStatus = false }) {
  const categories = event.categories || [];
  const slotLimit = categories.reduce((sum, category) => sum + category.slot_limit, 0);
  const slotsLeft = categories.reduce((sum, category) => sum + Math.max(0, category.slots_left), 0);
  const status = eventBadge(event.status);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={event.name}
      style={({ hovered, pressed }) => [styles.card, (hovered || pressed) && styles.cardRaised]}
    >
      <MapImage
        latitude={event.latitude}
        longitude={event.longitude}
        height={110}
        imageSize={{ width: 600, height: 220 }}
        label={event.venue_name}
      />

      <View style={styles.top}>
        <DateBlock iso={event.start_at} />
        <View style={styles.titleArea}>
          <Text style={styles.name} numberOfLines={2}>
            {event.name}
          </Text>
          {showStatus ? <Badge label={status.label} tone={status.tone} /> : null}
        </View>
      </View>

      <View style={styles.rows}>
        <InfoRow compact icon={MapPin} text={event.venue_name} />
        <InfoRow compact icon={Clock} text={`Starts ${formatTime(event.start_at)}`} />
      </View>

      {categories.length > 0 ? (
        <View style={styles.badges}>
          {categories.map((category) => (
            <Badge key={category.category_id} label={`${category.name} · ${formatDistance(category.distance_km)}`} />
          ))}
        </View>
      ) : null}

      <View style={styles.footer}>
        <Text style={styles.price}>{formatPriceRange(categories) || 'No categories yet'}</Text>
        {slotLimit > 0 ? <SlotsBar slotsLeft={slotsLeft} slotLimit={slotLimit} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.card,
    gap: spacing.md,
    ...shadow.card,
  },
  cardRaised: {
    ...shadow.raised,
  },
  top: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  titleArea: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    ...type.heading,
    color: colors.text,
  },
  rows: {
    gap: spacing.xs,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  footer: {
    gap: spacing.sm,
    marginTop: 'auto',
  },
  price: {
    ...type.bodyStrong,
    color: colors.text,
  },
});
