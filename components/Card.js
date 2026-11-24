import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow, spacing, type } from '../lib/theme';

// White card with a hairline border and soft shadow; optional heading.
export default function Card({ title, children, style }) {
  return (
    <View style={[styles.card, style]}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.card,
    gap: spacing.lg,
    ...shadow.card,
  },
  title: {
    ...type.heading,
    color: colors.text,
  },
});
