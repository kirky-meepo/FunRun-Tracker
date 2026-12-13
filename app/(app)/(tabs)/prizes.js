// Prizes tab (runners): raffle prizes of upcoming races and of the last 60
// days, newest race first. PrizeList highlights the prizes the runner won.
import { useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import FadeIn from '../../../components/FadeIn';
import { Gift } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import PrizeList from '../../../components/PrizeList';
import Screen from '../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import { friendlyError } from '../../../lib/errors';
import { formatDate } from '../../../lib/format';
import { fetchPrizeEvents } from '../../../lib/prizes';
import { colors, type } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';

export default function PrizesScreen() {
  const router = useRouter();
  const { data: events, error, loading, refreshing, refresh, reload } = useLoader(fetchPrizeEvents);

  return (
    <Screen safeArea={['top']} onRefresh={refresh} refreshing={refreshing}>
      <PageHeader title="Prizes" subtitle="Raffle prizes at upcoming and recent races." />

      {loading ? <LoadingView /> : null}
      {!loading && error && !events ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {error && events ? <Notice type="error" message={friendlyError(error)} /> : null}

      {events && events.length === 0 ? (
        <EmptyView
          icon={Gift}
          title="No raffle prizes yet"
          message="Prizes show up here when an organizer adds a raffle to a race."
        />
      ) : null}

      {(events || []).map((event, index) => (
        <FadeIn key={event.id} delay={Math.min(index, 6) * 40}>
          <Card title={event.name}>
            <Text style={styles.date}>{formatDate(event.start_at)}</Text>
            <PrizeList prizes={event.prizes} />
            <Button title="View event" variant="outline" onPress={() => router.push(`/event/${event.id}`)} />
          </Card>
        </FadeIn>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  date: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
