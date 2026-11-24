// Participant page (organizers): contacts, registration details, payment
// (mark paid with an optional OR/GCash reference, undo), and releasing an
// overdue unpaid slot.
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import Badge from '../../../../../components/Badge';
import Button from '../../../../../components/Button';
import Card from '../../../../../components/Card';
import { Ban, Check, HeartPulse, Phone, Receipt, Undo2 } from '../../../../../components/icons';
import Notice from '../../../../../components/Notice';
import { initials } from '../../../../../components/ParticipantRow';
import Screen from '../../../../../components/Screen';
import { ErrorView, LoadingView } from '../../../../../components/StateViews';
import TextField from '../../../../../components/TextField';
import { confirmAction } from '../../../../../lib/confirm';
import { friendlyError } from '../../../../../lib/errors';
import {
  formatBib,
  formatDate,
  formatDateTime,
  formatDistance,
  formatMoney,
  slipReference,
} from '../../../../../lib/format';
import {
  fetchParticipant,
  organizerCancelRegistration,
  releaseUnpaidRegistration,
  setPaymentStatus,
} from '../../../../../lib/participants';
import { displayPhone } from '../../../../../lib/phone';
import { cancelledByOrganizer, isPaymentOverdue, registrationBadges } from '../../../../../lib/status';
import { colors, spacing, type } from '../../../../../lib/theme';
import { useLoader } from '../../../../../lib/useLoader';

