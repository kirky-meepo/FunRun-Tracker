// Static map image (Geoapify, see lib/maps.js) with pins or a route.
// Falls back to a placeholder when there is no key or the image fails.
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { routeMapUrl, staticMapUrl } from '../lib/maps';
import { colors, radius, spacing, type } from '../lib/theme';
import { MapPin } from './icons';

// imageSize: the picture Geoapify draws (it is cropped to fill the box).
// route: draw this race route instead of a single pin (see lib/maps.js).
// finish ({ latitude, longitude }) and stations add their pins to the map.
export default function MapImage({ latitude, longitude, route, finish, stations, height = 180, imageSize, label, note, style }) {
  const url = route
    ? routeMapUrl(route, { ...imageSize, stations })
    : staticMapUrl(Number(latitude), Number(longitude), { ...imageSize, finish, stations });
  const [failedUrl, setFailedUrl] = useState(null);
  const showImage = url && failedUrl !== url;

  return (
    <View style={[styles.box, { height }, style]}>
      {showImage ? (
        <Image
          source={{ uri: url }}
          style={styles.image}
          resizeMode="cover"
          onError={() => setFailedUrl(url)}
          accessibilityLabel={label ? `Map of ${label}` : 'Map'}
        />
      ) : (
        <View style={styles.fallback}>
          <View style={styles.pinCircle}>
            <MapPin size={22} color={colors.primary} />
          </View>
          {label ? <Text style={styles.label} numberOfLines={1}>{label}</Text> : null}
          {note ? <Text style={styles.note}>{note}</Text> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.subtle,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.md,
  },
  pinCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...type.bodyStrong,
    color: colors.text,
    textAlign: 'center',
  },
  note: {
    ...type.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
