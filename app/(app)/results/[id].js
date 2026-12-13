// Leaderboard (FR-13, TC-17): ranked results per category; equal times share
// a rank, DNF/DNS last. Marks the viewer's row. Empty until published.
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import Chip from '../../../components/Chip';
import FadeIn from '../../../components/FadeIn';
import { Medal, Trophy } from '../../../components/icons';
import Screen from '../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fetchEvent } from '../../../lib/events';
import { formatBib, formatDate, plural } from '../../../lib/format';
import { fetchActiveRegistrationForEvent } from '../../../lib/registrations';
import { fetchLeaderboard, formatFinishTime, resultLabel } from '../../../lib/results';
import { colors, radius, sizes, spacing, type } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';

const LIVE_REFRESH_MS = 15000;

async function loadLeaderboard(eventId, userId) {
  const [eventResult, boardResult, mineResult] = await Promise.all([
    fetchEvent(eventId),
    fetchLeaderboard(eventId),
    fetchActiveRegistrationForEvent(userId, eventId),
  ]);
  if (eventResult.error) return eventResult;
  if (boardResult.error) return { data: null, error: boardResult.error };
  return {
    data: { event: eventResult.data, rows: boardResult.data, mine: mineResult.data || null },
    error: null,
  };
}

// Gold, silver, bronze tints for places 1 to 3.
const PODIUM = {
  1: { background: colors.warningSoft, text: colors.warning },
  2: { background: colors.subtle, text: colors.textSecondary },
  3: { background: colors.accentSoft, text: colors.accentStrong },
};

function LeaderboardRow({ row, isMe }) {
  const finished = row.result_status === 'finished';
  const podium = finished ? PODIUM[row.rank] : null;
  return (
    <View style={[styles.row, isMe && styles.rowMe]}>
      <View style={[styles.rank, podium && { backgroundColor: podium.background }]}>
        {finished ? (
          <Text style={[styles.rankText, podium && { color: podium.text }]}>{row.rank}</Text>
        ) : (
          <Text style={styles.rankMuted}>–</Text>
        )}
      </View>
      <View style={styles.rowText}>
        <Text style={styles.name} numberOfLines={1}>
          {row.runner_name || 'Runner'}
        </Text>
        <View style={styles.metaLine}>
          <Text style={styles.meta}>Bib {formatBib(row.bib_number)}</Text>
          {isMe ? <Badge label="You" tone="success" /> : null}
        </View>
      </View>
      {finished ? (
        <Text style={styles.time}>{formatFinishTime(row.finish_time)}</Text>
      ) : (
        <Badge label={resultLabel(row.result_status, { short: true })} tone="neutral" />
      )}
    </View>
  );
}

export default function LeaderboardScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user, isOrganizer } = useAuth();
  const load = useCallback(() => loadLeaderboard(id, user.id), [id, user.id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);
  const [picked, setPicked] = useState(null);

  // Live results: while this screen is open, new results appear by themselves.
  // shortcut: polling, not a realtime channel (the leaderboard is a view, which
  // Realtime cannot watch); switch to Realtime if many runners watch at once.
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(reload, LIVE_REFRESH_MS);
      return () => clearInterval(timer);
    }, [reload])
  );

  if (loading) return <LoadingView />;
  if (!data) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { event, rows, mine } = data;
  // Categories that have results, in the order of the leaderboard.
  const categories = [];
  rows.forEach((row) => {
    if (!categories.some((category) => category.id === row.category_id)) {
      categories.push({ id: row.category_id, name: row.category_name });
    }
  });
  const selected =
    categories.find((category) => category.id === picked) ||
    categories.find((category) => category.id === mine?.category_id) ||
    categories[0];
  const shown = selected ? rows.filter((row) => row.category_id === selected.id) : [];
  const finishers = shown.filter((row) => row.result_status === 'finished');
  const myRow = mine ? rows.find((row) => row.bib_number === mine.bib_number) : null;

  return (
    <Screen width="wide" onRefresh={refresh} refreshing={refreshing}>
      <View style={styles.header}>
        <Text style={styles.title}>{event.name}</Text>
        <Text style={styles.subtitle}>
          {formatDate(event.start_at)} · {event.venue_name}
        </Text>
        {categories.length > 0 ? <Text style={styles.subtitle}>Updates by itself every 15 seconds.</Text> : null}
      </View>

      {categories.length === 0 ? (
        <EmptyView
          icon={Trophy}
          title="No results yet"
          message="The organizer has not published the results of this race."
        />
      ) : (
        <>
          {myRow ? (
            <FadeIn style={styles.mine}>
              <View style={styles.myResult}>
                <Medal size={sizes.icon} color={colors.primaryStrong} />
                <Text style={styles.myResultText}>
                  {myRow.result_status === 'finished'
                    ? `You finished ${myRow.category_name} in ${formatFinishTime(myRow.finish_time)}, place ${myRow.rank}.`
                    : `Your ${myRow.category_name} result: ${resultLabel(myRow.result_status)}.`}
                </Text>
              </View>
              {myRow.result_status === 'finished' && !isOrganizer ? (
                <Button
                  title="Get your certificate"
                  variant="outline"
                  onPress={() => router.push(`/certificate/${event.id}`)}
                />
              ) : null}
            </FadeIn>
          ) : null}

          {categories.length > 1 ? (
            <View style={styles.chips}>
              {categories.map((category) => (
                <Chip
                  key={category.id}
                  label={category.name}
                  selected={category.id === selected.id}
                  onPress={() => setPicked(category.id)}
                />
              ))}
            </View>
          ) : null}

          <FadeIn delay={60}>
            <Card title={`${selected.name} · ${plural(finishers.length, 'finisher')}`}>
              <View>
                {shown.map((row) => (
                  <LeaderboardRow
                    key={`${row.category_id}-${row.bib_number}`}
                    row={row}
                    isMe={mine?.bib_number === row.bib_number}
                  />
                ))}
              </View>
            </Card>
          </FadeIn>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 4,
  },
  title: {
    ...type.title,
    color: colors.text,
  },
  subtitle: {
    ...type.caption,
    color: colors.textSecondary,
  },
  mine: {
    gap: spacing.md,
  },
  myResult: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
  },
  myResultText: {
    ...type.bodyStrong,
    color: colors.primaryStrong,
    flex: 1,
    minWidth: 0,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderRadius: radius.md,
  },
  rowMe: {
    backgroundColor: colors.primarySoft,
  },
  rank: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    ...type.bodyStrong,
    color: colors.text,
  },
  rankMuted: {
    ...type.bodyStrong,
    color: colors.textTertiary,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    ...type.bodyStrong,
    color: colors.text,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  meta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  time: {
    ...type.bodyStrong,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});
