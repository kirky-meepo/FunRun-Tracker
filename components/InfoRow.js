import { StyleSheet, Text, View } from 'react-native';
import { colors, sizes, spacing, type } from '../lib/theme';

// Icon with one or two lines of text (date, venue, deadline).
export default function InfoRow({ icon: Icon, text, subtext, compact = false }) {
  return (
    <View style={styles.row}>
      <Icon size={compact ? 16 : sizes.iconSmall} color={colors.textSecondary} />
      <View style={styles.text}>
        <Text style={compact ? styles.compactText : styles.mainText}>{text}</Text>
        {subtext ? <Text style={styles.subtext}>{subtext}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  mainText: {
    ...type.body,
    color: colors.text,
  },
  compactText: {
    ...type.caption,
    color: colors.textSecondary,
  },
  subtext: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
