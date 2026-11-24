// Sign up (R03): name, email, and password. Contact details are added later
// in Profile.
import { useRouter } from 'expo-router';
import { Lock, Mail, User } from '../components/icons';
import { useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Button from '../components/Button';
import Card from '../components/Card';
import FadeIn from '../components/FadeIn';
import Notice from '../components/Notice';
import Screen from '../components/Screen';
import TextField from '../components/TextField';
import { useAuth } from '../lib/auth';
import { friendlyError } from '../lib/errors';
import { colors, type } from '../lib/theme';
import { isValidEmail, LIMITS, PASSWORD_HINT, passwordProblem } from '../lib/validation';

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [doneMessage, setDoneMessage] = useState('');
  const [busy, setBusy] = useState(false);

  function validate() {
    const found = {};
    if (!fullName.trim()) found.fullName = 'Enter your full name.';
    if (!email.trim()) found.email = 'Enter your email.';
    else if (!isValidEmail(email)) found.email = 'That email address does not look right.';
    const weak = passwordProblem(password, email);
    if (weak) found.password = weak;
    if (confirm !== password) found.confirm = 'The passwords do not match.';
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  async function handleSignUp() {
    setFormError('');
    if (!validate()) return;
    setBusy(true);
    const { data, error } = await signUp({ email, password, fullName });
    if (error) {
      setFormError(friendlyError(error));
      setBusy(false);
      return;
    }
    // "Confirm email" is off, so sign-up returns a session and the app opens.
    // With it on, Supabase sends a confirmation email instead.
    if (!data.session) {
      setDoneMessage('Account created. Open the confirmation link we emailed you, then log in.');
      setBusy(false);
    }
  }

  return (
    <Screen>
      <FadeIn>
        <Text style={styles.intro}>
          Create a runner account to register for fun runs. You can add your contact details
          and emergency contact after this.
        </Text>
      </FadeIn>

      <FadeIn delay={60}>
        <Card>
          <Notice type="error" message={formError} />
          <Notice type="success" message={doneMessage} />
          <TextField
            label="Full name"
            icon={User}
            value={fullName}
            onChangeText={setFullName}
            error={errors.fullName}
            maxLength={LIMITS.personName}
            placeholder="Juan Dela Cruz"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
          />
          <TextField
            ref={emailRef}
            label="Email"
            icon={Mail}
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            ref={passwordRef}
            label="Password"
            icon={Lock}
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            hint={PASSWORD_HINT}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
          />
          <TextField
            ref={confirmRef}
            label="Confirm password"
            icon={Lock}
            value={confirm}
            onChangeText={setConfirm}
            error={errors.confirm}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSignUp}
          />
          <Text style={styles.privacy}>
            We use your details only to manage your event registrations, following the Data
            Privacy Act of 2012 (RA 10173). You can delete your account at any time.
          </Text>
          <Button title="Create account" onPress={handleSignUp} loading={busy} />
        </Card>
      </FadeIn>

      <FadeIn delay={120}>
        <Button
          title="I already have an account"
          variant="ghost"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
        />
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    ...type.body,
    color: colors.textSecondary,
  },
  privacy: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
