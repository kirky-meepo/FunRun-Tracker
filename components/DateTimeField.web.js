// Date and time field (web): <input type="datetime-local"> styled like the
// other fields. value/onChange: Date or null.
import { createElement, useState } from 'react';
import { Text, View } from 'react-native';
import { colors, fonts } from '../lib/theme';
import { fieldStyles } from './fieldStyles';
import { CalendarClock } from './icons';

// The input uses local time in the form "YYYY-MM-DDTHH:MM".
function toInputValue(date) {
  if (!date) return '';
  const pad = (number) => String(number).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

export default function DateTimeField({ label, value, onChange, error, hint }) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;
  const thick = !!error || focused;

  return (
    <View style={fieldStyles.wrap}>
      {label ? <Text style={fieldStyles.label}>{label}</Text> : null}
      <View
        style={[
          fieldStyles.box,
          { borderColor, borderWidth: thick ? 1.5 : 1, paddingHorizontal: thick ? 13.5 : 14 },
        ]}
      >
        <CalendarClock size={20} color={focused ? colors.primary : colors.textSecondary} />
        {createElement('input', {
          type: 'datetime-local',
          'aria-label': label,
          value: toInputValue(value),
          onChange: (event) => onChange(event.target.value ? new Date(event.target.value) : null),
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
          style: {
            flex: 1,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontFamily: fonts.regular,
            fontSize: 15,
            color: colors.text,
            padding: '14px 0',
            minWidth: 0,
          },
        })}
      </View>
      {error ? <Text style={fieldStyles.error}>{error}</Text> : hint ? <Text style={fieldStyles.hint}>{hint}</Text> : null}
    </View>
  );
}
