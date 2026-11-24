// Results tab (organizers): closed or finished races with their result count
// and publish state. Each opens manage/[id]/results.
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import DateBlock from '../../../components/DateBlock';
import FadeIn from '../../../components/FadeIn';
import { ChevronRight, Timer } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import Screen from '../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fetchMyEvents } from '../../../lib/events';
import { plural } from '../../../lib/format';
import { fetchResultCounts } from '../../../lib/results';
import { eventBadge } from '../../../lib/status';
import { colors, radius, sizes, spacing, type } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';

async function loadRaces(organizerId) {
  const { data: events, error } = await fetchMyEvents(organizerId);
  if (error) return { data: null, error };
  const ready = events.filter((event) => event.status === 'closed' || event.status === 'completed');
  // Race day passed but registration is still open: it must be closed first.
  const waiting = events.filter((event) => event.status === 'published' && new Date(event.start_at) < new Date());
  const { data: counts, error: countError } = await fetchResultCounts(ready.map((event) => event.id));
  if (countError) return { data: null, error: countError };
  return { data: { ready, waiting, counts }, error: null };
}

function RaceRow({ event, counts, onPress }) {
  const status = eventBadge(event.status);
  const runners = counts?.runners || 0;
  const results = counts?.results || 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${event.name}, enter results`}
      style={({ hovered, pressed }) => [styles.row, (hovered || pressed) && styles.rowHover]}
    >
      <DateBlock iso={event.start_at} size={48} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {event.name}
        </Text>
        <Text style={styles.rowMeta}>
          {results} of {plural(runners, 'runner')} have a result
        </Text>
        <View style={styles.badges}>
          <Badge label={status.label} tone={status.tone} />
          <Badge
            label={event.results_published ? 'Results published' : 'Not published yet'}
            tone={event.results_published ? 'success' : 'warning'}
          />
        </View>
      </View>
      <ChevronRight size={sizes.iconSmall} color={colors.textTertiary} />
    </Pressable>
  );
}

export default function EncodeResultsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const load = useCallback(() => loadRaces(user.id), [user.id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);

  return (
    <Screen safeArea={['top']} width="wide" onRefresh={refresh} refreshing={refreshing}>
      <PageHeader
        title="Results"
        subtitle="Enter each runner's finish time by bib number, then publish the leaderboard."
      />

      {loading ? <LoadingView /> : null}
      {!loading && error && !data ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {error && data ? <Notice type="error" message={friendlyError(error)} /> : null}

      {data ? (
        <>
          {data.waiting.map((event) => (
            <Notice
              key={event.id}
              type="info"
              message={`${event.name}: race day has passed but registration is still open. Close registration or mark the race as finished to enter results.`}
            />
          ))}

          {data.ready.length === 0 ? (
            <EmptyView
              icon={Timer}
              title="No races to enter results for"
              message="On an event's page, close registration or mark the race as finished. It then shows up here."
            />
          ) : (
            <FadeIn>
              <Card title="Your races">
                <View>
                  {data.ready.map((event) => (
                    <RaceRow
                      key={event.id}
                      event={event}
                      counts={data.counts[event.id]}
                      onPress={() => router.push(`/manage/${event.id}/results`)}
                    />
                  ))}
                </View>
              </Card>
            </FadeIn>
          )}
        </>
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
    gap: 4,
  },
  rowTitle: {
    ...type.bodyStrong,
    color: colors.text,
  },
  rowMeta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
