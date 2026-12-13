// Events tab (runners, FR-03): published events that have not started yet,
// with a search box and distance / free filters.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Button from '../../../components/Button';
import Chip from '../../../components/Chip';
import EventCard from '../../../components/EventCard';
import Grid from '../../../components/Grid';
import { Compass, Search } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import Screen from '../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import TextField from '../../../components/TextField';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fetchOpenEvents } from '../../../lib/events';
import { distanceOptions, filterEvents, hasFreeCategory } from '../../../lib/eventFilter';
import { formatDistanceK } from '../../../lib/format';
import { spacing } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';
import { isProfileComplete } from '../../../lib/validation';

export default function EventsScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const firstName = (profile?.full_name || '').trim().split(' ')[0];
  const { data: events, error, loading, refreshing, refresh, reload } = useLoader(fetchOpenEvents);
  const [query, setQuery] = useState('');
  const [distance, setDistance] = useState(null);
  const [freeOnly, setFreeOnly] = useState(false);

  const shown = events ? filterEvents(events, { query, distance, freeOnly }) : [];
  // Chips come from every loaded event, so they stay while a filter is on.
  const distances = events ? distanceOptions(events) : [];
  const canFilterFree = events ? hasFreeCategory(events) : false;

  function clearFilters() {
    setQuery('');
    setDistance(null);
    setFreeOnly(false);
  }

  return (
    <Screen safeArea={['top']} width="wide" onRefresh={refresh} refreshing={refreshing}>
      <PageHeader
        title={firstName ? `Hi, ${firstName}!` : 'Events'}
        subtitle="Find a fun run and register in minutes."
      />

      {!isProfileComplete(profile) ? (
        <Notice
          type="warning"
          message="Add your contact number and emergency contact before you register for an event."
        >
          <Button title="Complete my profile" variant="outline" onPress={() => router.push('/profile')} />
        </Notice>
      ) : null}

      {loading ? <LoadingView /> : null}
      {!loading && error && !events ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {error && events ? <Notice type="error" message={friendlyError(error)} /> : null}

      {events && events.length === 0 ? (
        <EmptyView
          icon={Compass}
          title="No open events yet"
          message="Organizers publish their fun runs here. Pull down or check back soon."
        />
      ) : null}

      {events && events.length > 0 ? (
        <View style={styles.filters}>
          <TextField
            icon={Search}
            placeholder="Search by name or venue"
            accessibilityLabel="Search events"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
          />
          <View style={styles.chips}>
            <Chip label="All" selected={distance === null} onPress={() => setDistance(null)} />
            {distances.map((km) => (
              <Chip
                key={km}
                label={formatDistanceK(km)}
                selected={distance === km}
                onPress={() => setDistance(km)}
              />
            ))}
            {canFilterFree ? (
              <Chip label="Free only" selected={freeOnly} onPress={() => setFreeOnly(!freeOnly)} />
            ) : null}
          </View>
        </View>
      ) : null}

      {events && events.length > 0 && shown.length === 0 ? (
        <EmptyView icon={Search} title="No events match" message="Try another search or clear the filters.">
          <Button title="Clear filters" variant="secondary" onPress={clearFilters} />
        </EmptyView>
      ) : null}

      {shown.length > 0 ? (
        <Grid>
          {shown.map((event) => (
            <EventCard key={event.id} event={event} onPress={() => router.push(`/event/${event.id}`)} />
          ))}
        </Grid>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: {
    gap: spacing.md,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
