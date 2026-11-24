import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, type } from '../lib/theme';

const TONES = {
  neutral: { background: colors.subtle, text: colors.textSecondary },
  success: { background: colors.primarySoft, text: colors.primaryStrong },
  warning: { background: colors.warningSoft, text: colors.warning },
  danger: { background: colors.dangerSoft, text: colors.danger },
  info: { background: colors.infoSoft, text: colors.info },
  accent: { background: colors.accentSoft, text: colors.accentStrong },
};

// Design system "Badge": a small pill. Tones: neutral, success, warning,
// danger, info, accent.
export default function Badge({ label, tone = 'neutral', style }) {
  const look = TONES[tone] || TONES.neutral;
  return (
    <View style={[styles.badge, { backgroundColor: look.background }, style]}>
      <Text style={[styles.text, { color: look.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  text: {
    ...type.small,
  },
});