function Detail({ label, value }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function ContactRow({ icon: Icon, name, number }) {
  return (
    <View style={styles.contact}>
      <Icon size={20} color={colors.textSecondary} />
      <View style={styles.contactText}>
        <Text style={styles.contactName}>{name}</Text>
        <Text style={styles.detailLabel}>{number ? displayPhone(number) : 'No number'}</Text>
      </View>
      {number ? (
        <Button title="Call" icon={Phone} variant="outline" onPress={() => Linking.openURL(`tel:${number}`)} />
      ) : null}
    </View>
  );
}

export default function ParticipantScreen() {
  const { registrationId } = useLocalSearchParams();
  const load = useCallback(() => fetchParticipant(registrationId), [registrationId]);
  const { data: participant, error, loading, refreshing, refresh, reload } = useLoader(load);
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(null);

  if (loading) return <LoadingView />;
  if (!participant) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { runner, category, event } = participant;
  const name = runner?.full_name || 'Runner';
  const badges = registrationBadges(participant, event);
  const active = participant.status === 'registered';
  const overdue = isPaymentOverdue(participant);
  const beforeRace = event.status === 'published' || event.status === 'closed';

  async function run(action, confirmation, work, done) {
    setMessage(null);
    const ok = await confirmAction(confirmation);
    if (!ok) return;
    setBusy(action);
    const { error: actionError } = await work();
    setBusy(null);
    if (actionError) {
      setMessage({ type: 'error', text: friendlyError(actionError) });
      return;
    }
    setMessage({ type: 'success', text: done });
    setReference('');
    reload();
  }

  const markPaid = () =>
    run(
      'paid',
      {
        title: `Mark ${name} as paid?`,
        message: `Confirm you received ${formatMoney(category.fee)} for bib ${formatBib(participant.bib_number)}.`,
        confirmLabel: 'Mark as paid',
      },
      () => setPaymentStatus(participant.id, 'paid', reference.trim()),
      'Marked as paid. The runner now sees "Paid" on their slip.'
    );

  const undoPayment = () =>
    run(
      'unpaid',
      {
        title: 'Undo this payment?',
        message: 'Use this only if it was marked paid by mistake. The registration goes back to unpaid.',
        confirmLabel: 'Undo payment',
        destructive: true,
      },
      () => setPaymentStatus(participant.id, 'unpaid'),
      'The payment was undone.'
    );

  const releaseSlot = () =>
    run(
      'release',
      {
        title: `Release ${name}'s slot?`,
        message: `The payment was due ${formatDateTime(participant.payment_due_at)}. The registration is cancelled and the slot goes back to other runners.`,
        confirmLabel: 'Release slot',
        destructive: true,
      },
      () => releaseUnpaidRegistration(participant.id),
      'Slot released.'
    );

  const removeRegistration = () =>
    run(
      'remove',
      {
        title: `Remove ${name} from this event?`,
        message:
          'The registration is cancelled and the slot goes back to other runners. They will see that the organizer cancelled it.' +
          (participant.payment_status === 'paid'
            ? ' The payment record stays; settle any refund with the runner yourself.'
            : ''),
        confirmLabel: 'Remove runner',
        destructive: true,
      },
      () => organizerCancelRegistration(participant.id),
      'The registration was removed and the slot is free again.'
    );

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      {message ? <Notice type={message.type} message={message.text} /> : null}

      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(name)}</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={styles.name}>{name}</Text>
          <View style={styles.badges}>
            {badges.map((badge) => (
              <Badge key={badge.label} label={badge.label} tone={badge.tone} />
            ))}
          </View>
        </View>
      </View>

      <Card title="Registration">
        <Detail label="Bib number" value={formatBib(participant.bib_number)} />
        <Detail label="Category" value={`${category.name} · ${formatDistance(category.distance_km)}`} />
        <Detail label="Shirt size" value={participant.shirt_size} />
        <Detail label="Slip number" value={slipReference(participant.id)} />
        <Detail label="Registered on" value={formatDateTime(participant.created_at)} />
        {participant.status === 'cancelled' ? (
          <Detail
            label="Cancelled"
            value={`${formatDate(participant.cancelled_at)} by ${cancelledByOrganizer(participant) ? 'the organizer' : 'the runner'}`}
          />
        ) : null}
      </Card>

      <Card title="Contacts">
        <ContactRow icon={Phone} name={name} number={runner?.contact_number} />
        <ContactRow
          icon={HeartPulse}
          name={runner?.emergency_contact_name ? `${runner.emergency_contact_name} (emergency)` : 'No emergency contact'}
          number={runner?.emergency_contact_number}
        />
      </Card>

      <Card title="Payment">
        {participant.payment_status === 'not_required' ? (
          <Text style={styles.body}>Free category. No payment needed.</Text>
        ) : null}

        {participant.payment_status === 'paid' ? (
          <>
            <Detail label="Amount paid" value={formatMoney(participant.paid_amount)} />
            <Detail label="Paid on" value={formatDateTime(participant.paid_at)} />
            <Detail label="Reference" value={participant.payment_reference || '—'} />
            {Number(participant.paid_amount) !== Number(category.fee) ? (
              <Notice
                type="warning"
                message={
                  Number(category.fee) > Number(participant.paid_amount)
                    ? `The runner changed to a category that costs ${formatMoney(category.fee)}, so ${formatMoney(category.fee - participant.paid_amount)} is still to be settled.`
                    : `The runner changed to a category that costs ${formatMoney(category.fee)}, so ${formatMoney(participant.paid_amount - category.fee)} was paid above its fee.`
                }
              />
            ) : null}
            {active && !participant.kit_claimed_at ? (
              <Button
                title="Undo payment"
                icon={Undo2}
                variant="outline"
                onPress={undoPayment}
                loading={busy === 'unpaid'}
                disabled={busy !== null}
              />
            ) : null}
          </>
        ) : null}

        {participant.payment_status === 'unpaid' ? (
          <>
            <Detail label="Amount to pay" value={formatMoney(category.fee)} />
            {participant.payment_due_at ? (
              <Detail label={overdue ? 'Was due' : 'Due by'} value={formatDateTime(participant.payment_due_at)} />
            ) : null}
            {active ? (
              <>
                <Text style={styles.body}>
                  Check that the slip number or bib on the runner's slip matches this page before
                  taking the payment.
                </Text>
                <TextField
                  label="Official receipt or GCash reference (optional)"
                  icon={Receipt}
                  value={reference}
                  onChangeText={setReference}
                  placeholder="OR-0123"
                  maxLength={60}
                  autoCapitalize="characters"
                />
                <Button
                  title="Mark as paid"
                  icon={Check}
                  onPress={markPaid}
                  loading={busy === 'paid'}
                  disabled={busy !== null}
                />
                {overdue && beforeRace ? (
                  <Button
                    title="Release this slot"
                    icon={Ban}
                    variant="danger"
                    onPress={releaseSlot}
                    loading={busy === 'release'}
                    disabled={busy !== null}
                  />
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </Card>

      {active && beforeRace && !participant.kit_claimed_at ? (
        <Card title="Remove from event">
          <Text style={styles.body}>
            Use this for a duplicate, a fake sign-up, or a runner who will not take part. Once the kit is
            claimed, a registration can no longer be removed.
          </Text>
          <Button
            title="Remove from event"
            icon={Ban}
            variant="danger"
            onPress={removeRegistration}
            loading={busy === 'remove'}
            disabled={busy !== null}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...type.heading,
    color: colors.primaryStrong,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    ...type.title,
    color: colors.text,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  detail: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  detailLabel: {
    ...type.caption,
    color: colors.textSecondary,
  },
  detailValue: {
    ...type.bodyStrong,
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  contactText: {
    flex: 1,
    gap: 2,
  },
  contactName: {
    ...type.bodyStrong,
    color: colors.text,
  },
  body: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
