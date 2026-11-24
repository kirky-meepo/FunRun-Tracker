import { Eye, EyeOff } from './icons';
import { forwardRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, sizes, spacing, type } from '../lib/theme';

// Text input: label, 52px field, optional icon and `prefix`, green focus and
// rose error borders, and a show/hide toggle for passwords.
const TextField = forwardRef(function TextField(
  { label, error, hint, icon: Icon, prefix, secureTextEntry = false, multiline = false, onFocus, onBlur, style, ...inputProps },
  ref
) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;
  const thick = !!error || focused;

  return (
    <View style={[styles.wrap, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.box,
          { borderColor, borderWidth: thick ? 1.5 : 1, paddingHorizontal: thick ? 13.5 : 14 },
        ]}
      >
        {Icon ? <Icon size={sizes.iconSmall} color={focused ? colors.primary : colors.textSecondary} /> : null}
        {prefix ? (
          <View style={styles.prefix}>
            <Text style={styles.prefixText}>{prefix}</Text>
          </View>
        ) : null}
        <TextInput
          ref={ref}
          multiline={multiline}
          style={[styles.input, multiline && styles.inputMultiline]}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.primary}
          secureTextEntry={secureTextEntry && hidden}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...inputProps}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setHidden(!hidden)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          >
            {hidden ? (
              <Eye size={sizes.iconSmall} color={colors.textSecondary} />
            ) : (
              <EyeOff size={sizes.iconSmall} color={colors.textSecondary} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
});

export default TextField;

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  label: {
    ...type.caption,
    color: colors.text,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.control,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    gap: 10,
  },
  input: {
    flex: 1,
    ...type.body,
    color: colors.text,
    paddingVertical: 14,
    // Hide the browser's own focus outline; the border color shows focus instead.
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null),
  },
  inputMultiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  prefix: {
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  prefixText: {
    ...type.bodyStrong,
    color: colors.textSecondary,
  },
  error: {
    ...type.caption,
    color: colors.danger,
  },
  hint: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
