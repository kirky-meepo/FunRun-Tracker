import { StyleSheet, Text, View } from 'react-native';
import { formatBib } from '../lib/format';
import { colors, radius, spacing, type } from '../lib/theme';
import Badge from './Badge';
import Card from './Card';
import { Gift } from './icons';

// Read-only "Raffle prizes" card for runners: what can be won and, once drawn,
// who won. `prizes` are prize_board rows (lib/prizes.js); callers show it only
// when the event has prizes.
export default function PrizeList({ prizes }) {
  return (
    <Card title="Raffle prizes">
      <Text style={styles.note}>Winners are drawn at random from the checked-in runners on race day.</Text>
      {prizes.map((prize) => (
        <View key={prize.prize_id} style={[styles.row, prize.is_mine && styles.rowMine]}>
          <View style={styles.icon}>
            <Gift size={20} color={colors.accentStrong} />
          </View>
          <View style={styles.text}>
            <Text style={styles.name}>{prize.name}</Text>
            {prize.sponsor ? <Text style={styles.meta}>Sponsored by {prize.sponsor}</Text> : null}
            {prize.winner_bib !== null ? (
              <Text style={styles.winner}>
                Winner: #{formatBib(prize.winner_bib)} {prize.winner_name || 'Runner'}
              </Text>
            ) : null}
            {prize.redraw_count > 0 ? (
              <Text style={styles.meta}>Redrawn {prize.redraw_count === 1 ? 'once' : `${prize.redraw_count} times`}</Text>
            ) : null}
          </View>
          {prize.is_mine ? <Badge label="You won!" tone="success" /> : null}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  note: {
    ...type.caption,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.canvas,
  },
  rowMine: {
    backgroundColor: colors.primarySoft,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    ...type.bodyStrong,
    color: colors.text,
  },
  meta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  winner: {
    ...type.caption,
    color: colors.text,
  },
});
