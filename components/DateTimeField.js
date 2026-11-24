// Date and time field (phones): native date picker, then time picker.
// The web version is DateTimeField.web.js. value/onChange: Date or null.
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, Text, View } from 'react-native';
import { formatDateTime } from '../lib/format';
import { colors, sizes } from '../lib/theme';
import { fieldStyles } from './fieldStyles';
import { CalendarClock } from './icons';

// A sensible starting point: tomorrow at 5:00 AM (fun runs start early).
function defaultDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(5, 0, 0, 0);
  return date;
}

export default function DateTimeField({ label, value, onChange, error, hint, placeholder = 'Choose date and time' }) {
  function openAndroidPickers() {
    DateTimePickerAndroid.open({
      value: value || defaultDate(),
      mode: 'date',
      onChange: (event, pickedDate) => {
        if (event.type !== 'set' || !pickedDate) return;
        // Then ask for the time on that date.
        DateTimePickerAndroid.open({
          value: pickedDate,
          mode: 'time',
          is24Hour: false,
          onChange: (timeEvent, pickedDateTime) => {
            if (timeEvent.type === 'set' && pickedDateTime) onChange(pickedDateTime);
          },
        });
      },
    });
  }

  // iPhone: the compact picker shows inline in the field.
  if (Platform.OS === 'ios') {
    return (
      <View style={fieldStyles.wrap}>
        {label ? <Text style={fieldStyles.label}>{label}</Text> : null}
        <View style={[fieldStyles.box, !!error && fieldStyles.boxError]}>
          <CalendarClock size={sizes.iconSmall} color={colors.textSecondary} />
          <DateTimePicker
            value={value || defaultDate()}
            mode="datetime"
            display="compact"
            onChange={(event, picked) => picked && onChange(picked)}
          />
        </View>
        {error ? <Text style={fieldStyles.error}>{error}</Text> : hint ? <Text style={fieldStyles.hint}>{hint}</Text> : null}
      </View>
    );
  }

  return (
    <View style={fieldStyles.wrap}>
      {label ? <Text style={fieldStyles.label}>{label}</Text> : null}
      <Pressable
        onPress={openAndroidPickers}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${value ? formatDateTime(value) : placeholder}` : placeholder}
        style={[fieldStyles.box, !!error && fieldStyles.boxError]}
      >
        <CalendarClock size={sizes.iconSmall} color={colors.textSecondary} />
        <Text style={value ? fieldStyles.value : fieldStyles.placeholder}>
          {value ? formatDateTime(value) : placeholder}
        </Text>
      </Pressable>
      {error ? <Text style={fieldStyles.error}>{error}</Text> : hint ? <Text style={fieldStyles.hint}>{hint}</Text> : null}
    </View>
  );
}
