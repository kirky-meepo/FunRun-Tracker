// Results tab (runners, FR-13): races with published results, the runner's
// own races first. Unpublished results never appear (TC-09).
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import DateBlock from '../../../components/DateBlock';
import FadeIn from '../../../components/FadeIn';
import { ChevronRight, Trophy } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import Screen from '../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { formatDate, formatDistanceK } from '../../../lib/format';
import { personalBests } from '../../../lib/records';
import { fetchMyRegistrations } from '../../../lib/registrations';
import { fetchMyResultRows, fetchPublishedResultEvents } from '../../../lib/results';
import { colors, radius, sizes, spacing, type } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';

async function loadResults(userId) {
  const [eventsResult, registrationsResult, rowsResult] = await Promise.all([
    fetchPublishedResultEvents(),
    fetchMyRegistrations(userId),
    fetchMyResultRows(userId),
  ]);
  if (eventsResult.error) return { data: null, error: eventsResult.error };
  if (registrationsResult.error) return { data: null, error: registrationsResult.error };
  const mine = new Set(
    registrationsResult.data.filter((r) => r.status === 'registered').map((r) => r.event_id)
  );
  const events = eventsResult.data.map((event) => ({ ...event, ranIt: mine.has(event.id) }));
  return {
    data: {
      yours: events.filter((event) => event.ranIt),
      others: events.filter((event) => !event.ranIt),
      // Optional: the race lists still show when this request fails.
      bests: rowsResult.error ? [] : personalBests(rowsResult.data),
    },
    error: null,
  };
}

function EventRow({ event, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${event.name}, view results`}
      style={({ hovered, pressed }) => [styles.row, (hovered || pressed) && styles.rowHover]}
    >
      <DateBlock iso={event.start_at} size={48} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {event.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {event.venue_name}
        </Text>
        {event.ranIt ? <Badge label="You ran this" tone="success" style={styles.badge} /> : null}
      </View>
      <ChevronRight size={sizes.iconSmall} color={colors.textTertiary} />
    </Pressable>
  );
}

export default function ResultsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const load = useCallback(() => loadResults(user.id), [user.id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);
  const empty = data && data.yours.length === 0 && data.others.length === 0;

  const list = (events) => (
    <View>
      {events.map((event) => (
        <EventRow key={event.id} event={event} onPress={() => router.push(`/results/${event.id}`)} />
      ))}
    </View>
  );

  return (
    <Screen safeArea={['top']} width="wide" onRefresh={refresh} refreshing={refreshing}>
      <PageHeader title="Results" subtitle="Official finish times, ranked per race category." />

      {loading ? <LoadingView /> : null}
      {!loading && error && !data ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {error && data ? <Notice type="error" message={friendlyError(error)} /> : null}

      {empty ? (
        <EmptyView
          icon={Trophy}
          title="No results yet"
          message="Leaderboards appear here after an organizer publishes the results of a race."
        />
      ) : null}

      {data && data.bests.length > 0 ? (
        <FadeIn>
          <Card title="Your personal bests">
            <View>
              {data.bests.map((best) => (
                <View key={best.distance_km} style={styles.bestRow}>
                  <Text style={styles.bestDistance}>{formatDistanceK(best.distance_km)}</Text>
                  <View style={styles.rowText}>
                    <Text style={styles.bestTime}>{best.time}</Text>
                    <Text style={styles.rowMeta} numberOfLines={2}>
                      {best.event_name}, {formatDate(best.start_at)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </Card>
        </FadeIn>
      ) : null}

      {data && data.yours.length > 0 ? (
        <FadeIn delay={40}>
          <Card title="Your races">{list(data.yours)}</Card>
        </FadeIn>
      ) : null}

      {data && data.others.length > 0 ? (
        <FadeIn delay={80}>
          <Card title={data.yours.length > 0 ? 'Other races' : 'Races'}>{list(data.others)}</Card>
        </FadeIn>
      ) : null}
    </Screen>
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
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    ...type.bodyStrong,
    color: colors.text,
  },
  rowMeta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  badge: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  bestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  bestDistance: {
    ...type.heading,
    color: colors.primaryStrong,
    width: 56,
  },
  bestTime: {
    ...type.bodyStrong,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});
