// Log in (R02).
import { useRouter } from 'expo-router';
import { Lock, Mail } from '../components/icons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Button from '../components/Button';
import Card from '../components/Card';
import FadeIn from '../components/FadeIn';
import Logo from '../components/Logo';
import Notice from '../components/Notice';
import Screen from '../components/Screen';
import TextField from '../components/TextField';
import { useAuth } from '../lib/auth';
import { friendlyError } from '../lib/errors';
import { colors, spacing, type } from '../lib/theme';
import { isValidEmail } from '../lib/validation';

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const passwordRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  function validate() {
    const found = {};
    if (!email.trim()) found.email = 'Enter your email.';
    else if (!isValidEmail(email)) found.email = 'That email address does not look right.';
    if (!password) found.password = 'Enter your password.';
    setErrors(found);
    return Object.keys(found).length === 0;
  }

  async function handleLogin() {
    setFormError('');
    if (!validate()) return;
    setBusy(true);
    const { error } = await signIn(email, password);
    // On success the root layout switches to the app by itself.
    if (error) {
      setFormError(friendlyError(error));
      setBusy(false);
    }
  }

  return (
    <Screen safeArea={['top', 'bottom']} contentStyle={styles.centered}>
      <FadeIn style={styles.brand}>
        <Logo />
        <Text style={styles.tagline}>
          Find fun runs, register in minutes, and keep your race ticket on your phone.
        </Text>
      </FadeIn>

      <FadeIn delay={100}>
        <Card>
          <Text style={styles.cardTitle}>Log in</Text>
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
            placeholder="Your password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={handleLogin}
          />
          <Pressable
            onPress={() => router.push('/forgot-password')}
            accessibilityRole="button"
            hitSlop={8}
            style={({ hovered, pressed }) => [styles.forgot, (hovered || pressed) && styles.forgotActive]}
          >
            <Text style={styles.forgotText}>Forgot password?</Text>
          </Pressable>
          <Button title="Log in" onPress={handleLogin} loading={busy} />
        </Card>
      </FadeIn>

      <FadeIn delay={200}>
        <View style={styles.footer}>
          <Text style={styles.footerText}>New to FunRun Tracker?</Text>
          <Button title="Create an account" variant="ghost" onPress={() => router.push('/signup')} />
        </View>
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  brand: {
    alignItems: 'center',
    gap: spacing.md,
  },
  tagline: {
    ...type.body,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  cardTitle: {
    ...type.title,
    color: colors.text,
  },
  // "Forgot password?" sits under the password field, on the right.
  forgot: {
    alignSelf: 'flex-end',
    marginTop: -spacing.sm,
  },
  forgotActive: {
    opacity: 0.7,
  },
  forgotText: {
    ...type.small,
    color: colors.primary,
  },
  footer: {
    alignItems: 'center',
  },
  footerText: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
