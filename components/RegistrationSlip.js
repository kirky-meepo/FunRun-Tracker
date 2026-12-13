// Registration slip: confirmation shown to the organizer when paying. Not an
// official receipt or proof of payment; the organizer records the payment.
import { StyleSheet, Text, View } from 'react-native';
import {
  formatBib,
  formatDate,
  formatDateTime,
  formatDistance,
  formatMoney,
  slipReference,
} from '../lib/format';
import { cancelledByOrganizer, isPaymentOverdue, registrationBadges, wasReleasedForPayment } from '../lib/status';
import { colors, radius, shadow, spacing, type } from '../lib/theme';
import Badge from './Badge';

// A dashed line like on a paper receipt (dashed borders are unreliable on Android).
function Dashes() {
  return (
    <View style={styles.dashes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 48 }, (_, index) => (
        <View key={index} style={styles.dash} />
      ))}
    </View>
  );
}

function Row({ label, value, strong = false, warn = false }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.rowValueStrong, warn && styles.rowValueWarn]}>{value}</Text>
    </View>
  );
}

// What the payment section says, and extra rows (due date, payment record).
function paymentText(registration, category, eventCancelled) {
  if (eventCancelled) {
    return { amountLabel: 'Registration fee', note: 'The organizer cancelled this event.', rows: [] };
  }
  if (registration.status === 'cancelled') {
    const note = wasReleasedForPayment(registration)
      ? `The organizer released this slot on ${formatDate(registration.cancelled_at)} because the payment was not received by ${formatDateTime(registration.payment_due_at)}. You can register again while slots and registration are open.`
      : cancelledByOrganizer(registration)
        ? `The organizer removed this registration on ${formatDate(registration.cancelled_at)}. Contact the organizer if you have questions.`
        : 'You cancelled this registration. Nothing to pay.';
    return { amountLabel: 'Registration fee', note, rows: [] };
  }
  switch (registration.payment_status) {
    case 'paid':
      return {
        amountLabel: 'Amount paid',
        note: 'The organizer confirmed your payment.',
        rows: [
          { label: 'Paid on', value: formatDateTime(registration.paid_at) },
          ...(registration.payment_reference ? [{ label: 'Receipt / reference', value: registration.payment_reference }] : []),
        ],
      };
    case 'not_required':
      return { amountLabel: 'Registration fee', note: 'Free category. No payment needed.', rows: [] };
    default: {
      const overdue = isPaymentOverdue(registration);
      const due = registration.payment_due_at ? formatDateTime(registration.payment_due_at) : null;
      return {
        amountLabel: 'Amount to pay',
        note: overdue
          ? `Your payment was due ${due}. Pay the organizer as soon as possible: they may release your slot to another runner.`
          : `Pay ${formatMoney(category.fee)} to the organizer${due ? ` by ${due}` : ''} and show them this slip. They will mark you as paid in the app. If you do not pay in time, the organizer may give your slot to another runner.`,
        rows: due ? [{ label: overdue ? 'Was due' : 'Pay by', value: due, warn: overdue }] : [],
        // Older saved copies of a ticket do not have this field.
        instructions: registration.event.payment_instructions || null,
      };
    }
  }
}

export default function RegistrationSlip({ registration, runnerName }) {
  const { event, category } = registration;
  const badges = registrationBadges(registration, event);
  const inactive = registration.status === 'cancelled' || event.status === 'cancelled';
  const payment = paymentText(registration, category, event.status === 'cancelled');

  return (
    <View style={styles.slip} accessibilityLabel="Registration slip">
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.overline}>Registration slip</Text>
          <Text style={styles.reference}>Ref. {slipReference(registration.id)}</Text>
        </View>
        <View style={styles.badges}>
          {badges.map((badge) => (
            <Badge key={badge.label} label={badge.label} tone={badge.tone} style={styles.badge} />
          ))}
        </View>
      </View>

      <View style={styles.eventBlock}>
        <Text style={styles.eventName}>{event.name}</Text>
        <Text style={styles.eventMeta}>{formatDateTime(event.start_at)}</Text>
        <Text style={styles.eventMeta}>{event.venue_name}</Text>
      </View>

      <Dashes />

      <View style={styles.bibBlock}>
        <Text style={styles.overline}>Bib number</Text>
        <Text style={[styles.bib, inactive && styles.bibInactive]}>{formatBib(registration.bib_number)}</Text>
      </View>

      <View style={styles.rows}>
        <Row label="Runner" value={runnerName || '—'} />
        <Row label="Category" value={`${category.name} · ${formatDistance(category.distance_km)}`} />
        <Row label="Shirt size" value={registration.shirt_size} />
        <Row label="Registered on" value={formatDate(registration.created_at)} />
      </View>

      <Dashes />

      <View style={styles.rows}>
        <Row label={payment.amountLabel} value={formatMoney(category.fee)} strong />
        {payment.rows.map((row) => (
          <Row key={row.label} label={row.label} value={row.value} warn={row.warn} />
        ))}
        <Text style={styles.note}>{payment.note}</Text>
        {payment.instructions ? (
          <View style={styles.instructions}>
            <Text style={styles.instructionsTitle}>How to pay</Text>
            <Text style={styles.note}>{payment.instructions}</Text>
          </View>
        ) : null}
      </View>

      <Dashes />

      <Text style={styles.footer}>
        This slip confirms your registration. It is not an official receipt and not proof of
        payment.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  slip: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.lg,
    ...shadow.card,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  headerText: {
    gap: 2,
  },
  overline: {
    ...type.overline,
    color: colors.textSecondary,
  },
  reference: {
    ...type.caption,
    color: colors.text,
  },
  badges: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  badge: {
    alignSelf: 'flex-end',
  },
  eventBlock: {
    gap: 2,
  },
  eventName: {
    ...type.heading,
    color: colors.text,
  },
  eventMeta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  dashes: {
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 4,
  },
  dash: {
    width: 6,
    height: 1,
    backgroundColor: colors.border,
  },
  bibBlock: {
    alignItems: 'center',
  },
  bib: {
    ...type.numberXL,
    color: colors.text,
  },
  bibInactive: {
    color: colors.textTertiary,
    textDecorationLine: 'line-through',
  },
  rows: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowLabel: {
    ...type.caption,
    color: colors.textSecondary,
  },
  rowValue: {
    ...type.bodyStrong,
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  rowValueStrong: {
    ...type.title,
  },
  rowValueWarn: {
    color: colors.danger,
  },
  note: {
    ...type.caption,
    color: colors.textSecondary,
  },
  instructions: {
    gap: 2,
    marginTop: spacing.xs,
  },
  instructionsTitle: {
    ...type.caption,
    color: colors.text,
  },
  footer: {
    ...type.caption,
    color: colors.textTertiary,
    textAlign: 'center',
  },
});
