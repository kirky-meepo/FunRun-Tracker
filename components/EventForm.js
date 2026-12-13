// Create/edit event form: details, dates, venue and coordinates, finish line,
// stations, payment and race-day texts, categories. onSave receives the
// cleaned values.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cleanStations, STATION_TYPES, stationLabel, validateStations } from '../lib/stations';
import { colors, radius, spacing, type } from '../lib/theme';
import { LIMITS, MAX_STATIONS } from '../lib/validation';
import Button from './Button';
import Card from './Card';
import Chip from './Chip';
import DateTimeField from './DateTimeField';
import { Check, Plus, X } from './icons';
import MapImage from './MapImage';
import Notice from './Notice';
import PlaceSearch from './PlaceSearch';
import Screen from './Screen';
import StationDot from './StationDot';
import TextField from './TextField';

let nextKey = 1;
function newCategory(values = {}) {
  return { key: `new-${nextKey++}`, category_id: null, name: '', distance_km: '', slot_limit: '', fee: '0', active: 0, ...values };
}

// Category rows from the category_slots view -> form rows (all text fields).
function toFormCategories(categories) {
  return categories.map((category) => ({
    key: category.category_id,
    category_id: category.category_id,
    name: category.name,
    distance_km: String(Number(category.distance_km)),
    slot_limit: String(category.slot_limit),
    fee: String(Number(category.fee)),
    active: category.active_registrations,
    original: category,
  }));
}

