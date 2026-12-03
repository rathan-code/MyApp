import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ErrorBox, Field, Icon, Screen, Text } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { formatPhone, normalizeIndianPhone } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';

export default function SignIn() {
  const insets = useSafeAreaInsets();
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
    <Screen
      hero={
        <View style={[styles.brand, { paddingTop: insets.top + 48 }]}>
          <View style={styles.logo}>
            <Icon name="musical-notes" size={34} color={Colors.accent} />
          </View>
          <Text variant="display" color="#fff" center>
            StudioPass
          </Text>
          <Text center color="rgba(255,255,255,0.85)">
            Attendance, fees and updates for your studio
          </Text>
          <View style={styles.points}>
            {[
              ['location', 'Check in'],
              ['calendar', 'Attendance'],
              ['notifications', 'Alerts'],
            ].map(([icon, label]) => (
              <View key={label} style={styles.point}>
                <Icon name={icon as 'location'} size={16} color="#fff" />
                <Text variant="small" color="#fff">
                  {label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      }>
      {!phone ? (
        <View style={{ gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text variant="title">Sign in</Text>
            <Text muted>We’ll send a 6-digit code to your mobile by SMS.</Text>
          </View>
          <Field
            label="Mobile number"
            placeholder="98765 43210"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={phoneInput}
            onChangeText={setPhoneInput}
            onSubmitEditing={sendCode}
            maxLength={16}
            icon="call-outline"
          />
          <ErrorBox message={error} />
          <Button title="Send code" icon="arrow-forward" onPress={sendCode} loading={busy} />
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text variant="title">Enter code</Text>
            <Text muted>
              Sent to <Text variant="label">{formatPhone(phone)}</Text>
            </Text>
          </View>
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
            icon="keypad-outline"
            style={{ letterSpacing: 6, fontSize: 20, fontWeight: '700' }}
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

const styles = StyleSheet.create({
  brand: {
    backgroundColor: Colors.accent,
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 24,
    paddingBottom: 36,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  logo: { width: 72, height: 72, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  points: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' },
  point: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
});
