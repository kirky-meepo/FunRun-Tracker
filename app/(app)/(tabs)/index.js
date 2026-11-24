// Events tab (runners, FR-03): published events that have not started yet.
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import Button from '../../../components/Button';
import EventCard from '../../../components/EventCard';
import Grid from '../../../components/Grid';
import { Compass } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import Screen from '../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fetchOpenEvents } from '../../../lib/events';
import { useLoader } from '../../../lib/useLoader';
import { isProfileComplete } from '../../../lib/validation';

export default function EventsScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const firstName = (profile?.full_name || '').trim().split(' ')[0];
  const { data: events, error, loading, refreshing, refresh, reload } = useLoader(fetchOpenEvents);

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
        <Grid>
          {events.map((event) => (
            <EventCard key={event.id} event={event} onPress={() => router.push(`/event/${event.id}`)} />
          ))}
        </Grid>
      ) : null}
    </Screen>
  );
}