// "14.5826, 120.9787" (copied from Google Maps) -> { latitude, longitude }
function parseCoordinates(text) {
  const parts = text.split(/[\s,]+/).filter(Boolean).map(Number);
  if (parts.length !== 2 || parts.some((part) => Number.isNaN(part))) return null;
  const [latitude, longitude] = parts;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

// Multi-line text with a "12 / 500" counter under it.
function CountedTextField({ value, limit, ...fieldProps }) {
  return (
    <View style={styles.counted}>
      <TextField value={value} maxLength={limit} multiline numberOfLines={4} {...fieldProps} />
      <Text style={styles.counter}>
        {value.length} / {limit}
      </Text>
    </View>
  );
}

export default function EventForm({ event, submitLabel, onSave, isNew }) {
  const [name, setName] = useState(event?.name || '');
  const [description, setDescription] = useState(event?.description || '');
  const [startAt, setStartAt] = useState(event ? new Date(event.start_at) : null);
  const [deadline, setDeadline] = useState(event ? new Date(event.registration_deadline) : null);
  const [venueName, setVenueName] = useState(event?.venue_name || '');
  const [venueAddress, setVenueAddress] = useState(event?.venue_address || '');
  const [coordinates, setCoordinates] = useState(event ? `${event.latitude}, ${event.longitude}` : '');
  // Finish line: empty means runners finish at the start line.
  const [finishElsewhere, setFinishElsewhere] = useState(event?.finish_latitude != null);
  const [finishName, setFinishName] = useState(event?.finish_name || '');
  const [finishAddress, setFinishAddress] = useState(event?.finish_address || '');
  const [finishCoordinates, setFinishCoordinates] = useState(
    event?.finish_latitude != null ? `${event.finish_latitude}, ${event.finish_longitude}` : ''
  );
  const [stations, setStations] = useState(() =>
    (event?.stations || []).map((station) => ({ ...station, key: `station-${nextKey++}` }))
  );
  const [stationType, setStationType] = useState(STATION_TYPES[0].value);
  const [stationCoordinates, setStationCoordinates] = useState('');
  const [stationName, setStationName] = useState('');
  const [stationError, setStationError] = useState('');
  const [paymentInstructions, setPaymentInstructions] = useState(event?.payment_instructions || '');
  const [raceDayInfo, setRaceDayInfo] = useState(event?.race_day_info || '');
  const [categories, setCategories] = useState(
    event?.categories?.length ? toFormCategories(event.categories) : [newCategory({ name: '5K', distance_km: '5' })]
  );
  const [removedIds, setRemovedIds] = useState([]);
  const [errors, setErrors] = useState({});
  const [categoryErrors, setCategoryErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  function updateCategoryField(key, field, value) {
    setCategories((list) => list.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
  }

  function removeCategory(row) {
    setCategories((list) => list.filter((item) => item.key !== row.key));
    if (row.category_id) setRemovedIds((ids) => [...ids, row.category_id]);
  }

  function addStation() {
    const spot = parseCoordinates(stationCoordinates);
    const next = [...stations, { key: `station-${nextKey++}`, type: stationType, ...spot, name: stationName }];
    const problem = spot
      ? validateStations(next)
      : 'Pick a place, or enter latitude and longitude, for example 14.5826, 120.9787.';
    setStationError(problem);
    if (problem) return;
    setStations(next);
    setStationCoordinates('');
    setStationName('');
  }

  function validate() {
    const found = {};
    const now = Date.now();
    if (!name.trim()) found.name = 'Enter the event name.';
    if (!startAt) found.startAt = 'Choose when the race starts.';
    else if (isNew && startAt.getTime() <= now) found.startAt = 'The race must start in the future.';
    if (!deadline) found.deadline = 'Choose the registration deadline.';
    else if (startAt && deadline.getTime() > startAt.getTime()) {
      found.deadline = 'The deadline must be on or before the race start.';
    } else if (isNew && deadline.getTime() <= now) found.deadline = 'The deadline must be in the future.';
    if (!venueName.trim()) found.venueName = 'Enter the venue name.';
    if (!parseCoordinates(coordinates)) {
      found.coordinates = 'Enter latitude and longitude, for example 14.5826, 120.9787.';
    }
    if (finishElsewhere) {
      if (!finishName.trim()) found.finishName = 'Enter the finish line name.';
      if (!parseCoordinates(finishCoordinates)) {
        found.finishCoordinates = 'Enter latitude and longitude, for example 14.5826, 120.9787.';
      }
    }
    const stationsProblem = validateStations(stations);
    if (stationsProblem) found.stations = stationsProblem;
    if (categories.length === 0) found.categories = 'Add at least one race category.';

    const rowErrors = {};
    const seenNames = new Set();
    for (const row of categories) {
      const problems = [];
      const rowName = row.name.trim().toLowerCase();
      const distance = Number(row.distance_km);
      const slots = Number(row.slot_limit);
      const fee = Number(row.fee);
      if (!rowName) problems.push('a name');
      else if (seenNames.has(rowName)) problems.push('a name different from the others');
      seenNames.add(rowName);
      if (!(distance > 0)) problems.push('a distance above 0 km');
      if (!Number.isInteger(slots) || slots < 1) problems.push('a whole number of slots');
      else if (slots < row.active) problems.push(`at least ${row.active} slots (already registered)`);
      if (row.fee.trim() === '' || Number.isNaN(fee) || fee < 0) problems.push('a fee of 0 or more');
      if (problems.length) rowErrors[row.key] = `Needs ${problems.join(', ')}.`;
    }

    setErrors(found);
    setCategoryErrors(rowErrors);
    return Object.keys(found).length === 0 && Object.keys(rowErrors).length === 0;
  }

  async function handleSave() {
    setFormError('');
    if (!validate()) {
      setFormError('Please fix the highlighted fields.');
      return;
    }
    const { latitude, longitude } = parseCoordinates(coordinates);
    // "Finish at the start line" saves all four finish columns as null.
    const finish = finishElsewhere ? parseCoordinates(finishCoordinates) : null;
    const cleanCategories = categories.map((row) => {
      const cleaned = {
        category_id: row.category_id,
        name: row.name.trim(),
        distance_km: Number(row.distance_km),
        slot_limit: Number(row.slot_limit),
        fee: Number(row.fee),
      };
      const original = row.original;
      cleaned.changed =
        !original ||
        original.name !== cleaned.name ||
        Number(original.distance_km) !== cleaned.distance_km ||
        original.slot_limit !== cleaned.slot_limit ||
        Number(original.fee) !== cleaned.fee;
      return cleaned;
    });

    setBusy(true);
    const errorMessage = await onSave({
      fields: {
        name: name.trim(),
        description: description.trim() || null,
        start_at: startAt.toISOString(),
        registration_deadline: deadline.toISOString(),
        venue_name: venueName.trim(),
        venue_address: venueAddress.trim() || null,
        latitude,
        longitude,
        finish_name: finish ? finishName.trim() : null,
        finish_address: finish ? finishAddress.trim() || null : null,
        finish_latitude: finish ? finish.latitude : null,
        finish_longitude: finish ? finish.longitude : null,
        stations: cleanStations(stations),
        payment_instructions: paymentInstructions.trim() || null,
        race_day_info: raceDayInfo.trim() || null,
      },
      categories: cleanCategories,
      removedCategoryIds: removedIds,
    });
    // onSave returns an error message, or nothing when the screen moved on.
    if (errorMessage) {
      setFormError(errorMessage);
      setBusy(false);
    }
  }

  const startSpot = parseCoordinates(coordinates);
  const finishSpot = finishElsewhere ? parseCoordinates(finishCoordinates) : null;

  return (
    <Screen footer={<Button title={submitLabel} icon={Check} onPress={handleSave} loading={busy} />}>
      <Notice type="error" message={formError} />

      <Card title="Event details">
        <TextField
          label="Event name"
          value={name}
          onChangeText={setName}
          error={errors.name}
          maxLength={LIMITS.eventName}
          placeholder="Cebu City Sunrise Run"
        />
        <TextField
          label="Description (optional)"
          value={description}
          onChangeText={setDescription}
          maxLength={LIMITS.description}
          placeholder="Route, race kit, and anything runners should know"
          multiline
          numberOfLines={4}
        />
      </Card>

      <Card title="Date and deadline">
        <DateTimeField label="Race starts" value={startAt} onChange={setStartAt} error={errors.startAt} />
        <DateTimeField
          label="Registration deadline"
          value={deadline}
          onChange={setDeadline}
          error={errors.deadline}
          hint="Runners can register, edit, and cancel until this time."
        />
      </Card>

      <Card title="Venue">
        {/* Picking a place fills in the venue name, address, and coordinates. */}
        <PlaceSearch
          onSelect={(place) => {
            setVenueName((place.name || '').slice(0, LIMITS.venueName));
            setVenueAddress((place.address || '').slice(0, LIMITS.venueAddress));
            setCoordinates(`${place.latitude.toFixed(6)}, ${place.longitude.toFixed(6)}`);
          }}
        />
        <TextField
          label="Venue name"
          value={venueName}
          onChangeText={setVenueName}
          error={errors.venueName}
          maxLength={LIMITS.venueName}
          placeholder="Cebu City Sports Center"
        />
        <TextField
          label="Address (road and area, optional)"
          value={venueAddress}
          onChangeText={setVenueAddress}
          maxLength={LIMITS.venueAddress}
          placeholder="N. Escario Street, Cebu City"
        />
        <TextField
          label="Map location (latitude, longitude)"
          value={coordinates}
          onChangeText={setCoordinates}
          error={errors.coordinates}
          placeholder="14.5826, 120.9787"
          autoCapitalize="none"
          hint="Filled in when you pick a place above. To move the pin to the exact start line: in Google Maps, right-click the spot, click the numbers at the top, and paste them here."
        />
        {parseCoordinates(coordinates) ? (
          <MapImage
            latitude={parseCoordinates(coordinates).latitude}
            longitude={parseCoordinates(coordinates).longitude}
            height={160}
            label={venueName || 'Event location'}
          />
        ) : null}
      </Card>

      <Card title="Finish line">
        <View style={styles.chips} accessibilityRole="radiogroup">
          <Chip label="Finish at the start line" selected={!finishElsewhere} onPress={() => setFinishElsewhere(false)} />
          <Chip label="Finish somewhere else" selected={finishElsewhere} onPress={() => setFinishElsewhere(true)} />
        </View>
        {finishElsewhere ? (
          <>
            <PlaceSearch
              label="Find the finish line"
              onSelect={(place) => {
                setFinishName((place.name || '').slice(0, LIMITS.finishName));
                setFinishAddress((place.address || '').slice(0, LIMITS.finishAddress));
                setFinishCoordinates(`${place.latitude.toFixed(6)}, ${place.longitude.toFixed(6)}`);
              }}
            />
            <TextField
              label="Finish line name"
              value={finishName}
              onChangeText={setFinishName}
              error={errors.finishName}
              maxLength={LIMITS.finishName}
              placeholder="Fuente Osmeña Circle"
            />
            <TextField
              label="Address (road and area, optional)"
              value={finishAddress}
              onChangeText={setFinishAddress}
              maxLength={LIMITS.finishAddress}
              placeholder="Osmeña Boulevard, Cebu City"
            />
            <TextField
              label="Map location (latitude, longitude)"
              value={finishCoordinates}
              onChangeText={setFinishCoordinates}
              error={errors.finishCoordinates}
              placeholder="14.5826, 120.9787"
              autoCapitalize="none"
              hint="Filled in when you pick a place above, or paste the numbers copied from Google Maps."
            />
          </>
        ) : (
          <Text style={styles.categoryNote}>Runners finish at the start line, {venueName.trim() || 'the venue'}.</Text>
        )}
      </Card>

      <Card title="Stations">
        <Text style={styles.categoryNote}>
          {stations.length} of {MAX_STATIONS} stations. Water, first aid, kit claim, toilets, and parking show on the
          event map.
        </Text>
        {errors.stations ? <Text style={styles.error}>{errors.stations}</Text> : null}
        {stations.map((station) => (
          <View key={station.key} style={styles.stationRow}>
            <StationDot kind={station.type} />
            <View style={styles.stationText}>
              <Text style={styles.categoryTitle}>
                {stationLabel(station.type)}
                {station.name?.trim() ? ` · ${station.name.trim()}` : ''}
              </Text>
              <Text style={styles.categoryNote}>
                {Number(station.latitude).toFixed(5)}, {Number(station.longitude).toFixed(5)}
              </Text>
            </View>
            <Pressable
              onPress={() => setStations((list) => list.filter((item) => item.key !== station.key))}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${stationLabel(station.type)} station`}
              hitSlop={8}
              style={styles.removeButton}
            >
              <X size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
        ))}

        <View style={styles.category}>
          <Text style={styles.categoryTitle}>Add a station</Text>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {STATION_TYPES.map((item) => (
              <Chip
                key={item.value}
                label={item.label}
                selected={stationType === item.value}
                onPress={() => setStationType(item.value)}
              />
            ))}
          </View>
          <PlaceSearch
            label="Find the spot"
            onSelect={(place) => {
              setStationCoordinates(`${place.latitude.toFixed(6)}, ${place.longitude.toFixed(6)}`);
              setStationName((current) => current || (place.name || '').slice(0, LIMITS.stationName));
            }}
          />
          <TextField
            label="Map location (latitude, longitude)"
            value={stationCoordinates}
            onChangeText={setStationCoordinates}
            placeholder="14.5826, 120.9787"
            autoCapitalize="none"
            hint="Filled in when you pick a place above, or paste the numbers copied from Google Maps."
          />
          <TextField
            label="Name (optional)"
            value={stationName}
            onChangeText={setStationName}
            maxLength={LIMITS.stationName}
            placeholder="Km 2 water table"
          />
          {stationError ? <Text style={styles.error}>{stationError}</Text> : null}
          <Button
            title="Add station"
            icon={Plus}
            variant="secondary"
            onPress={addStation}
            disabled={stations.length >= MAX_STATIONS}
          />
        </View>
      </Card>

      <Card title="How to pay">
        <CountedTextField
          label="Payment instructions (optional)"
          value={paymentInstructions}
          onChangeText={setPaymentInstructions}
          limit={LIMITS.paymentInstructions}
          placeholder="GCash 0917 123 4567 (Maria Cruz), or pay at the registration booth"
          hint="Where and how runners pay, for example a GCash number or a booth. Shown on the runner's registration slip."
        />
      </Card>

      <Card title="Race-day info">
        <CountedTextField
          label="Race-day info (optional)"
          value={raceDayInfo}
          onChangeText={setRaceDayInfo}
          limit={LIMITS.raceDayInfo}
          placeholder="Parking at the north gate. Gear drop opens at 4:30 AM. Gun start at 5:00 AM."
          hint="Parking, gear drop, start waves. Shown on the event page."
        />
      </Card>

      {startSpot && (finishSpot || stations.length > 0) ? (
        <Card title="Map preview">
          <MapImage
            latitude={startSpot.latitude}
            longitude={startSpot.longitude}
            finish={finishSpot}
            stations={stations}
            height={200}
            label={venueName || 'Event location'}
          />
          <Text style={styles.categoryNote}>S is the start, F the finish line, and the small pins are the stations.</Text>
        </Card>
      ) : null}

      <Card title="Race categories">
        {errors.categories ? <Text style={styles.error}>{errors.categories}</Text> : null}
        {categories.map((row) => (
          <View key={row.key} style={styles.category}>
            <View style={styles.categoryHeader}>
              <Text style={styles.categoryTitle}>{row.name.trim() || 'New category'}</Text>
              {row.active > 0 ? (
                <Text style={styles.categoryNote}>{row.active} registered</Text>
              ) : (
                <Pressable
                  onPress={() => removeCategory(row)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${row.name || 'category'}`}
                  hitSlop={8}
                  style={styles.removeButton}
                >
                  <X size={18} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>
            <View style={styles.fieldRow}>
              <TextField
                label="Name"
                value={row.name}
                onChangeText={(value) => updateCategoryField(row.key, 'name', value)}
                maxLength={LIMITS.categoryName}
                placeholder="5K"
                style={styles.field}
              />
              <TextField
                label="Distance (km)"
                value={row.distance_km}
                onChangeText={(value) => updateCategoryField(row.key, 'distance_km', value)}
                placeholder="5"
                keyboardType="decimal-pad"
                style={styles.field}
              />
            </View>
            <View style={styles.fieldRow}>
              <TextField
                label="Slots"
                value={row.slot_limit}
                onChangeText={(value) => updateCategoryField(row.key, 'slot_limit', value)}
                placeholder="100"
                keyboardType="number-pad"
                style={styles.field}
              />
              <TextField
                label="Fee (₱, 0 = free)"
                value={row.fee}
                onChangeText={(value) => updateCategoryField(row.key, 'fee', value)}
                placeholder="500"
                keyboardType="decimal-pad"
                editable={row.active === 0}
                style={styles.field}
              />
            </View>
            {row.active > 0 ? (
              <Text style={styles.categoryNote}>
                Runners have registered, so the fee is fixed and slots cannot go below {row.active}.
              </Text>
            ) : null}
            {categoryErrors[row.key] ? <Text style={styles.error}>{categoryErrors[row.key]}</Text> : null}
          </View>
        ))}
        <Button title="Add category" icon={Plus} variant="secondary" onPress={() => setCategories((list) => [...list, newCategory()])} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  category: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoryTitle: {
    ...type.bodyStrong,
    color: colors.text,
  },
  categoryNote: {
    ...type.caption,
    color: colors.textSecondary,
  },
  removeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  stationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  stationText: {
    flex: 1,
    gap: 2,
  },
  counted: {
    gap: spacing.xs,
  },
  counter: {
    ...type.caption,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  fieldRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  field: {
    flex: 1,
  },
  error: {
    ...type.caption,
    color: colors.danger,
  },
});
