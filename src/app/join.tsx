import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, ErrorBox, Field, IconTile, ListItem, Notice, OptionRow, Screen, Text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDays, formatRupees, formatTime, normalizeIndianPhone } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Batch, Student } from '@/lib/types';

type FoundAcademy = { id: string; name: string; address: string | null; batches: Batch[] };

export default function Join() {
  const { mode } = useLocalSearchParams<{ mode?: 'self' | 'child' }>();
  const forChild = mode === 'child';
  const { profile } = useAuth();

  const [code, setCode] = useState('');
  const [academy, setAcademy] = useState<FoundAcademy | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [name, setName] = useState(forChild ? '' : (profile?.full_name ?? ''));
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function findAcademy() {
    const clean = code.trim().toUpperCase();
    if (clean.length !== 6) return setError('Academy codes have 6 letters and numbers.');
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('find_academy', { p_code: clean });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    if (!data) return setError('No academy has that code. Check it with your academy.');
    const found = data as FoundAcademy;
    setAcademy(found);
    if (found.batches.length === 1) setBatchId(found.batches[0].id);
  }

  async function submit() {
    if (!academy) return;
    if (name.trim().length < 2) return setError(forChild ? "Enter your child's full name." : 'Enter your full name.');
    if (academy.batches.length > 0 && !batchId) return setError('Choose your batch.');
    let phone: string | null = null;
    if (!forChild && parentPhone.trim()) {
      phone = normalizeIndianPhone(parentPhone);
      if (!phone) return setError("Parent's number should be a 10-digit Indian mobile number.");
    }
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('request_join', {
      p_code: code.trim().toUpperCase(),
      p_batch_id: batchId,
      p_student_name: name.trim(),
      p_for_child: forChild,
      p_parent_name: forChild ? null : parentName.trim() || null,
      p_parent_phone: phone,
    });
    const student = data as Student | null;
    setBusy(false);
    if (error || !student) return setError(errorMessage(error));
    router.replace(`/student/${student.id}`);
  }

  return (
    <>
      <Stack.Screen options={{ title: forChild ? 'Add my child' : 'Join an academy' }} />
      {!academy ? (
        <Screen footer={<Button title="Find academy" icon="search" onPress={findAcademy} loading={busy} />}>
          <Text muted>
            {forChild
              ? "Enter the academy's 6-letter code. You'll add your child next, and the academy owner will approve."
              : "Enter the 6-letter code your academy shared. The owner will approve your request."}
          </Text>
          <Field
            label="Academy code"
            placeholder="NRTY42"
            value={code}
            onChangeText={(t) => setCode(t.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            onSubmitEditing={findAcademy}
            icon="key-outline"
            style={{ letterSpacing: 6, fontSize: 22, fontWeight: '800' }}
          />
          <ErrorBox message={error} />
        </Screen>
      ) : (
        <Screen footer={<Button title="Send request" icon="paper-plane-outline" onPress={submit} loading={busy} />}>
          <ListItem
            left={<IconTile name="business" size={48} />}
            title={academy.name}
            subtitle={academy.address ?? 'Academy found'}
            right={<Button title="Change" kind="ghost" small onPress={() => setAcademy(null)} />}
          />

          <View style={{ gap: 8 }}>
            <Text variant="label">Choose a batch</Text>
            {academy.batches.length === 0 ? (
              <Notice tone="warning" icon="information-circle-outline">
                <Text>This academy hasn’t added batches yet. You can still ask to join; the owner will place you.</Text>
              </Notice>
            ) : (
              academy.batches.map((b) => (
                <OptionRow
                  key={b.id}
                  icon="calendar"
                  title={b.name}
                  description={`${formatDays(b.days)} · ${formatTime(b.start_time)} – ${formatTime(b.end_time)} · ${formatRupees(b.monthly_fee)}/month`}
                  selected={batchId === b.id}
                  onPress={() => setBatchId(b.id)}
                />
              ))
            )}
          </View>

          <Field
            label={forChild ? "Child's full name" : 'Your full name'}
            placeholder={forChild ? 'Aarav Sharma' : 'Priya Sharma'}
            value={name}
            onChangeText={setName}
          />

          {!forChild && (
            <View style={{ gap: 12 }}>
              <Text variant="label">Parent or guardian (optional)</Text>
              <Text muted variant="small">
                They’ll see your attendance and fees when they sign in to StudioPass with this number.
              </Text>
              <Field label="Parent's name" placeholder="Sunita Sharma" value={parentName} onChangeText={setParentName} />
              <Field
                label="Parent's mobile number"
                placeholder="98765 43210"
                keyboardType="phone-pad"
                value={parentPhone}
                onChangeText={setParentPhone}
              />
            </View>
          )}
          <ErrorBox message={error} />
        </Screen>
      )}
    </>
  );
}
