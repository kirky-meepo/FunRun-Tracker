// Route editor (organizers): one category's route along the roads. Starts at
// the venue, adds stops via place search, and ends at the start (loop) or
// another place. Geoapify calculates the path; it is saved in
// event_categories.route.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Button from '../../../../../components/Button';
import Card from '../../../../../components/Card';
import Chip from '../../../../../components/Chip';
import { Check, MapPin, Trash2, X } from '../../../../../components/icons';
import MapImage from '../../../../../components/MapImage';
import Notice from '../../../../../components/Notice';
import PlaceSearch from '../../../../../components/PlaceSearch';
import Screen from '../../../../../components/Screen';
import { ErrorView, LoadingView } from '../../../../../components/StateViews';
import { confirmAction } from '../../../../../lib/confirm';
import { friendlyError } from '../../../../../lib/errors';
import { fetchEvent, saveCategoryRoute } from '../../../../../lib/events';
import { setFlash } from '../../../../../lib/flash';
import { formatDistance } from '../../../../../lib/format';
import { calculateRoute } from '../../../../../lib/maps';
import { colors, radius, spacing, type } from '../../../../../lib/theme';
import { useLoader } from '../../../../../lib/useLoader';

const MAX_STOPS = 10;

function toPoint(place) {
  return { name: place.name, latitude: Number(place.latitude), longitude: Number(place.longitude) };
}

