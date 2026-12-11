import { StyleSheet, Text, View } from 'react-native';
import { SHIRT_SIZES } from '../lib/status';
import { colors, spacing, type } from '../lib/theme';
import Card from './Card';

// One table row: a label, one cell per shirt size, and the row total.
function Row({ label, cells, total, head = false, strong = false }) {
  const cellStyle = head ? styles.headCell : strong ? styles.strongCell : styles.cell;
  return (
    <View style={[styles.row, head && styles.headRow, strong && styles.totalRow]}>
      <Text style={[styles.label, cellStyle]}>{label}</Text>
      {cells.map((cell, index) => (
        <Text key={index} style={[styles.number, cellStyle]}>
          {cell}
        </Text>
      ))}
      <Text style={[styles.number, head ? styles.headCell : styles.strongCell]}>{total}</Text>
    </View>
  );
}

// "Shirts to order": active registrations per category and shirt size, with
// totals. categories: the event's categories; participants: all registrations.
export default function ShirtCounts({ categories, participants }) {
  const active = participants.filter((p) => p.status === 'registered');
  const count = (test) => active.filter(test).length;

  return (
    <Card title="Shirts to order">
      <View>
        <Row label="Category" cells={SHIRT_SIZES} total="Total" head />
        {categories.map((category) => {
          const mine = (p) => p.category_id === category.category_id;
          return (
            <Row
              key={category.category_id}
              label={category.name}
              cells={SHIRT_SIZES.map((size) => count((p) => mine(p) && p.shirt_size === size) || '–')}
              total={count(mine)}
            />
          );
        })}
        <Row
          label="Total"
          cells={SHIRT_SIZES.map((size) => count((p) => p.shirt_size === size) || '–')}
          total={active.length}
          strong
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headRow: {
    paddingTop: 0,
  },
  totalRow: {
    borderBottomWidth: 0,
  },
  // The name takes what is left; the 7 number columns stay narrow for phones.
  label: {
    flex: 1,
    minWidth: 0,
  },
  number: {
    width: 32,
    textAlign: 'right',
  },
  headCell: {
    ...type.small,
    color: colors.textSecondary,
  },
  cell: {
    ...type.caption,
    color: colors.text,
  },
  strongCell: {
    ...type.small,
    color: colors.text,
  },
});
