// Philippine mobile number field: fixed "+63" prefix, 10 digits starting with
// 9, formatted while typing. value/onChange are digits only (lib/phone.js).
import { forwardRef } from 'react';
import { formatPhoneDigits, phoneDigits, PHONE_HINT } from '../lib/phone';
import { Phone } from './icons';
import TextField from './TextField';

const PhoneField = forwardRef(function PhoneField({ value, onChange, hint = PHONE_HINT, ...props }, ref) {
  return (
    <TextField
      ref={ref}
      icon={Phone}
      prefix="+63"
      value={formatPhoneDigits(value || '')}
      onChangeText={(text) => onChange(phoneDigits(text))}
      placeholder="917 123 4567"
      keyboardType="phone-pad"
      autoComplete="tel-national"
      textContentType="telephoneNumber"
      hint={hint}
      {...props}
    />
  );
});

export default PhoneField;