function StopRow({ number, point, onRemove }) {
  return (
    <View style={styles.stop}>
      <View style={styles.stopNumber}>
        <Text style={styles.stopNumberText}>{number}</Text>
      </View>
      <Text style={styles.stopName} numberOfLines={2}>
        {point.name}
      </Text>
      {onRemove ? (
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${point.name}`} hitSlop={8}>
          <X size={18} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export default function RouteEditorScreen() {
  const { id, categoryId } = useLocalSearchParams();
  const router = useRouter();
  const load = useCallback(() => fetchEvent(id), [id]);
  const { data: event, error, loading, reload } = useLoader(load);

  const [setup, setSetup] = useState(null); // filled from the saved route once loaded
  const [preview, setPreview] = useState(null); // { path, distanceKm } for the current stops
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(null);

  if (loading) return <LoadingView />;
  if (!event) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const category = event.categories.find((item) => item.category_id === categoryId);
  if (!category) return <ErrorView message="This race category was not found." onRetry={reload} />;

  const start = { name: event.venue_name, latitude: Number(event.latitude), longitude: Number(event.longitude) };
  const saved = category.route;

  // First time: start from the saved route (or an empty loop). Saved
  // waypoints are [start, ...stops, finish]; for a loop the finish is the start.
  const current =
    setup ||
    (saved
      ? {
          loop: Boolean(saved.loop),
          stops: saved.waypoints.slice(1, -1),
          finish: saved.loop ? null : saved.waypoints[saved.waypoints.length - 1],
        }
      : { loop: true, stops: [], finish: null });

  function change(next) {
    setSetup({ ...current, ...next });
    setPreview(null);
    setMessage(null);
  }

  const waypoints = [start, ...current.stops, current.loop ? start : current.finish].filter(Boolean);
  const ready = current.loop ? current.stops.length > 0 : Boolean(current.finish);
  const shownRoute = preview
    ? { waypoints, path: preview.path, distance_km: preview.distanceKm, loop: current.loop }
    : !setup && saved
      ? saved
      : null;

  const target = Number(category.distance_km);
  const length = shownRoute ? Number(shownRoute.distance_km) : null;
  const offBy = length ? Math.abs(length - target) / target : 0;

  async function handleShowRoute() {
    setMessage(null);
    setBusy('show');
    const { data, error: routeError } = await calculateRoute(waypoints);
    setBusy(null);
    if (routeError) {
      setMessage({ type: 'error', text: routeError.message });
      return;
    }
    setPreview(data);
  }

  async function handleSave() {
    setBusy('save');
    const { error: saveError } = await saveCategoryRoute(category.category_id, {
      waypoints,
      path: preview.path,
      distance_km: preview.distanceKm,
      loop: current.loop,
    });
    setBusy(null);
    if (saveError) {
      setMessage({ type: 'error', text: friendlyError(saveError) });
      return;
    }
    setFlash(`${category.name} route saved. Runners now see it on the event map.`);
    if (router.canGoBack()) router.back();
    else router.replace(`/manage/${event.id}`);
  }

  async function handleRemove() {
    const ok = await confirmAction({
      title: `Remove the ${category.name} route?`,
      message: 'Runners will only see the venue pin on the map.',
      confirmLabel: 'Remove route',
      destructive: true,
    });
    if (!ok) return;
    setBusy('remove');
    const { error: removeError } = await saveCategoryRoute(category.category_id, null);
    setBusy(null);
    if (removeError) {
      setMessage({ type: 'error', text: friendlyError(removeError) });
      return;
    }
    setFlash(`${category.name} route removed.`);
    if (router.canGoBack()) router.back();
    else router.replace(`/manage/${event.id}`);
  }

  return (
    <Screen
      footer={
        <Button
          title={preview ? 'Save route' : 'Show the route'}
          icon={preview ? Check : MapPin}
          onPress={preview ? handleSave : handleShowRoute}
          loading={busy === 'save' || busy === 'show'}
          disabled={!ready || busy !== null}
        />
      }
    >
      <View>
        <Text style={styles.title}>{category.name} route</Text>
        <Text style={styles.subtitle}>
          {event.name} · {formatDistance(category.distance_km)}
        </Text>
      </View>

      {message ? <Notice type={message.type} message={message.text} /> : null}

      <Card title="1. Start">
        <StopRow number="S" point={start} />
        <Text style={styles.helper}>The route starts at the venue. To change it, edit the event's venue.</Text>
      </Card>

      <Card title="2. Stops along the way">
        <Text style={styles.helper}>
          Add the places or roads runners pass, in order (for example a turning point). The route follows the
          roads between them.
        </Text>
        {current.stops.map((point, index) => (
          <StopRow
            key={`${point.name}-${index}`}
            number={index + 1}
            point={point}
            onRemove={() => change({ stops: current.stops.filter((_, i) => i !== index) })}
          />
        ))}
        {current.stops.length < MAX_STOPS ? (
          <PlaceSearch
            label={current.stops.length ? 'Add another stop' : 'Add a stop'}
            onSelect={(place) => change({ stops: [...current.stops, toPoint(place)] })}
          />
        ) : (
          <Text style={styles.helper}>That is the most stops a route can have ({MAX_STOPS}).</Text>
        )}
      </Card>

      <Card title="3. Finish">
        <View style={styles.chips}>
          <Chip label="Back at the start" selected={current.loop} onPress={() => change({ loop: true })} />
          <Chip label="Somewhere else" selected={!current.loop} onPress={() => change({ loop: false })} />
        </View>
        {!current.loop ? (
          current.finish ? (
            <StopRow number="F" point={current.finish} onRemove={() => change({ finish: null })} />
          ) : (
            <PlaceSearch label="Find the finish" onSelect={(place) => change({ finish: toPoint(place) })} />
          )
        ) : null}
      </Card>

      {shownRoute ? (
        <Card title={preview ? 'Preview' : 'Saved route'}>
          <MapImage route={shownRoute} height={220} label={`${category.name} route`} />
          <Text style={styles.length}>Route length: {formatDistance(length)}</Text>
          {offBy > 0.15 ? (
            <Notice
              type="warning"
              message={`This is ${length > target ? 'longer' : 'shorter'} than the ${category.name} (${formatDistance(target)}). Add, move, or remove stops to match.`}
            />
          ) : null}
          {!preview ? <Text style={styles.helper}>Change the stops above to make a new route.</Text> : null}
        </Card>
      ) : null}

      {!ready ? <Text style={styles.helper}>Add at least one stop (or a finish) to show the route.</Text> : null}

      {saved ? (
        <Button
          title="Remove route"
          icon={Trash2}
          variant="danger"
          onPress={handleRemove}
          loading={busy === 'remove'}
          disabled={busy !== null}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    ...type.title,
    color: colors.text,
  },
  subtitle: {
    ...type.caption,
    color: colors.textSecondary,
    marginTop: 4,
  },
  helper: {
    ...type.caption,
    color: colors.textSecondary,
  },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stopNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopNumberText: {
    ...type.small,
    color: colors.primaryStrong,
  },
  stopName: {
    flex: 1,
    ...type.bodyStrong,
    color: colors.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  length: {
    ...type.bodyStrong,
    color: colors.text,
  },
});
