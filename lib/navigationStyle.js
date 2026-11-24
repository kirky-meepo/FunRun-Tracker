// Stack screen header: round back button and centred title.
import BackButton from '../components/BackButton';
import { colors, motion, type } from './theme';

// fallback: back-button target when there is no history.
export function topBarOptions(fallback = '/') {
  return {
    headerStyle: { backgroundColor: colors.canvas },
    headerTintColor: colors.text,
    headerTitleAlign: 'center',
    headerTitleStyle: { ...type.heading, color: colors.text },
    headerShadowVisible: false,
    headerBackVisible: false,
    headerLeft: () => <BackButton fallback={fallback} />,
  };
}

// 300 ms slide from the right; fade when "reduce motion" is on.
export function stackAnimation(reduceMotion) {
  return {
    animation: reduceMotion ? 'fade' : 'slide_from_right',
    animationDuration: motion.screen,
  };
}
