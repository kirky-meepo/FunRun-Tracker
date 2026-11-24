// "Map of the event" card: the venue pin, or a route per category with its
// length and stops, plus an "Open in Maps" link (lib/maps.js, MapImage).
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDistance } from '../lib/format';
import { hasMapKey, openInMaps, routeStops } from '../lib/maps';
import { colors, radius, shadow, spacing, type } from '../lib/theme';
import Card from './Card';
import { MapPin, Navigation, Route } from './icons';
import InfoRow from './InfoRow';
import MapImage from './MapImage';
import Segmented from './Segmented';

export default function VenueMap({ event }) {
  const latitude = Number(event.latitude);
  const longitude = Number(event.longitude);
  const withRoutes = (event.categories || []).filter((category) => category.route);
  const [shown, setShown] = useState(withRoutes.length ? withRoutes[0].category_id : 'venue');

  const shownCategory = withRoutes.find((category) => category.category_id === shown);
  const route = shownCategory ? shownCategory.route : null;
  const options = [
    ...withRoutes.map((category) => ({ value: category.category_id, label: `${category.name} route` })),
    ...(withRoutes.length ? [{ value: 'venue', label: 'Venue' }] : []),
  ];

  return (
    <Card title="Map of the event">
      {options.length > 1 ? <Segmented options={options} value={shown} onChange={setShown} /> : null}

      <View>
        <MapImage
          latitude={latitude}
          longitude={longitude}
          route={route}
          height={route ? 220 : 180}
          label={event.venue_name}
          note='Tap "Open in Maps" for directions.'
        />
        <Pressable
          onPress={() => openInMaps(latitude, longitude)}
          accessibilityRole="link"
          accessibilityLabel={`Open ${event.venue_name} in Maps`}
          style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
        >
          <Navigation size={16} color={colors.primaryStrong} />
          <Text style={styles.pillText}>Open in Maps</Text>
        </Pressable>
      </View>

      {route ? (
        <InfoRow
          icon={Route}
          text={`${shownCategory.name} route · ${formatDistance(route.distance_km)}${route.loop ? ' · ends at the start' : ''}`}
          subtext={routeStops(route)}
        />
      ) : null}
      <InfoRow icon={MapPin} text={event.venue_name} subtext={event.venue_address} />
      <Text style={styles.footnote}>
        {latitude.toFixed(4)}, {longitude.toFixed(4)}
        {hasMapKey ? '  ·  Map © OpenStreetMap contributors, Geoapify' : ''}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    ...shadow.raised,
  },
  pillPressed: {
    backgroundColor: colors.primarySoft,
  },
  pillText: {
    ...type.small,
    color: colors.primaryStrong,
  },
  footnote: {
    ...type.caption,
    color: colors.textTertiary,
    marginTop: -spacing.sm,
  },
});
