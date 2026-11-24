// Profile tab: name, mobile number, emergency contact, password, log out,
// delete account. Organizers only edit their name.
import { useRouter } from 'expo-router';
import { Check, HeartPulse, KeyRound, LogOut, Trash2, User } from '../../../components/icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import FadeIn from '../../../components/FadeIn';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import PhoneField from '../../../components/PhoneField';
import Screen from '../../../components/Screen';
import SettingsRow from '../../../components/SettingsRow';
import TextField from '../../../components/TextField';
import { useAuth } from '../../../lib/auth';
import { confirmAction } from '../../../lib/confirm';
import { friendlyError } from '../../../lib/errors';
import { phoneDigits, toStoredPhone } from '../../../lib/phone';
import { colors, spacing, type } from '../../../lib/theme';
import { isProfileComplete, LIMITS, validateContactDetails } from '../../../lib/validation';

// Empty optional fields are saved as "no value" instead of an empty string.
function clean(value) {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function initials(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user, profile, isOrganizer, updateProfile, signOut, deleteAccount } = useAuth();

  const [fullName, setFullName] = useState(profile.full_name || '');
  // Phone numbers are kept as digits ("9171234567"); see lib/phone.js.
  const [contactDigits, setContactDigits] = useState(phoneDigits(profile.contact_number));
  const [emergencyName, setEmergencyName] = useState(profile.emergency_contact_name || '');
  const [emergencyDigits, setEmergencyDigits] = useState(phoneDigits(profile.emergency_contact_number));
  const [errors, setErrors] = useState({});
  const [saveMessage, setSaveMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const changed =
    fullName !== (profile.full_name || '') ||
    (!isOrganizer &&
      (contactDigits !== phoneDigits(profile.contact_number) ||
        emergencyName !== (profile.emergency_contact_name || '') ||
        emergencyDigits !== phoneDigits(profile.emergency_contact_number)));

  // Any edit hides the old "Profile saved." message.
  function edit(setter) {
    return (value) => {
      setter(value);
      setSaveMessage(null);
    };
  }

  function validate() {
    const found = isOrganizer
      ? fullName.trim() === ''
        ? { fullName: 'Enter your full name.' }
        : {}
      : validateContactDetails({ fullName, contactDigits, emergencyName, emergencyDigits });
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  async function handleSave() {
    setSaveMessage(null);
    if (!validate()) {
      setSaveMessage({ type: 'error', text: 'Please fix the highlighted fields.' });
      return;
    }
    setSaving(true);
    // Organizers only update their name.
    const { error } = await updateProfile(
      isOrganizer
        ? { full_name: fullName.trim() }
        : {
            full_name: fullName.trim(),
            contact_number: toStoredPhone(contactDigits),
            emergency_contact_name: clean(emergencyName),
            emergency_contact_number: toStoredPhone(emergencyDigits),
          }
    );
    setSaving(false);
    setSaveMessage(
      error
        ? { type: 'error', text: friendlyError(error) }
        : { type: 'success', text: 'Profile saved.' }
    );
  }

  async function handleLogout() {
    const ok = await confirmAction({
      title: 'Log out?',
      message: 'You will need your email and password to log in again.',
      confirmLabel: 'Log out',
    });
    if (ok) await signOut();
  }

  async function handleDelete() {
    setAccountError('');
    const ok = await confirmAction({
      title: 'Delete your account?',
      message:
        'This permanently deletes your profile, registrations, and results. This cannot be undone.',
      confirmLabel: 'Delete account',
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    const { error } = await deleteAccount();
    // On success the root layout returns to the login screen by itself.
    if (error) {
      setAccountError(friendlyError(error));
      setDeleting(false);
    }
  }

  return (
    <Screen
      safeArea={['top']}
      footer={
        <Button title="Save changes" icon={Check} onPress={handleSave} loading={saving} disabled={!changed} />
      }
    >
      <PageHeader title="Profile" />

      <FadeIn delay={40}>
        <Card style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(profile.full_name)}</Text>
          </View>
          <View style={styles.identityText}>
            <Text style={styles.name}>{profile.full_name || 'Your name'}</Text>
            <Text style={styles.email}>{user.email}</Text>
            <Badge
              label={isOrganizer ? 'Organizer' : 'Runner'}
              tone={isOrganizer ? 'accent' : 'neutral'}
              style={styles.roleBadge}
            />
          </View>
        </Card>
      </FadeIn>

      {!isOrganizer && !isProfileComplete(profile) ? (
        <Notice
          type="warning"
          message="Add your contact number and an emergency contact. You need them to register for an event."
        />
      ) : null}

      {saveMessage ? <Notice type={saveMessage.type} message={saveMessage.text} /> : null}

      <FadeIn delay={80}>
        <Card title="Personal details">
          <TextField
            label="Full name"
            icon={User}
            value={fullName}
            onChangeText={edit(setFullName)}
            error={errors.fullName}
            maxLength={LIMITS.personName}
            autoComplete="name"
            textContentType="name"
          />
          {!isOrganizer ? (
            <PhoneField
              label="Mobile number"
              value={contactDigits}
              onChange={edit(setContactDigits)}
              error={errors.contactNumber}
            />
          ) : null}
        </Card>
      </FadeIn>

      {!isOrganizer ? (
        <FadeIn delay={120}>
          <Card title="Emergency contact">
            <Text style={styles.helper}>
              Someone we can call if you need help on race day. Only you and the organizers of
              events you join can see this.
            </Text>
            <TextField
              label="Name"
              icon={HeartPulse}
              value={emergencyName}
              onChangeText={edit(setEmergencyName)}
              error={errors.emergencyName}
              maxLength={LIMITS.personName}
              placeholder="Maria Dela Cruz"
            />
            <PhoneField
              label="Mobile number"
              value={emergencyDigits}
              onChange={edit(setEmergencyDigits)}
              error={errors.emergencyNumber}
              placeholder="918 765 4321"
              hint="Must be different from your own number."
            />
          </Card>
        </FadeIn>
      ) : null}

      <FadeIn delay={160}>
        <Card title="Account">
          <Notice type="error" message={accountError} />
          <View>
            <SettingsRow icon={KeyRound} label="Change password" onPress={() => router.push('/change-password')} />
            <SettingsRow icon={LogOut} label="Log out" onPress={handleLogout} />
            <SettingsRow
              icon={Trash2}
              label={deleting ? 'Deleting account…' : 'Delete account'}
              tone="danger"
              onPress={handleDelete}
              disabled={deleting}
            />
          </View>
        </Card>
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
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
  identityText: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...type.heading,
    color: colors.text,
  },
  email: {
    ...type.caption,
    color: colors.textSecondary,
  },
  roleBadge: {
    marginTop: spacing.xs,
  },
  helper: {
    ...type.caption,
    color: colors.textSecondary,
    marginTop: -spacing.sm,
  },
});
