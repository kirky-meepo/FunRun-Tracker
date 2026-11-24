import { useRouter } from 'expo-router';
import { ChevronLeft } from './icons';
import { Pressable, StyleSheet } from 'react-native';
import { colors, sizes } from '../lib/theme';

// Round 40px back button. Goes to `fallback` when there is no history
// (a page opened directly from a link).
export default function BackButton({ fallback = '/' }) {
  const router = useRouter();

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  }

  return (
    <Pressable
      onPress={goBack}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      hitSlop={6}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <ChevronLeft size={sizes.iconSmall + 2} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: sizes.iconButton / 2,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.border,
  },
});
