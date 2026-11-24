// Fallback for unknown routes (replaces Expo's "Unmatched Route" page).
import { Stack, useRouter } from 'expo-router';
import Button from '../components/Button';
import { CircleAlert } from '../components/icons';
import Screen from '../components/Screen';
import { EmptyView } from '../components/StateViews';

export default function NotFoundScreen() {
  const router = useRouter();

  return (
    <Screen safeArea={['top', 'bottom']} contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <Stack.Screen options={{ headerShown: false, title: 'Page not found' }} />
      <EmptyView
        icon={CircleAlert}
        title="Page not found"
        message="This page does not exist. It may have moved, or the link has a typo."
      >
        <Button title="Go to the home screen" onPress={() => router.replace('/')} />
      </EmptyView>
    </Screen>
  );
}
