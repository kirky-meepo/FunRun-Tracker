import { StyleSheet, View } from 'react-native';
import { SHIRT_SIZES } from '../lib/status';
import { spacing } from '../lib/theme';
import Chip from './Chip';

// Shirt size chips: XS, S, M, L, XL, XXL (the sizes the database accepts).
export default function ShirtSizePicker({ value, onChange }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {SHIRT_SIZES.map((size) => (
        <Chip key={size} label={size} selected={value === size} onPress={() => onChange(size)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
