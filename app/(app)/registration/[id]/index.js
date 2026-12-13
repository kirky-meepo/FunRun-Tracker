// My registration: QR ticket, registration slip, and Edit/Cancel while
// allowed. ?welcome=1 adds the success header. Offline it shows the copy
// saved on the device (lib/tickets.js).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Announcements from '../../../../components/Announcements';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import FadeIn from '../../../../components/FadeIn';
import { Ban, Compass, Pencil, Trophy } from '../../../../components/icons';
import Notice from '../../../../components/Notice';
import QrTicket from '../../../../components/QrTicket';
import RegistrationSlip from '../../../../components/RegistrationSlip';
import Screen from '../../../../components/Screen';
import { ErrorView, LoadingView } from '../../../../components/StateViews';
import SuccessCheck from '../../../../components/SuccessCheck';
import TeamCard from '../../../../components/TeamCard';
import { useAuth } from '../../../../lib/auth';
import { confirmAction } from '../../../../lib/confirm';
import { friendlyError, isNetworkError } from '../../../../lib/errors';
import { useFlash } from '../../../../lib/flash';
import { formatBib, formatDate, formatDateTime, formatMoney } from '../../../../lib/format';
import { fetchPrizes } from '../../../../lib/prizes';
import { cancelRegistration, fetchRegistration } from '../../../../lib/registrations';
import { canCancelRegistration, canEditRegistration, cancelledByOrganizer, isRegistrationOpen } from '../../../../lib/status';
import { colors, spacing, type } from '../../../../lib/theme';
import { rememberTicket, savedTicket, withTimeout } from '../../../../lib/tickets';
import { useLoader } from '../../../../lib/useLoader';

// Online: load and save a copy. Offline or no answer within 5 s: use the copy.
async function loadRegistration(id) {
  const request = fetchRegistration(id);
  let result = await withTimeout(request);
  if (result.timedOut) {
    // Slow or no connection: use the saved copy, if any.
    const saved = await savedTicket(id);
    if (saved) return { data: { ...saved.registration, offlineSince: saved.savedAt }, error: null };
    result = await request;
  }
  if (!result.error) {
    rememberTicket(result.data);
    return result;
  }
  if (isNetworkError(result.error)) {
    const saved = await savedTicket(id);
    if (saved) return { data: { ...saved.registration, offlineSince: saved.savedAt }, error: null };
  }
  return result;
}

