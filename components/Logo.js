import { Footprints } from './icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, type } from '../lib/theme';

// FunRun Tracker logo. size: 'large' (login, splash) or 'small' (sidebar).
export default function Logo({ size = 'large', showName = true }) {
  const large = size === 'large';
  return (
    <View style={[styles.row, large && styles.column]}>
      <View style={[styles.tile, large ? styles.tileLarge : styles.tileSmall]}>
        <Footprints size={large ? 30 : 20} color={colors.primary} />
      </View>
      {showName ? (
        <Text style={large ? styles.nameLarge : styles.nameSmall}>FunRun Tracker</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  column: {
    flexDirection: 'column',
    gap: 14,
  },
  tile: {
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLarge: {
    width: 64,
    height: 64,
    borderRadius: radius.xl,
  },
  tileSmall: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
  },
  nameLarge: {
    ...type.display,
    color: colors.text,
  },
  nameSmall: {
    ...type.heading,
    color: colors.text,
  },
});
