import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Chip, ErrorBox, Field, Row, Screen, Text } from '@/components/ui';
import { DAY_NAMES, parseTime } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export default function NewBatch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [fee, setFee] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(d: number) {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  }

  async function save() {
    const startTime = parseTime(start);
    const endTime = parseTime(end);
    const feeNumber = Number(fee.replace(/[,\s₹]/g, '') || '0');
    if (!name.trim()) return setError('Give the batch a name, like "Hip-hop beginners".');
    if (days.length === 0) return setError('Pick at least one day.');
    if (!startTime) return setError('Start time looks wrong. Try 6:00 pm or 18:00.');
    if (!endTime) return setError('End time looks wrong. Try 7:00 pm or 19:00.');
    if (endTime <= startTime) return setError('End time must be after the start time.');
    if (!Number.isInteger(feeNumber) || feeNumber < 0) return setError('Enter the monthly fee in whole rupees.');

    setBusy(true);
    setError(null);
    const { error } = await supabase.from('batches').insert({
      academy_id: id,
      name: name.trim(),
      days,
      start_time: startTime,
      end_time: endTime,
      monthly_fee: feeNumber,
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    router.back();
  }

  return (
    <Screen footer={<Button title="Save batch" icon="checkmark" onPress={save} loading={busy} />}>
      <Field label="Batch name" placeholder="Hip-hop beginners" value={name} onChangeText={setName} icon="pricetag-outline" />
      <View style={{ gap: 8 }}>
        <Text variant="label">Days</Text>
        <Row>
          {WEEK.map((d) => (
            <Chip key={d} label={DAY_NAMES[d]} selected={days.includes(d)} onPress={() => toggle(d)} />
          ))}
        </Row>
      </View>
      <Row style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        <View style={{ flex: 1 }}>
          <Field label="Starts at" placeholder="6:00 pm" value={start} onChangeText={setStart} autoCapitalize="none" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Ends at" placeholder="7:00 pm" value={end} onChangeText={setEnd} autoCapitalize="none" />
        </View>
      </Row>
      <Field label="Monthly fee (₹)" placeholder="2000" keyboardType="number-pad" value={fee} onChangeText={setFee} icon="wallet-outline" />
      <ErrorBox message={error} />
    </Screen>
  );
}
