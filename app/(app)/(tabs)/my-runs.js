// My runs tab (FR-07): the runner's registrations, Upcoming and Past.
// Saves each active ticket on the device and lists the saved copies when
// offline (TC-07, lib/tickets.js).
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import FadeIn from '../../../components/FadeIn';
import { Ticket } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import RegistrationRow from '../../../components/RegistrationRow';
import Screen from '../../../components/Screen';
import Segmented from '../../../components/Segmented';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import { useAuth } from '../../../lib/auth';
import { friendlyError, isNetworkError } from '../../../lib/errors';
import { buildNotices } from '../../../lib/notices';
import { fetchMyRegistrations } from '../../../lib/registrations';
import { spacing } from '../../../lib/theme';
import { allSavedTickets, forgetTicket, rememberTicket, withTimeout } from '../../../lib/tickets';
import { useLoader } from '../../../lib/useLoader';
import { fetchMyWaitlist } from '../../../lib/waitlist';

async function savedRuns(userId) {
  return (await allSavedTickets())
    .map((ticket) => ({ ...ticket.registration, offlineSince: ticket.savedAt }))
    .filter((registration) => registration.user_id === userId);
}

async function loadRuns(userId) {
  const request = fetchMyRegistrations(userId);
  let result = await withTimeout(request);
  if (result.timedOut) {
    // Slow or no connection: use the saved tickets, if any.
    const saved = await savedRuns(userId);
    if (saved.length > 0) return { data: saved, error: null };
    result = await request;
  }
  if (!result.error) {
    result.data.forEach((registration) => {
      if (registration.status === 'registered') rememberTicket(registration);
      else forgetTicket(registration.id);
    });
    return result;
  }
  if (isNetworkError(result.error)) {
    const saved = await savedRuns(userId);
    if (saved.length > 0) return { data: saved, error: null };
  }
  return result;
}

const TABS = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
];

// A run is "past" once it has started or the organizer marked it finished.
function isPast(registration) {
  return (
    registration.event.status === 'completed' || new Date(registration.event.start_at).getTime() < Date.now()
  );
}

export default function MyRunsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [tab, setTab] = useState('upcoming');
  const load = useCallback(() => loadRuns(user.id), [user.id]);
  const { data: registrations, error, loading, refreshing, refresh: refreshRuns, reload } = useLoader(load);
  // Optional: when this request fails (offline, or before the upgrade) the card is just hidden.
  const { data: waitlist, refresh: refreshWaitlist } = useLoader(fetchMyWaitlist);
  const refresh = () => Promise.all([refreshRuns(), refreshWaitlist()]);
  const offline = (registrations || []).some((registration) => registration.offlineSince);
  // Saved tickets can be out of date, so they get no notices.
  const notices = registrations && !offline ? buildNotices(registrations) : [];

  const shown = (registrations || [])
    .filter((registration) => (tab === 'past' ? isPast(registration) : !isPast(registration)))
    .sort((a, b) => {
      const difference = new Date(a.event.start_at) - new Date(b.event.start_at);
      return tab === 'past' ? -difference : difference;
    });

  return (
    <Screen safeArea={['top']} onRefresh={refresh} refreshing={refreshing}>
      <PageHeader title="My runs" />

      {notices.length > 0 ? (
        <Card title="Notices">
          {notices.map((notice) => (
            <Pressable
              key={notice.id}
              onPress={() => router.push(`/registration/${notice.registrationId}`)}
              accessibilityRole="button"
              accessibilityLabel={`${notice.title}. ${notice.text}`}
            >
              <Notice type={notice.tone === 'danger' ? 'error' : notice.tone} title={notice.title} message={notice.text} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      {waitlist && waitlist.length > 0 && !offline ? (
        <Card title="Waitlist">
          {waitlist.map((row) => (
            <Pressable
              key={row.category_id}
              onPress={() => router.push(`/event/${row.event_id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${row.event_name}, ${row.category_name}`}
            >
              <Notice
                type={row.slots_left > 0 ? 'success' : 'info'}
                title={`${row.event_name} · ${row.category_name}`}
                message={
                  row.slots_left > 0
                    ? 'A slot is open. Register now; slots go to whoever registers first.'
                    : `You are #${row.queue_position} of ${row.waiting} on the waitlist.`
                }
              />
            </Pressable>
          ))}
        </Card>
      ) : null}

      <Segmented options={TABS} value={tab} onChange={setTab} />

      {loading ? <LoadingView /> : null}
      {!loading && error && !registrations ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {error && registrations ? <Notice type="error" message={friendlyError(error)} /> : null}
      {offline ? (
        <Notice
          type="info"
          message="No connection right now. Showing the tickets saved on this phone. Open one to show its QR code."
        />
      ) : null}

      {registrations && shown.length === 0 ? (
        <EmptyView
          icon={Ticket}
          title={tab === 'upcoming' ? 'No upcoming runs' : 'No past runs yet'}
          message={
            tab === 'upcoming'
              ? 'Register for a fun run and it shows up here with your bib number.'
              : 'Races you joined appear here after race day.'
          }
        >
          {tab === 'upcoming' ? <Button title="Find an event" variant="secondary" onPress={() => router.push('/')} /> : null}
        </EmptyView>
      ) : null}

      <View style={styles.list}>
        {shown.map((registration, index) => (
          <FadeIn key={registration.id} delay={Math.min(index, 6) * 40}>
            <RegistrationRow registration={registration} onPress={() => router.push(`/registration/${registration.id}`)} />
          </FadeIn>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
});
