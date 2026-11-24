// Root layout: loads the fonts (only the five weights in use) and picks the
// stack: login, sign up, and forgot password when logged out; the app when
// logged in.
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ErrorView, SplashView } from '../components/StateViews';
import { useReduceMotion } from '../lib/animation';
import { AuthProvider, useAuth } from '../lib/auth';
import { friendlyError } from '../lib/errors';
import { stackAnimation, topBarOptions } from '../lib/navigationStyle';
import { colors } from '../lib/theme';

export default function RootLayout() {
  // If the font cannot load, the app still starts with the system font.
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  return (
    <AuthProvider>
      <StatusBar style="dark" />
      {fontsLoaded || fontError ? <RootNavigator /> : <SplashView />}
    </AuthProvider>
  );
}

function RootNavigator() {
  const { ready, session, profile, profileError, refreshProfile, signOut, recovering } = useAuth();
  const reduceMotion = useReduceMotion();

  // During password recovery the reset code already created a session; keep
  // the Forgot password screen until the new password is saved.
  if (!ready && !recovering) {
    return <SplashView />;
  }

  // Logged in, but the profile could not be loaded (for example, no internet).
  if (session && !profile && !recovering) {
    return (
      <ErrorView
        fullScreen
        message={friendlyError(profileError)}
        onRetry={refreshProfile}
        secondaryLabel="Log out"
        onSecondary={signOut}
      />
    );
  }

  const loggedIn = !!session && !recovering;

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.canvas },
        ...stackAnimation(reduceMotion),
      }}
    >
      {/* Everything after logging in lives in app/(app)/ (see its _layout.js). */}
      <Stack.Protected guard={loggedIn}>
        <Stack.Screen name="(app)" options={{ headerShown: false, animation: 'fade' }} />
      </Stack.Protected>

      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen name="login" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="signup" options={{ title: 'Create account', ...topBarOptions('/login') }} />
        <Stack.Screen
          name="forgot-password"
          options={{ title: 'Reset password', ...topBarOptions('/login') }}
        />
      </Stack.Protected>
    </Stack>
  );
}
