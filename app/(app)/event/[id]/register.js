// Register (FR-05): choose a category and shirt size, then confirm.
// register_for_event() checks the deadline, slots, and duplicates and assigns
// the bib. Missing contact details are collected here and saved first.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import CategoryPicker from '../../../../components/CategoryPicker';
import CheckRow from '../../../../components/CheckRow';
import FadeIn from '../../../../components/FadeIn';
import { Check, HeartPulse, User } from '../../../../components/icons';
import Notice from '../../../../components/Notice';
import PhoneField from '../../../../components/PhoneField';
import Screen from '../../../../components/Screen';
import ShirtSizePicker from '../../../../components/ShirtSizePicker';
import { ErrorView, LoadingView } from '../../../../components/StateViews';
import TextField from '../../../../components/TextField';
import { useAuth } from '../../../../lib/auth';
import { friendlyError } from '../../../../lib/errors';
import { fetchEvent } from '../../../../lib/events';
import { formatDateTime, formatMoney } from '../../../../lib/format';
import { phoneDigits, toStoredPhone } from '../../../../lib/phone';
import { registerForEvent } from '../../../../lib/registrations';
import { isRegistrationOpen } from '../../../../lib/status';
import { colors, spacing, type } from '../../../../lib/theme';
import { useLoader } from '../../../../lib/useLoader';
import { isProfileComplete, LIMITS, validateContactDetails } from '../../../../lib/validation';

