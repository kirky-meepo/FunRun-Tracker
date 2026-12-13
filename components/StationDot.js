import { StyleSheet, Text, View } from 'react-native';
import { MARKER_LOOKS } from '../lib/maps';
import { colors, type } from '../lib/theme';

// Round badge with the letter and color the map uses for a pin: 'start',
// 'finish', or a station type (water, aid, kit, toilet, parking).
export default function StationDot({ kind, size = 24 }) {
  const look = MARKER_LOOKS[kind] || MARKER_LOOKS.start;
  return (
    <View
      style={[styles.dot, { width: size, height: size, borderRadius: size / 2, backgroundColor: look.color }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={styles.letter}>{look.letter}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    ...type.small,
    color: colors.textOnBrand,
  },
});
