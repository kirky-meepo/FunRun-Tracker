import { CircleAlert, CircleCheck, CircleX, Info } from './icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, sizes, spacing, type } from '../lib/theme';
import FadeIn from './FadeIn';

const TYPES = {
  info: { Icon: Info, color: colors.info, background: colors.infoSoft },
  success: { Icon: CircleCheck, color: colors.primaryStrong, background: colors.primarySoft },
  warning: { Icon: CircleAlert, color: colors.warning, background: colors.warningSoft },
  error: { Icon: CircleX, color: colors.danger, background: colors.dangerSoft },
};

// Message box (info, success, warning, error) with an optional bold title line;
// children render below it.
export default function Notice({ type: kind = 'info', title, message, children }) {
  const look = TYPES[kind] || TYPES.info;
  if (!title && !message && !children) return null;
  const { Icon } = look;

  return (
    <FadeIn>
      <View
        style={[styles.box, { backgroundColor: look.background }]}
        accessibilityRole={kind === 'error' ? 'alert' : undefined}
      >
        <Icon size={sizes.iconSmall} color={look.color} />
        <View style={styles.body}>
          {title || message ? (
            <Text style={[styles.text, { color: look.color }]}>
              {title ? <Text style={styles.title}>{message ? `${title}\n` : title}</Text> : null}
              {message}
            </Text>
          ) : null}
          {children}
        </View>
      </View>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: 10,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: 'flex-start',
  },
  body: {
    flex: 1,
    gap: spacing.md,
  },
  text: {
    ...type.caption,
    lineHeight: 20,
  },
  title: {
    fontFamily: fonts.bold,
  },
});
