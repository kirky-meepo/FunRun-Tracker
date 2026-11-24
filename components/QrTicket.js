// Race ticket (FR-15): QR code of the random ticket token only (no bib, ID, or
// personal data), plus kit and check-in status. Generated on the device.
import QRCode from 'react-native-qrcode-svg';
import { StyleSheet, Text, View } from 'react-native';
import { formatBib, formatDateTime } from '../lib/format';
import { colors, radius, shadow, spacing, type } from '../lib/theme';
import Badge from './Badge';
import Notice from './Notice';

export default function QrTicket({ registration, runnerName }) {
  const { event, category } = registration;
  const unpaid = registration.payment_status === 'unpaid';

  return (
    <View style={styles.ticket}>
      <Text style={styles.label}>RACE TICKET</Text>
      <View style={styles.qr} accessible accessibilityLabel="QR code of your race ticket">
        <QRCode value={registration.ticket_token} size={196} color={colors.text} backgroundColor="#ffffff" ecl="M" />
      </View>
      <Text style={styles.bib}>Bib {formatBib(registration.bib_number)}</Text>
      <Text style={styles.name}>{runnerName || 'Runner'}</Text>
      <Text style={styles.meta}>
        {event.name} · {category.name}
      </Text>

      <View style={styles.badges}>
        {registration.kit_claimed_at ? (
          <Badge label={`Kit claimed ${formatDateTime(registration.kit_claimed_at)}`} tone="success" />
        ) : (
          <Badge label="Kit not claimed yet" tone="neutral" />
        )}
        {registration.checked_in_at ? <Badge label="Checked in" tone="success" /> : null}
      </View>

      {unpaid ? (
        <View style={styles.wide}>
          <Notice
            type="warning"
            message="Pay first: the organizer can hand out your race kit only after your payment is recorded."
          />
        </View>
      ) : (
        <Text style={styles.help}>
          {registration.checked_in_at
            ? 'You are checked in. See you at the start line!'
            : registration.kit_claimed_at
              ? 'Kit claimed. Keep this ticket: the organizer may scan it again for race-day check-in.'
              : 'Show this QR code to the organizer when you claim your race kit.'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ticket: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadow.card,
  },
  label: {
    ...type.overline,
    color: colors.textSecondary,
  },
  // White quiet zone so cameras can read the code.
  qr: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.border,
  },
  bib: {
    ...type.title,
    color: colors.text,
    marginTop: spacing.xs,
  },
  name: {
    ...type.bodyStrong,
    color: colors.text,
    textAlign: 'center',
  },
  meta: {
    ...type.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  help: {
    ...type.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  wide: {
    alignSelf: 'stretch',
  },
});
