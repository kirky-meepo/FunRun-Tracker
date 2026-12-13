// "Map of the event" card: the venue pin (with the finish line and stations
// when the event has them), or a route per category with its length and
// stops, a legend, the finish line and station lists, and an "Open in Maps"
// link (lib/maps.js, MapImage). The lists are plain text, so they show even
// when the map key is missing or the picture fails.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDistance } from '../lib/format';
import { finishPoint, hasMapKey, openInMaps, routeStops } from '../lib/maps';
import { STATION_TYPES, stationLabel } from '../lib/stations';
import { colors, radius, shadow, spacing, type } from '../lib/theme';
import Card from './Card';
import { Flag, MapPin, Navigation, Route } from './icons';
import InfoRow from './InfoRow';
import MapImage from './MapImage';
import Segmented from './Segmented';
import StationDot from './StationDot';

export default function VenueMap({ event }) {
  const latitude = Number(event.latitude);
  const longitude = Number(event.longitude);
  const finish = finishPoint(event);
  const stations = event.stations || [];
  const withRoutes = (event.categories || []).filter((category) => category.route);
  const [shown, setShown] = useState(withRoutes.length ? withRoutes[0].category_id : 'venue');

  const shownCategory = withRoutes.find((category) => category.category_id === shown);
  const route = shownCategory ? shownCategory.route : null;
  const options = [
    ...withRoutes.map((category) => ({ value: category.category_id, label: `${category.name} route` })),
    ...(withRoutes.length ? [{ value: 'venue', label: 'Venue' }] : []),
  ];
  // Start, the finish if there is one, and only the station types in use.
  const legend = [
    { kind: 'start', label: 'Start' },
    ...(finish ? [{ kind: 'finish', label: 'Finish' }] : []),
    ...STATION_TYPES.filter((item) => stations.some((station) => station.type === item.value)).map((item) => ({
      kind: item.value,
      label: item.label,
    })),
  ];

  return (
    <Card title="Map of the event">
      {options.length > 1 ? <Segmented options={options} value={shown} onChange={setShown} /> : null}

      <View>
        <MapImage
          latitude={latitude}
          longitude={longitude}
          route={route}
          finish={finish}
          stations={stations}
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

      {legend.length > 1 ? (
        <View style={styles.legend}>
          {legend.map((item) => (
            <View key={item.kind} style={styles.legendItem}>
              <StationDot kind={item.kind} size={20} />
              <Text style={styles.legendText}>{item.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {route ? (
        <InfoRow
          icon={Route}
          text={`${shownCategory.name} route · ${formatDistance(route.distance_km)}${route.loop ? ' · ends at the start' : ''}`}
          subtext={routeStops(route)}
        />
      ) : null}
      <InfoRow icon={MapPin} text={event.venue_name} subtext={event.venue_address} />

      {finish ? (
        <View style={styles.list}>
          <Text style={styles.listTitle}>Finish line</Text>
          <InfoRow icon={Flag} text={event.finish_name} subtext={event.finish_address} />
          <Pressable
            onPress={() => openInMaps(finish.latitude, finish.longitude)}
            accessibilityRole="link"
            accessibilityLabel={`Open ${event.finish_name} in Maps`}
            style={styles.link}
          >
            <Navigation size={16} color={colors.primaryStrong} />
            <Text style={styles.pillText}>Open in Maps</Text>
          </Pressable>
        </View>
      ) : null}

      {stations.length > 0 ? (
        <View style={styles.list}>
          <Text style={styles.listTitle}>Stations</Text>
          {stations.map((station, index) => (
            <View key={index} style={styles.station}>
              <StationDot kind={station.type} />
              <Text style={styles.stationText}>
                <Text style={styles.stationType}>{stationLabel(station.type)}</Text>
                {station.name ? `  ${station.name}` : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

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
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.lg,
    rowGap: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendText: {
    ...type.caption,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing.sm,
  },
  listTitle: {
    ...type.bodyStrong,
    color: colors.text,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  station: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stationText: {
    ...type.body,
    color: colors.text,
    flex: 1,
  },
  stationType: {
    ...type.bodyStrong,
  },
  footnote: {
    ...type.caption,
    color: colors.textTertiary,
    marginTop: -spacing.sm,
  },
});
