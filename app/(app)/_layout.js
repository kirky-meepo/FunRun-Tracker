// Logged-in stack. Role-specific screens are wrapped in Stack.Protected; the
// database enforces the same rules (03_security.sql).
import { Stack } from 'expo-router';
import { useReduceMotion } from '../../lib/animation';
import { useAuth } from '../../lib/auth';
import { stackAnimation, topBarOptions } from '../../lib/navigationStyle';
import { colors } from '../../lib/theme';

export default function AppLayout() {
  const { isOrganizer } = useAuth();
  const reduceMotion = useReduceMotion();

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.canvas },
        ...stackAnimation(reduceMotion),
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="change-password" options={{ title: 'Change password', ...topBarOptions('/profile') }} />
      {/* Leaderboard: runners open it from Results, organizers after publishing. */}
      <Stack.Screen name="results/[id]" options={{ title: 'Leaderboard', ...topBarOptions('/') }} />

      {/* Runner screens */}
      <Stack.Protected guard={!isOrganizer}>
        <Stack.Screen name="event/[id]/index" options={{ title: 'Event details', ...topBarOptions('/') }} />
        <Stack.Screen name="event/[id]/register" options={{ title: 'Register', ...topBarOptions('/') }} />
        <Stack.Screen
          name="registration/[id]/index"
          options={{ title: 'My registration', ...topBarOptions('/my-runs') }}
        />
        <Stack.Screen
          name="registration/[id]/edit"
          options={{ title: 'Edit registration', ...topBarOptions('/my-runs') }}
        />
        {/* No header: the screen has its own back button, so printing leaves it out. */}
        <Stack.Screen name="certificate/[id]" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Organizer screens */}
      <Stack.Protected guard={isOrganizer}>
        <Stack.Screen name="manage/new" options={{ title: 'New event', ...topBarOptions('/organizer') }} />
        <Stack.Screen name="manage/[id]/index" options={{ title: 'Event', ...topBarOptions('/organizer') }} />
        <Stack.Screen name="manage/[id]/edit" options={{ title: 'Edit event', ...topBarOptions('/organizer') }} />
        <Stack.Screen
          name="manage/[id]/route/[categoryId]"
          options={{ title: 'Race route', ...topBarOptions('/organizer') }}
        />
        <Stack.Screen
          name="manage/[id]/participants"
          options={{ title: 'Participants', ...topBarOptions('/organizer') }}
        />
        <Stack.Screen
          name="manage/[id]/participant/[registrationId]"
          options={{ title: 'Participant', ...topBarOptions('/organizer') }}
        />
        <Stack.Screen
          name="manage/[id]/results"
          options={{ title: 'Enter results', ...topBarOptions('/encode-results') }}
        />
        <Stack.Screen name="manage/[id]/prizes" options={{ title: 'Raffle prizes', ...topBarOptions('/organizer') }} />
      </Stack.Protected>
    </Stack>
  );
}
