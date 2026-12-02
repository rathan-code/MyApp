import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, ErrorBox, Field, Screen, Text, useColors } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { errorMessage, supabase } from '@/lib/supabase';
import type { AppRole } from '@/lib/types';

const ROLES: { value: AppRole; title: string; description: string }[] = [
  { value: 'owner', title: 'I run an academy', description: 'Create your academy, add batches, approve students and collect fees.' },
  { value: 'student', title: "I'm a student", description: 'Join your academy with its code, check in and pay fees.' },
  { value: 'parent', title: "I'm a parent", description: "Follow your child's attendance, fees and announcements." },
];

export default function Onboarding() {
  const { session, refreshProfile, signOut } = useAuth();
  const c = useColors();
  const [name, setName] = useState('');
  const [role, setRole] = useState<AppRole | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (name.trim().length < 2) return setError('Enter your full name.');
    if (!role) return setError('Choose how you will use StudioPass.');
    setBusy(true);
    setError(null);
    const { error } = await supabase
      .from('profiles')
      .insert({ id: session!.user.id, full_name: name.trim(), primary_role: role });
    if (error) {
      setBusy(false);
      return setError(errorMessage(error));
    }
    await refreshProfile();
  }

  return (
    <Screen footer={<Button title="Continue" onPress={save} loading={busy} />}>
      <Text muted>You can be an owner, student and parent at the same time later. This just sets up your home screen.</Text>
      <Field label="Your full name" placeholder="Priya Sharma" value={name} onChangeText={setName} autoComplete="name" />
      <View style={{ gap: 12 }}>
        <Text variant="label">How will you use StudioPass?</Text>
        {ROLES.map((r) => {
          const selected = role === r.value;
          return (
            <Card
              key={r.value}
              onPress={() => setRole(r.value)}
              style={{ borderWidth: selected ? 2 : 1, borderColor: selected ? c.accent : c.border }}>
              <Text variant="heading" color={selected ? c.accent : undefined}>
                {r.title}
              </Text>
              <Text muted>{r.description}</Text>
            </Card>
          );
        })}
      </View>
      <ErrorBox message={error} />
      <Button title="Use a different number" kind="ghost" onPress={signOut} />
    </Screen>
  );
}
