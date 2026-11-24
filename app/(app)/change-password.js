// Change password: verifies the current password first (lib/auth.js).
import { useRouter } from 'expo-router';
import { Lock } from '../../components/icons';
import { useRef, useState } from 'react';
import Button from '../../components/Button';
import Card from '../../components/Card';
import FadeIn from '../../components/FadeIn';
import Notice from '../../components/Notice';
import Screen from '../../components/Screen';
import TextField from '../../components/TextField';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { PASSWORD_HINT, passwordProblem } from '../../lib/validation';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { changePassword, user } = useAuth();
  const newRef = useRef(null);
  const confirmRef = useRef(null);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  function validate() {
    const found = {};
    if (!current) found.current = 'Enter your current password.';
    const weak = passwordProblem(next, user?.email);
    if (weak) found.next = weak;
    else if (next === current) found.next = 'Choose a password different from your current one.';
    if (confirm !== next) found.confirm = 'The passwords do not match.';
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  async function handleSubmit() {
    setFormError('');
    if (!validate()) return;
    setBusy(true);
    const { error } = await changePassword(current, next);
    setBusy(false);
    if (error) {
      setFormError(friendlyError(error));
      return;
    }
    setCurrent('');
    setNext('');
    setConfirm('');
    setDone(true);
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  }

  if (done) {
    return (
      <Screen>
        <Notice type="success" message="Your password was changed. Use the new password next time you log in." />
        <Button title="Back to profile" onPress={goBack} />
      </Screen>
    );
  }

  return (
    <Screen>
      <FadeIn>
        <Card>
          <Notice type="error" message={formError} />
          <TextField
            label="Current password"
            icon={Lock}
            value={current}
            onChangeText={setCurrent}
            error={errors.current}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="next"
            onSubmitEditing={() => newRef.current?.focus()}
          />
          <TextField
            ref={newRef}
            label="New password"
            icon={Lock}
            value={next}
            onChangeText={setNext}
            error={errors.next}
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
            onSubmitEditing={handleSubmit}
          />
          <Button title="Change password" onPress={handleSubmit} loading={busy} />
        </Card>
      </FadeIn>
    </Screen>
  );
}
