import { router } from 'expo-router';
import { useState } from 'react';

import { Button, ErrorBox, Field, Screen, Text } from '@/components/ui';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy } from '@/lib/types';

export default function NewAcademy() {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (name.trim().length < 2) return setError('Enter the academy name.');
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('create_academy', {
      p_name: name.trim(),
      p_address: address.trim() || null,
    });
    const academy = data as Academy | null;
    setBusy(false);
    if (error || !academy) return setError(errorMessage(error));
    router.replace(`/academy/${academy.id}`);
  }

  return (
    <Screen footer={<Button title="Create academy" icon="add" onPress={create} loading={busy} />}>
      <Text muted>You’ll get a 6-letter code to share with students and parents so they can join.</Text>
      <Field label="Academy name" placeholder="Rhythm Dance Studio" value={name} onChangeText={setName} icon="business-outline" />
      <Field
        label="Address (optional)"
        placeholder="2nd floor, MG Road, Bengaluru"
        value={address}
        onChangeText={setAddress}
        multiline
        style={{ minHeight: 72, paddingTop: 12 }}
        hint="You'll pin the exact studio location for check-in after this."
        icon="location-outline"
      />
      <ErrorBox message={error} />
    </Screen>
  );
}
