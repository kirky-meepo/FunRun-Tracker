import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, type } from '../lib/theme';
import FadeIn from './FadeIn';

// Tab screen title with optional subtitle and action button.
export default function PageHeader({ title, subtitle, action }) {
  return (
    <FadeIn style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...type.display,
    color: colors.text,
  },
  subtitle: {
    ...type.body,
    color: colors.textSecondary,
  },
});
