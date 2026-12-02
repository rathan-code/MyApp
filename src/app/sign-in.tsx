import { useState } from 'react';
import { View } from 'react-native';

import { Button, ErrorBox, Field, Screen, Text } from '@/components/ui';
import { normalizeIndianPhone } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';

export default function SignIn() {
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState<string | null>(null); // set once the code is sent
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode() {
    const normalized = normalizeIndianPhone(phoneInput);
    if (!normalized) {
      setError('Enter a 10-digit Indian mobile number.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ phone: normalized });
    setBusy(false);
    if (error) setError(errorMessage(error));
    else setPhone(normalized);
  }

  async function verify() {
    if (!phone) return;
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from the SMS.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ phone, token: code.trim(), type: 'sms' });
    setBusy(false);
    if (error) setError(/expired|invalid/i.test(error.message) ? 'That code is wrong or has expired.' : errorMessage(error));
    // On success the app moves on by itself (the sign-in screen is only shown while signed out)
  }

  return (
    <Screen>
      <View style={{ gap: 8, marginTop: 48 }}>
        <Text variant="title">StudioPass</Text>
        <Text muted>Fees, attendance and updates for your dance studio, in one app.</Text>
      </View>

      {!phone ? (
        <View style={{ gap: 16 }}>
          <Field
            label="Mobile number"
            placeholder="98765 43210"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={phoneInput}
            onChangeText={setPhoneInput}
            onSubmitEditing={sendCode}
            hint="We'll send a 6-digit code by SMS."
            maxLength={16}
          />
          <ErrorBox message={error} />
          <Button title="Send code" onPress={sendCode} loading={busy} />
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <Text>
            Enter the code sent to <Text variant="label">{phone}</Text>
          </Text>
          <Field
            label="6-digit code"
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
            value={code}
            onChangeText={setCode}
            onSubmitEditing={verify}
            maxLength={6}
            autoFocus
          />
          <ErrorBox message={error} />
          <Button title="Verify and continue" onPress={verify} loading={busy} />
          <Button
            title="Change number"
            kind="ghost"
            onPress={() => {
              setPhone(null);
              setCode('');
              setError(null);
            }}
          />
        </View>
      )}
    </Screen>
  );
}
