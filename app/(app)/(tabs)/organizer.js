// Events tab (organizers): the organizer's events with status badges.
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import Button from '../../../components/Button';
import EventCard from '../../../components/EventCard';
import Grid from '../../../components/Grid';
import { CalendarDays, Plus } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import Screen from '../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { fetchMyEvents } from '../../../lib/events';
import { useFlash } from '../../../lib/flash';
import { useLoader } from '../../../lib/useLoader';

export default function OrganizerEventsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const flash = useFlash();
  const load = useCallback(() => fetchMyEvents(user.id), [user.id]);
  const { data: events, error, loading, refreshing, refresh, reload } = useLoader(load);

  const newEventButton = (
    <Button title="New event" icon={Plus} onPress={() => router.push('/manage/new')} />
  );

  return (
    <Screen safeArea={['top']} width="wide" onRefresh={refresh} refreshing={refreshing}>
      <PageHeader title="Your events" action={events?.length ? newEventButton : null} />
      {flash ? <Notice type={flash.type} message={flash.text} /> : null}

      {loading ? <LoadingView /> : null}
      {!loading && error && !events ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {error && events ? <Notice type="error" message={friendlyError(error)} /> : null}

      {events && events.length === 0 ? (
        <EmptyView
          icon={CalendarDays}
          title="No events yet"
          message="Create your first fun run. It stays a draft until you publish it."
        >
          {newEventButton}
        </EmptyView>
      ) : null}

      {events && events.length > 0 ? (
        <Grid>
          {events.map((event) => (
            <EventCard key={event.id} event={event} showStatus onPress={() => router.push(`/manage/${event.id}`)} />
          ))}
        </Grid>
      ) : null}
    </Screen>
  );
}
