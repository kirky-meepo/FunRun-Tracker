// Forgot password: email -> 6-digit code + new password -> signed in.
// Uses resetPasswordForEmail, verifyOtp (type 'recovery'), and updateUser.
// The Supabase "Reset password" email template must include {{ .Token }}.
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Button from '../components/Button';
import Card from '../components/Card';
import FadeIn from '../components/FadeIn';
import { KeyRound, Lock, Mail, RefreshCw } from '../components/icons';
import Notice from '../components/Notice';
import Screen from '../components/Screen';
import SuccessCheck from '../components/SuccessCheck';
import TextField from '../components/TextField';
import { useAuth } from '../lib/auth';
import { friendlyError } from '../lib/errors';
import { colors, spacing, type } from '../lib/theme';
import { isValidEmail, PASSWORD_HINT, passwordProblem } from '../lib/validation';

// Supabase lets one email address get a new code once a minute.
const RESEND_SECONDS = 60;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { sendResetCode, verifyResetCode, saveNewPassword, finishRecovery, cancelRecovery } = useAuth();
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);

  const [step, setStep] = useState('email'); // 'email' -> 'code' -> 'done'
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(null); // 'send', 'resend', 'save'
  const [verified, setVerified] = useState(false); // the code worked (it works only once)
  const [cooldown, setCooldown] = useState(0);

  // Counts down the "Send a new code in 42 s" button.
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Leaving after the code was accepted but before saving: sign out again.
  const verifiedRef = useRef(false);
  const finishedRef = useRef(false);
  useEffect(() => {
    return () => {
      if (verifiedRef.current && !finishedRef.current) cancelRecovery();
    };
  }, [cancelRecovery]);

  async function sendCode(again = false) {
    setFormError('');
    setInfo('');
    if (!again) {
      const found = {};
      if (!email.trim()) found.email = 'Enter your email.';
      else if (!isValidEmail(email)) found.email = 'That email address does not look right.';
      setErrors(found);
      if (Object.keys(found).length > 0) return;
    }
    setBusy(again ? 'resend' : 'send');
    const { error } = await sendResetCode(email);
    setBusy(null);
    if (error) {
      setFormError(friendlyError(error));
      return;
    }
    setErrors({});
    setCode('');
    setCooldown(RESEND_SECONDS);
    setStep('code');
    if (again) setInfo('We sent a new code. Use the one in the newest email.');
  }

  function validateNewPassword() {
    const found = {};
    if (!verified && !/^\d{6,10}$/.test(code)) found.code = 'Enter the 6-digit code from the email.';
    const weak = passwordProblem(password, email);
    if (weak) found.password = weak;
    if (confirm !== password) found.confirm = 'The passwords do not match.';
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  async function handleSave() {
    setFormError('');
    setInfo('');
    if (!validateNewPassword()) return;
    setBusy('save');
    if (!verified) {
      const { error } = await verifyResetCode(email, code);
      if (error) {
        setBusy(null);
        setErrors({ code: friendlyError(error) });
        return;
      }
      verifiedRef.current = true;
      setVerified(true);
    }
    const { error } = await saveNewPassword(password);
    setBusy(null);
    if (error) {
      // The code was already used, so only the password has to change.
      setFormError(friendlyError(error));
      return;
    }
    setStep('done');
  }

  async function changeEmail() {
    if (verifiedRef.current) {
      verifiedRef.current = false;
      await cancelRecovery();
    }
    setVerified(false);
    setFormError('');
    setInfo('');
    setErrors({});
    setCode('');
    setStep('email');
  }

  function openApp() {
    finishedRef.current = true;
    // The root layout switches to the app by itself (app/_layout.js).
    finishRecovery();
  }

  function backToLogin() {
    if (router.canGoBack()) router.back();
    else router.replace('/login');
  }

  if (step === 'done') {
    return (
      <Screen contentStyle={styles.centered}>
        <FadeIn style={styles.done}>
          <SuccessCheck />
          <Text style={styles.doneTitle}>Password changed</Text>
          <Text style={styles.doneText}>
            You are now logged in. Use your new password the next time you log in, on any device.
          </Text>
        </FadeIn>
        <Button title="Continue" onPress={openApp} />
      </Screen>
    );
  }

  if (step === 'email') {
    return (
      <Screen>
        <FadeIn>
          <Text style={styles.intro}>
            Enter the email you use for FunRun Tracker. We will email you a 6-digit code to reset
            your password.
          </Text>
        </FadeIn>

        <FadeIn delay={60}>
          <Card>
            <Notice type="error" message={formError} />
            <TextField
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
              returnKeyType="send"
              onSubmitEditing={() => sendCode()}
            />
            <Button title="Send code" icon={Mail} onPress={() => sendCode()} loading={busy === 'send'} />
          </Card>
        </FadeIn>

        <FadeIn delay={120}>
          <Button title="Back to log in" variant="ghost" onPress={backToLogin} />
        </FadeIn>
      </Screen>
    );
  }

  // step === 'code'
  return (
    <Screen>
      <FadeIn>
        <Notice
          type="info"
          message={`If ${email.trim()} has a FunRun Tracker account, we sent it a 6-digit code. Check your inbox and spam folder. The code works for 1 hour.`}
        />
      </FadeIn>

      <FadeIn delay={60}>
        <Card>
          <Notice type="error" message={formError} />
          <Notice type="success" message={info} />
          {verified ? (
            <Notice type="success" message="Code accepted. Now choose your new password." />
          ) : (
            <TextField
              label="Code from the email"
              icon={KeyRound}
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 10))}
              error={errors.code}
              placeholder="123456"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
          )}
          <TextField
            ref={passwordRef}
            label="New password"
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
            label="Confirm new password"
            icon={Lock}
            value={confirm}
            onChangeText={setConfirm}
            error={errors.confirm}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSave}
          />
          <Button title="Save new password" onPress={handleSave} loading={busy === 'save'} />
        </Card>
      </FadeIn>

      <FadeIn delay={120} style={styles.links}>
        {!verified ? (
          <Button
            title={cooldown > 0 ? `Send a new code in ${cooldown} s` : 'Send a new code'}
            icon={RefreshCw}
            variant="ghost"
            onPress={() => sendCode(true)}
            disabled={cooldown > 0}
            loading={busy === 'resend'}
          />
        ) : null}
        <Button title="Use a different email" variant="ghost" onPress={changeEmail} />
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    ...type.body,
    color: colors.textSecondary,
  },
  links: {
    gap: spacing.xs,
  },
  centered: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  done: {
    alignItems: 'center',
    gap: spacing.md,
  },
  doneTitle: {
    ...type.title,
    color: colors.text,
    textAlign: 'center',
  },
  doneText: {
    ...type.body,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 360,
  },
});