export default function RegisterScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { profile, updateProfile } = useAuth();
  const load = useCallback(() => fetchEvent(id), [id]);
  const { data: event, error, loading, reload } = useLoader(load);

  const [categoryId, setCategoryId] = useState(null);
  const [shirtSize, setShirtSize] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // Waiver and privacy consent; asked each time. The database keeps the time.
  const [agreed, setAgreed] = useState(false);

  // Contact form, shown only if the profile was incomplete on load.
  const [needsDetails] = useState(() => !isProfileComplete(profile));
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [contactDigits, setContactDigits] = useState(phoneDigits(profile?.contact_number));
  const [emergencyName, setEmergencyName] = useState(profile?.emergency_contact_name || '');
  const [emergencyDigits, setEmergencyDigits] = useState(phoneDigits(profile?.emergency_contact_number));
  const [fieldErrors, setFieldErrors] = useState({});

  if (loading) return <LoadingView />;
  if (!event) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const open = isRegistrationOpen(event);
  const chosen = event.categories.find((category) => category.category_id === categoryId);

  async function saveContactDetails() {
    const errors = validateContactDetails(
      { fullName, contactDigits, emergencyName, emergencyDigits },
      { requireAll: true }
    );
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return 'Please fix your contact details above.';
    const { error: saveError } = await updateProfile({
      full_name: fullName.trim(),
      contact_number: toStoredPhone(contactDigits),
      emergency_contact_name: emergencyName.trim(),
      emergency_contact_number: toStoredPhone(emergencyDigits),
    });
    return saveError ? friendlyError(saveError) : null;
  }

  async function handleConfirm() {
    setMessage('');
    if (!categoryId) return setMessage('Choose a race category.');
    if (!shirtSize) return setMessage('Choose your shirt size.');
    setBusy(true);

    if (needsDetails) {
      const problem = await saveContactDetails();
      if (problem) {
        setMessage(problem);
        setBusy(false);
        return;
      }
    }

    const { data, error: registerError } = await registerForEvent(categoryId, shirtSize, agreed);
    if (registerError) {
      setMessage(friendlyError(registerError));
      setBusy(false);
      reload(); // slot counts may have changed
      return;
    }
    // The registration page shows "You're registered!" and the slip.
    router.replace({ pathname: '/registration/[id]', params: { id: data.id, welcome: '1' } });
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {message ? (
            <Text style={styles.footerError} accessibilityRole="alert">
              {message}
            </Text>
          ) : null}
          <Button
            title={open ? 'Confirm registration' : 'Registration is closed'}
            icon={Check}
            onPress={handleConfirm}
            loading={busy}
            disabled={!open || !agreed}
          />
        </View>
      }
    >
      <FadeIn>
        <Text style={styles.eventName}>{event.name}</Text>
        <Text style={styles.eventMeta}>{formatDateTime(event.start_at)} · {event.venue_name}</Text>
      </FadeIn>

      {!open ? <Notice type="error" message="Registration for this event is closed." /> : null}

      <FadeIn delay={60}>
        <Card title="1. Race category">
          <CategoryPicker
            categories={event.categories}
            value={categoryId}
            onChange={(value) => {
              setCategoryId(value);
              setMessage('');
            }}
            onFullPress={() => setMessage('This category is full. Choose another category.')}
          />
        </Card>
      </FadeIn>

      <FadeIn delay={100}>
        <Card title="2. Shirt size">
          <ShirtSizePicker
            value={shirtSize}
            onChange={(value) => {
              setShirtSize(value);
              setMessage('');
            }}
          />
        </Card>
      </FadeIn>

      {needsDetails ? (
        <FadeIn delay={140}>
          <Card title="3. Your contact details">
            <Text style={styles.helper}>
              The organizer needs these to reach you or someone close to you on race day. They are
              saved to your profile.
            </Text>
            {!(profile?.full_name || '').trim() ? (
              <TextField
                label="Full name"
                icon={User}
                value={fullName}
                onChangeText={setFullName}
                error={fieldErrors.fullName}
                maxLength={LIMITS.personName}
              />
            ) : null}
            <PhoneField
              label="Your mobile number"
              value={contactDigits}
              onChange={setContactDigits}
              error={fieldErrors.contactNumber}
            />
            <TextField
              label="Emergency contact name"
              icon={HeartPulse}
              value={emergencyName}
              onChangeText={setEmergencyName}
              error={fieldErrors.emergencyName}
              maxLength={LIMITS.personName}
              placeholder="Maria Dela Cruz"
            />
            <PhoneField
              label="Emergency contact mobile number"
              value={emergencyDigits}
              onChange={setEmergencyDigits}
              error={fieldErrors.emergencyNumber}
              placeholder="918 765 4321"
              hint="Must be different from your own number."
            />
          </Card>
        </FadeIn>
      ) : null}

      {chosen && Number(chosen.fee) > 0 ? (
        <Notice
          type="info"
          message={`The ${chosen.name} fee is ${formatMoney(chosen.fee)}. You don't pay in the app: after confirming you get a registration slip. Show it to the organizer and pay them; they will mark you as paid.`}
        >
          {event.payment_instructions ? (
            <Text style={styles.payment}>How to pay: {event.payment_instructions}</Text>
          ) : null}
        </Notice>
      ) : null}

      <FadeIn delay={180}>
        <Card>
          <Text style={styles.privacyTitle}>Your privacy</Text>
          <Text style={styles.helper}>
            The organizer of this event will see your name, mobile number, and emergency contact,
            to manage the race and reach someone if you need help. Other runners see only your
            name, bib number, and finish time on the results. Raffle winners are announced with
            their name and bib number. This follows the Data Privacy Act of 2012 (RA 10173).
          </Text>
          <CheckRow
            label="I am fit to run and I take part at my own risk. I have read the privacy note above. If I am under 18, my parent or guardian agrees."
            checked={agreed}
            onChange={setAgreed}
          />
        </Card>
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  eventName: {
    ...type.title,
    color: colors.text,
  },
  eventMeta: {
    ...type.caption,
    color: colors.textSecondary,
    marginTop: 4,
  },
  privacyTitle: {
    ...type.bodyStrong,
    color: colors.text,
  },
  helper: {
    ...type.caption,
    color: colors.textSecondary,
    marginTop: -spacing.sm,
  },
  payment: {
    ...type.caption,
    lineHeight: 20,
    color: colors.info,
  },
  footer: {
    gap: spacing.sm,
  },
  footerError: {
    ...type.caption,
    color: colors.danger,
    textAlign: 'center',
  },
});
