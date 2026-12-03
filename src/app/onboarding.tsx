import { useState } from 'react';
import { View } from 'react-native';

import { Button, ErrorBox, Field, OptionRow, Screen, Text, type IconName } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { errorMessage, supabase } from '@/lib/supabase';
import type { AppRole } from '@/lib/types';

const ROLES: { value: AppRole; icon: IconName; title: string; description: string }[] = [
  { value: 'owner', icon: 'business', title: 'I run an academy', description: 'Batches, approvals, attendance and fees' },
  { value: 'student', icon: 'body', title: 'I’m a student', description: 'Join with a code, check in, see attendance' },
  { value: 'parent', icon: 'people', title: 'I’m a parent', description: 'Follow your child’s classes and alerts' },
];

export default function Onboarding() {
  const { session, refreshProfile, signOut } = useAuth();
  const [name, setName] = useState('');
  const [role, setRole] = useState<AppRole | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (name.trim().length < 2) return setError('Enter your full name.');
    if (!role) return setError('Choose how you will use StudioPass.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('profiles').insert({ id: session!.user.id, full_name: name.trim(), primary_role: role });
    if (error) {
      setBusy(false);
      return setError(errorMessage(error));
    }
    await refreshProfile();
  }

  return (
    <Screen footer={<Button title="Continue" icon="arrow-forward" onPress={save} loading={busy} />}>
      <View style={{ gap: 4 }}>
        <Text variant="title">Let’s set you up</Text>
        <Text muted>This sets up your home screen. You can do the other things later from the menu.</Text>
      </View>
      <Field label="Your full name" placeholder="Priya Sharma" value={name} onChangeText={setName} autoComplete="name" icon="person-outline" />
      <View style={{ gap: 10 }}>
        <Text variant="label">How will you use StudioPass?</Text>
        {ROLES.map((r) => (
          <OptionRow key={r.value} icon={r.icon} title={r.title} description={r.description} selected={role === r.value} onPress={() => setRole(r.value)} />
        ))}
      </View>
      <ErrorBox message={error} />
      <Button title="Use a different number" kind="ghost" onPress={signOut} />
    </Screen>
  );
}
