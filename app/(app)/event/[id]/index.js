// Event details (runners, FR-04): schedule, venue, map, categories with fees
// and slots left, and the Register action.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import DateBlock from '../../../../components/DateBlock';
import FadeIn from '../../../../components/FadeIn';
import { CalendarClock, CalendarDays, MapPin, Ticket } from '../../../../components/icons';
import InfoRow from '../../../../components/InfoRow';
import PrizeList from '../../../../components/PrizeList';
import Screen from '../../../../components/Screen';
import SlotsBar from '../../../../components/SlotsBar';
import { ErrorView, LoadingView } from '../../../../components/StateViews';
import VenueMap from '../../../../components/VenueMap';
import WeatherCard from '../../../../components/WeatherCard';
import { useAuth } from '../../../../lib/auth';
import { friendlyError } from '../../../../lib/errors';
import { fetchEvent } from '../../../../lib/events';
import {
  deadlineText,
  formatBib,
  formatDate,
  formatDateTime,
  formatDistance,
  formatMoney,
  formatPriceRange,
} from '../../../../lib/format';
import { fetchPrizes } from '../../../../lib/prizes';
import { fetchActiveRegistrationForEvent } from '../../../../lib/registrations';
import { eventBadge, isRegistrationOpen } from '../../../../lib/status';
import { colors, spacing, type, wideBreakpoint } from '../../../../lib/theme';
import { useLoader } from '../../../../lib/useLoader';
import { showsWeather } from '../../../../lib/weather';

// Loads the event, the runner's own active registration (if any), and the raffle
// prizes. The prizes are optional: when that request fails the page still shows.
async function loadEventPage(eventId, userId) {
  const [eventResult, registrationResult, prizesResult] = await Promise.all([
    fetchEvent(eventId),
    fetchActiveRegistrationForEvent(userId, eventId),
    fetchPrizes(eventId),
  ]);
  if (eventResult.error) return eventResult;
  if (registrationResult.error) return { data: null, error: registrationResult.error };
  return {
    data: {
      event: eventResult.data,
      myRegistration: registrationResult.data,
      prizes: prizesResult.error ? [] : prizesResult.data,
    },
    error: null,
  };
}

// What the Register area says and does, depending on the event.
function registerState(event, myRegistration) {
  if (myRegistration) {
    return { kind: 'registered', text: `You're registered · Bib ${formatBib(myRegistration.bib_number)}` };
  }
  if (event.status === 'cancelled') return { kind: 'closed', text: 'This event was cancelled.' };
  if (event.status === 'completed') return { kind: 'closed', text: 'This race is finished.' };
  if (event.status === 'closed') return { kind: 'closed', text: 'Registration is closed.' };
  if (!isRegistrationOpen(event)) {
    return { kind: 'closed', text: `Registration closed on ${formatDate(event.registration_deadline)}.` };
  }
  if (event.categories.every((category) => category.slots_left <= 0)) {
    return { kind: 'closed', text: 'All categories are full.' };
  }
  return { kind: 'open', text: deadlineText(event.registration_deadline) };
}

export default function EventDetailsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isWide = width >= wideBreakpoint + 200;
  const load = useCallback(() => loadEventPage(id, user.id), [id, user.id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);

  if (loading) return <LoadingView />;
  if (!data) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { event, myRegistration, prizes } = data;
  const status = eventBadge(event.status);
  const state = registerState(event, myRegistration);

  const registerButton =
    state.kind === 'registered' ? (
      <Button
        title="View my registration"
        icon={Ticket}
        variant="secondary"
        onPress={() => router.push(`/registration/${myRegistration.id}`)}
      />
    ) : (
      <Button
        title={state.kind === 'open' ? 'Register' : 'Registration closed'}
        onPress={() => router.push(`/event/${event.id}/register`)}
        disabled={state.kind !== 'open'}
      />
    );

  const registerCard = (
    <Card>
      <Text style={styles.price}>{formatPriceRange(event.categories)}</Text>
      <Text style={styles.stateText}>{state.text}</Text>
      {registerButton}
    </Card>
  );

  return (
    <Screen
      width="wide"
      onRefresh={refresh}
      refreshing={refreshing}
      footer={
        isWide ? null : (
          <View style={styles.footer}>
            <Text style={styles.footerText} numberOfLines={2}>
              {state.text}
            </Text>
            {registerButton}
          </View>
        )
      }
    >
      <FadeIn style={styles.header}>
        <DateBlock iso={event.start_at} size={64} />
        <View style={styles.headerText}>
          <Text style={styles.title}>{event.name}</Text>
          {event.status !== 'published' ? <Badge label={status.label} tone={status.tone} /> : null}
        </View>
      </FadeIn>

      <View style={styles.columns}>
        <View style={styles.mainColumn}>
          <FadeIn delay={60}>
            <Card title="When and where">
              <InfoRow icon={CalendarDays} text={formatDateTime(event.start_at)} />
              <InfoRow icon={MapPin} text={event.venue_name} subtext={event.venue_address} />
              <InfoRow icon={CalendarClock} text={deadlineText(event.registration_deadline)} />
            </Card>
          </FadeIn>

          <FadeIn delay={80}>
            <VenueMap event={event} />
          </FadeIn>

          {showsWeather(event) ? (
            <FadeIn delay={90}>
              <WeatherCard event={event} />
            </FadeIn>
          ) : null}

          {event.description ? (
            <FadeIn delay={100}>
              <Card title="About this run">
                <Text style={styles.body}>{event.description}</Text>
              </Card>
            </FadeIn>
          ) : null}

          <FadeIn delay={140}>
            <Card title="Race categories">
              {event.categories.map((category) => (
                <View key={category.category_id} style={styles.category}>
                  <View style={styles.categoryTop}>
                    <Text style={styles.categoryName}>
                      {category.name} · {formatDistance(category.distance_km)}
                    </Text>
                    {category.slots_left <= 0 ? (
                      <Badge label="Full" tone="danger" />
                    ) : (
                      <Text style={styles.categoryFee}>{formatMoney(category.fee)}</Text>
                    )}
                  </View>
                  <SlotsBar slotsLeft={category.slots_left} slotLimit={category.slot_limit} />
                </View>
              ))}
            </Card>
          </FadeIn>

          {prizes.length > 0 ? (
            <FadeIn delay={180}>
              <PrizeList prizes={prizes} />
            </FadeIn>
          ) : null}
        </View>

        {isWide ? <View style={styles.sideColumn}>{registerCard}</View> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  headerText: {
    flex: 1,
    gap: spacing.sm,
  },
  title: {
    ...type.display,
    color: colors.text,
  },
  columns: {
    flexDirection: 'row',
    gap: spacing.xl,
    alignItems: 'flex-start',
  },
  mainColumn: {
    flex: 2,
    gap: spacing.xl,
  },
  sideColumn: {
    flex: 1,
    minWidth: 280,
  },
  body: {
    ...type.body,
    color: colors.textSecondary,
  },
  category: {
    gap: spacing.sm,
  },
  categoryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  categoryName: {
    ...type.bodyStrong,
    color: colors.text,
  },
  categoryFee: {
    ...type.bodyStrong,
    color: colors.text,
  },
  price: {
    ...type.title,
    color: colors.text,
  },
  stateText: {
    ...type.caption,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing.sm,
  },
  footerText: {
    ...type.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
