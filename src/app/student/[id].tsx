import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { StatusBadge } from '@/components/status-badge';
import { StudentAttendance } from '@/components/student-attendance';
import { Badge, Button, Card, ErrorBox, Field, Loading, Notice, Row, Screen, Section, Text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDays, formatPhone, formatRupees, formatTime, normalizeIndianPhone } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy, Batch, Guardian, Student } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

type Detail = Student & {
  academy: Pick<
    Academy,
    'name' | 'address' | 'owner_id' | 'latitude' | 'checkin_open_before_min' | 'late_after_min' | 'checkin_close_after_min'
  > | null;
  batch: Batch | null;
  guardians: Guardian[];
};

export default function StudentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const uid = session!.user.id;

  const [adding, setAdding] = useState(false);
  const [gName, setGName] = useState('');
  const [gPhone, setGPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: s, loading, error: loadError, reload } = useLoad(
    async () =>
      must(
        await supabase
          .from('students')
          .select(
            '*, academy:academies(name, address, owner_id, latitude, checkin_open_before_min, late_after_min, checkin_close_after_min), batch:batches(*), guardians(id, full_name, phone, user_id)',
          )
          .eq('id', id)
          .single<Detail>(),
      ),
  );

  async function addParent() {
    const phone = normalizeIndianPhone(gPhone);
    if (!phone) return setError('Enter a 10-digit Indian mobile number.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('invite_guardian', { p_student_id: id, p_name: gName.trim(), p_phone: phone });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setAdding(false);
    setGName('');
    setGPhone('');
    reload();
  }

  if (loading) return <Loading />;
  if (!s) return <Screen><ErrorBox message={loadError ?? 'Not found.'} /></Screen>;

  const isOwner = s.academy?.owner_id === uid;
  const isSelf = s.user_id === uid;
  const isParent = s.guardians.some((g) => g.user_id === uid);
  const canAddParent = isOwner || isSelf || s.requested_by === uid;

  return (
    <>
      <Stack.Screen options={{ title: isSelf ? (s.academy?.name ?? 'Membership') : s.full_name }} />
      <Screen>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading">{s.full_name}</Text>
            <StatusBadge status={s.status} />
          </Row>
          <Text>{s.academy?.name}</Text>
          {s.academy?.address ? <Text muted variant="small">{s.academy.address}</Text> : null}
        </Card>

        {s.status === 'pending' && (
          <Notice tone="warning">
            <Text>
              Waiting for the academy owner to approve. Once approved, attendance, fees and announcements will show up
              here.
            </Text>
          </Notice>
        )}
        {s.status === 'rejected' && (
          <Notice tone="warning">
            <Text>The academy didn’t approve this request. Contact them if you think it’s a mistake.</Text>
          </Notice>
        )}

        {s.batch && (
          <Section title="Batch">
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="label">{s.batch.name}</Text>
                <Text variant="label">{formatRupees(s.batch.monthly_fee)}/month</Text>
              </Row>
              <Text muted>
                {formatDays(s.batch.days)} · {formatTime(s.batch.start_time)} – {formatTime(s.batch.end_time)}
              </Text>
            </Card>
          </Section>
        )}

        <Section
          title="Parents"
          action={
            canAddParent && !adding ? (
              <Button title="Add parent" small kind="secondary" onPress={() => setAdding(true)} />
            ) : undefined
          }>
          {s.guardians.length === 0 && !adding && <Text muted>No parent added yet.</Text>}
          {s.guardians.map((g) => (
            <Card key={g.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="label">{g.full_name || 'Parent'}</Text>
                {g.user_id ? <Badge tone="success" label="Using the app" /> : <Badge label="Invited" />}
              </Row>
              {g.phone && /^\d+$/.test(g.phone) ? <Text muted>{formatPhone(g.phone)}</Text> : null}
            </Card>
          ))}
          {adding && (
            <Card>
              <Text muted variant="small">
                When they sign in to StudioPass with this number, they’ll see this student automatically.
              </Text>
              <Field label="Parent's name" placeholder="Sunita Sharma" value={gName} onChangeText={setGName} />
              <Field
                label="Mobile number"
                placeholder="98765 43210"
                keyboardType="phone-pad"
                value={gPhone}
                onChangeText={setGPhone}
              />
              <ErrorBox message={error} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Add" onPress={addParent} loading={busy} style={{ flex: 1 }} />
                <Button title="Cancel" kind="ghost" onPress={() => setAdding(false)} style={{ flex: 1 }} />
              </View>
            </Card>
          )}
        </Section>

        {s.status === 'approved' && s.batch && s.academy && (
          <StudentAttendance
            studentId={s.id}
            academy={s.academy}
            batch={s.batch}
            canCheckIn={isSelf || isParent}
            canRequestLeave={isSelf || isParent || s.requested_by === uid}
          />
        )}
        {loadError ? <ErrorBox message={loadError} /> : null}
      </Screen>
    </>
  );
}
