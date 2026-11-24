import { StyleSheet, Text, View } from 'react-native';
import { dateBlock } from '../lib/format';
import { colors, radius, type } from '../lib/theme';

// The small "NOV / 27" block on event cards and rows.
// tone 'accent' (peach, event cards) or 'brand' (soft green, registration rows).
export default function DateBlock({ iso, tone = 'accent', size = 56 }) {
  const { month, day } = dateBlock(iso);
  const brand = tone === 'brand';
  return (
    <View
      style={[
        styles.block,
        { width: size, height: size, backgroundColor: brand ? colors.primarySoft : colors.accentSoft },
      ]}
    >
      <Text style={[styles.month, { color: brand ? colors.primaryStrong : colors.accentStrong }]}>{month}</Text>
      <Text style={styles.day}>{day}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  month: {
    ...type.overline,
  },
  day: {
    ...type.title,
    color: colors.text,
  },
});