export default function RegistrationScreen() {
  const { id, welcome } = useLocalSearchParams();
  const router = useRouter();
  const { profile } = useAuth();
  const flash = useFlash();
  const load = useCallback(() => loadRegistration(id), [id]);
  const { data: registration, error, loading, refreshing, refresh, reload } = useLoader(load);
  const [message, setMessage] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [prizes, setPrizes] = useState([]);

  // Raffle prizes load on their own, after every (re)load of the registration;
  // when this request fails the page just shows no prize notice.
  useEffect(() => {
    if (!registration?.event?.id) return;
    let stale = false;
    fetchPrizes(registration.event.id).then(({ data, error: prizesError }) => {
      if (!stale && !prizesError) setPrizes(data);
    });
    return () => {
      stale = true;
    };
  }, [registration]);

  if (loading) return <LoadingView />;
  if (!registration) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { event, category } = registration;
  const offline = !!registration.offlineSince || isNetworkError(error);
  const showWelcome = welcome === '1' && registration.status === 'registered';
  const needsPayment =
    registration.status === 'registered' && event.status !== 'cancelled' && registration.payment_status === 'unpaid';
  const showTicket = registration.status === 'registered' && event.status !== 'cancelled';
  const ticket = showTicket ? <QrTicket registration={registration} runnerName={profile?.full_name} /> : null;

  async function handleCancel() {
    setMessage(null);
    const ok = await confirmAction({
      title: 'Cancel your registration?',
      message: `Your ${category.name} slot goes back to other runners. Bib ${formatBib(registration.bib_number)} will not be reused. You can register again while registration is open.`,
      confirmLabel: 'Cancel registration',
      destructive: true,
    });
    if (!ok) return;
    setCancelling(true);
    const { error: cancelError } = await cancelRegistration(registration.id);
    setCancelling(false);
    if (cancelError) {
      setMessage({ type: 'error', text: friendlyError(cancelError) });
      return;
    }
    setMessage({ type: 'success', text: 'Your registration was cancelled and your slot is free for someone else.' });
    reload();
  }

  const notice = message || flash;
  const wonPrize = registration.status === 'registered' ? prizes.find((prize) => prize.is_mine) : null;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      {showWelcome ? (
        <View style={styles.welcome}>
          <SuccessCheck />
          <FadeIn delay={250} style={styles.welcomeText}>
            <Text style={styles.welcomeTitle}>You're registered!</Text>
            <Text style={styles.welcomeSub}>
              {needsPayment
                ? `Here is your registration slip. Show it to the organizer when you pay ${formatMoney(category.fee)}.`
                : 'Here is your registration slip. See you at the start line.'}
            </Text>
          </FadeIn>
        </View>
      ) : null}

      {offline ? (
        <Notice
          type="info"
          message={
            registration.offlineSince
              ? `No connection right now. This is the copy saved on this phone on ${formatDateTime(registration.offlineSince)}. Pull down to try again.`
              : 'No internet. Showing the last loaded version.'
          }
        />
      ) : null}

      {notice ? <Notice type={notice.type} message={notice.text} /> : null}

      {wonPrize ? (
        <Notice
          type="success"
          message={`You won a raffle prize: ${wonPrize.name}.${wonPrize.claimed_at ? '' : ' Claim it from the organizer.'}`}
        >
          {wonPrize.claimed_at ? <Badge label="Claimed" tone="success" /> : null}
        </Notice>
      ) : null}

      {registration.status === 'registered' && !offline ? <Announcements eventId={event.id} /> : null}

      {/* At the venue the ticket matters most; before paying, the slip does. */}
      {ticket && !needsPayment ? <FadeIn delay={showWelcome ? 350 : 0}>{ticket}</FadeIn> : null}

      <FadeIn delay={showWelcome ? 350 : 0}>
        <RegistrationSlip registration={registration} runnerName={profile?.full_name} />
      </FadeIn>

      {ticket && needsPayment ? <FadeIn delay={showWelcome ? 400 : 60}>{ticket}</FadeIn> : null}

      {registration.status === 'registered' && ['published', 'closed'].includes(event.status) && !offline ? (
        <TeamCard registrationId={registration.id} teamName={registration.team_name} onSaved={reload} />
      ) : null}

      {event.results_published && registration.status === 'registered' ? (
        <Button
          title="View results"
          icon={Trophy}
          variant="secondary"
          onPress={() => router.push(`/results/${event.id}`)}
        />
      ) : null}

      {registration.status === 'cancelled' ? (
        <Notice
          type="info"
          message={`${cancelledByOrganizer(registration) ? 'The organizer cancelled' : 'You cancelled'} this registration on ${formatDate(registration.cancelled_at)}.`}
        >
          {isRegistrationOpen(event) ? (
            <Button title="Register again" variant="outline" onPress={() => router.push(`/event/${event.id}/register`)} />
          ) : null}
        </Notice>
      ) : null}

      <View style={[styles.actions, offline && styles.hidden]}>
        {canEditRegistration(registration, event) ? (
          <Button
            title="Edit category or shirt size"
            icon={Pencil}
            variant="secondary"
            onPress={() => router.push(`/registration/${registration.id}/edit`)}
          />
        ) : null}
        <Button title="View event" icon={Compass} variant="outline" onPress={() => router.push(`/event/${event.id}`)} />
        {canCancelRegistration(registration, event) ? (
          <Button
            title="Cancel registration"
            icon={Ban}
            variant="danger"
            onPress={handleCancel}
            loading={cancelling}
          />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  welcome: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  welcomeText: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  welcomeTitle: {
    ...type.display,
    color: colors.text,
  },
  welcomeSub: {
    ...type.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  actions: {
    gap: spacing.md,
  },
  // Editing and cancelling need internet.
  hidden: {
    display: 'none',
  },
});
