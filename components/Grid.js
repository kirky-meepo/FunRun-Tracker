// Responsive card grid: 1, 2, or 3 columns based on its own measured width.
import { Children, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../lib/theme';

function columnsFor(width, maxColumns) {
  if (width >= 900) return Math.min(3, maxColumns);
  if (width >= 560) return Math.min(2, maxColumns);
  return 1;
}

export default function Grid({ children, maxColumns = 3, gap = spacing.lg }) {
  const [width, setWidth] = useState(0);
  const columns = columnsFor(width, maxColumns);
  const itemWidth = width > 0 ? (width - gap * (columns - 1)) / columns : '100%';

  return (
    <View style={[styles.grid, { gap }]} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {Children.toArray(children).map((child, index) => (
        <View key={child.key ?? index} style={{ width: itemWidth }}>
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
