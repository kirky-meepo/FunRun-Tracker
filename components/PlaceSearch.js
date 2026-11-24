// Venue search with a dropdown of Philippine places (Geoapify autocomplete).
// Calls onSelect({ name, address, latitude, longitude }).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { searchPlaces } from '../lib/maps';
import { colors, radius, shadow, spacing, type } from '../lib/theme';
import { MapPin, Search } from './icons';
import TextField from './TextField';

const MIN_LETTERS = 3;
const WAIT_MS = 400; // wait until the organizer stops typing before searching

export default function PlaceSearch({ onSelect, label = 'Find the venue', placeholder = 'Type a place, for example Rizal Park' }) {
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState([]);
  const [status, setStatus] = useState('idle'); // idle, searching, done, error
  const [message, setMessage] = useState('');
  const latestSearch = useRef(0);

  useEffect(() => {
    const text = query.trim();
    latestSearch.current += 1;
    const searchNumber = latestSearch.current;

    if (text.length < MIN_LETTERS) {
      setPlaces([]);
      setStatus('idle');
      return undefined;
    }

    setStatus('searching');
    const timer = setTimeout(async () => {
      const { data, error } = await searchPlaces(text);
      // Ignore an older search that finished after a newer one started.
      if (searchNumber !== latestSearch.current) return;
      setPlaces(data);
      setStatus(error ? 'error' : 'done');
      setMessage(error ? error.message : '');
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [query]);

  function choose(place) {
    onSelect(place);
    setQuery('');
  }

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        icon={Search}
        value={query}
        onChangeText={setQuery}
        placeholder={placeholder}
        autoCorrect={false}
        hint={status === 'idle' ? 'Type at least 3 letters, then pick the place from the list.' : undefined}
      />

      {status === 'searching' ? (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.statusText}>Searching…</Text>
        </View>
      ) : null}
      {status === 'error' ? <Text style={styles.errorText}>{message}</Text> : null}
      {status === 'done' && places.length === 0 ? (
        <Text style={styles.statusText}>No places found. Try another name, or fill in the venue below.</Text>
      ) : null}

      {status === 'done' && places.length > 0 ? (
        <View style={styles.list} accessibilityRole="list">
          {places.map((place, index) => (
            <Pressable
              key={place.id || `${place.latitude},${place.longitude}`}
              onPress={() => choose(place)}
              accessibilityRole="button"
              accessibilityLabel={`${place.name}, ${place.address}`}
              style={({ hovered, pressed }) => [
                styles.item,
                index > 0 && styles.itemDivider,
                (hovered || pressed) && styles.itemActive,
              ]}
            >
              <MapPin size={18} color={colors.primary} />
              <View style={styles.itemText}>
                <Text style={styles.itemName} numberOfLines={1}>
                  {place.name}
                </Text>
                <Text style={styles.itemAddress} numberOfLines={2}>
                  {place.address}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusText: {
    ...type.caption,
    color: colors.textSecondary,
  },
  errorText: {
    ...type.caption,
    color: colors.danger,
  },
  list: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    ...shadow.raised,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  itemDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemActive: {
    backgroundColor: colors.primarySoft,
  },
  itemText: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    ...type.bodyStrong,
    color: colors.text,
  },
  itemAddress: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
