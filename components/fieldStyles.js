// Shared form field styles (label, 52px box, error and hint) for the date
// fields, matching TextField.
import { StyleSheet } from 'react-native';
import { colors, radius, sizes, type } from '../lib/theme';

export const fieldStyles = StyleSheet.create({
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
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    gap: 10,
  },
  boxError: {
    borderWidth: 1.5,
    borderColor: colors.danger,
    paddingHorizontal: 13.5,
  },
  value: {
    flex: 1,
    ...type.body,
    color: colors.text,
  },
  placeholder: {
    flex: 1,
    ...type.body,
    color: colors.textTertiary,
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
