import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, View } from 'react-native';

import { Badge, Button, Card, ErrorBox, Loading, Notice, Row, Screen, Section, Text, useColors } from '@/components/ui';
import { formatDays, formatPhone, formatRupees, formatTime } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy, Batch, Guardian, Student } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

type StudentRow = Student & {
  batch: { name: string } | null;
  requester: { full_name: string; phone: string | null } | null;
  guardians: Guardian[];
};

export default function AcademyDashboard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const [deciding, setDeciding] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const academy = must(await supabase.from('academies').select('*').eq('id', id).single<Academy>());
    const batches = must(await supabase.from('batches').select('*').eq('academy_id', id).order('start_time').returns<Batch[]>());
    const students = must(
      await supabase
        .from('students')
        .select(
          '*, batch:batches(name), requester:profiles!students_requested_by_fkey(full_name, phone), guardians(id, full_name, phone, user_id)',
        )
        .eq('academy_id', id)
        .neq('status', 'rejected')
        .order('created_at', { ascending: false })
        .returns<StudentRow[]>(),
    );
    return { academy, batches, students };
  });

  // Show new join requests as soon as they arrive
  useEffect(() => {
    const channel = supabase
      .channel(`academy-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students', filter: `academy_id=eq.${id}` }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, reload]);

  async function decide(studentId: string, approve: boolean) {
    setDeciding(studentId);
    setActionError(null);
    const { error } = await supabase.rpc('decide_student', { p_student_id: studentId, p_approve: approve });
    setDeciding(null);
    if (error) setActionError(errorMessage(error));
    else reload();
  }

  async function shareCode(academy: Academy) {
    const message = `Join ${academy.name} on StudioPass.\nOpen the app, tap "Join an academy" and enter code: ${academy.code}`;
    try {
      await Share.share({ message });
    } catch {
      // Sharing isn't available in every browser; the code is shown on screen anyway
    }
  }

  if (loading) return <Loading />;
  if (!data) return <Screen><ErrorBox message={error ?? 'Academy not found.'} /></Screen>;

  const { academy, batches, students } = data;
  const pending = students.filter((s) => s.status === 'pending');
  const active = students.filter((s) => s.status === 'approved');

  return (
    <>
      <Stack.Screen options={{ title: academy.name }} />
      <Screen>
        <ErrorBox message={error ?? actionError} />

        <Card style={{ alignItems: 'center', gap: 4 }}>
          <Text muted variant="small">ACADEMY CODE</Text>
          <Text variant="title" selectable style={{ letterSpacing: 6, fontSize: 34, lineHeight: 42 }} color={c.accent}>
            {academy.code}
          </Text>
          <Text muted variant="small" center>
            Students and parents enter this code in the app to ask to join.
          </Text>
          <Button title="Share code" small kind="secondary" onPress={() => shareCode(academy)} style={{ marginTop: 8 }} />
        </Card>

        <Section title={`Join requests${pending.length ? ` (${pending.length})` : ''}`}>
          {pending.length === 0 ? (
            <Text muted>No requests waiting. New ones appear here straight away.</Text>
          ) : (
            pending.map((s) => {
              const forChild = s.user_id === null;
              return (
                <Card key={s.id}>
                  <Text variant="heading">{s.full_name}</Text>
                  <Text muted>
                    {s.batch ? `${s.batch.name} Â· ` : 'No batch chosen Â· '}
                    {forChild
                      ? `Added by parent ${s.requester?.full_name ?? ''} ${formatPhone(s.requester?.phone)}`
                      : formatPhone(s.requester?.phone)}
                  </Text>
                  {!forChild && s.guardians.length > 0 && (
                    <Text muted variant="small">
                      Parent: {s.guardians.map((g) => `${g.full_name ?? ''} ${formatPhone(g.phone)}`.trim()).join(', ')}
                    </Text>
                  )}
                  <Row style={{ marginTop: 4 }}>
                    <Button
                      title="Approve"
                      small
                      onPress={() => decide(s.id, true)}
                      loading={deciding === s.id}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title="Reject"
                      small
                      kind="danger"
                      onPress={() => decide(s.id, false)}
                      disabled={deciding === s.id}
                      style={{ flex: 1 }}
                    />
                  </Row>
                </Card>
              );
            })
          )}
        </Section>

        <Section
          title="Batches"
          action={
            <Button
              title="Add batch"
              small
              kind="secondary"
              onPress={() => router.push(`/academy/${academy.id}/batch-new`)}
            />
          }>
          {batches.length === 0 ? (
            <Notice tone="warning">
              <Text>Add at least one batch before sharing your code, so students can pick their class time.</Text>
            </Notice>
          ) : (
            batches.map((b) => {
              const count = active.filter((s) => s.batch_id === b.id).length;
              return (
                <Card key={b.id}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="heading">{b.name}</Text>
                    <Text variant="label">{formatRupees(b.monthly_fee)}/month</Text>
                  </Row>
                  <Text muted>
                    {formatDays(b.days)} Â· {formatTime(b.start_time)} â€“ {formatTime(b.end_time)}
                  </Text>
                  <Text muted variant="small">
                    {count} {count === 1 ? 'student' : 'students'}
                  </Text>
                </Card>
              );
            })
          )}
        </Section>

        <Section title={`Students (${active.length})`}>
          {active.length === 0 ? (
            <Text muted>Approved students will be listed here.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {active.map((s) => (
                <Card key={s.id} onPress={() => router.push(`/student/${s.id}`)}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="label">{s.full_name}</Text>
                    {s.guardians.length === 0 ? (
                      <Badge label="No parent added" />
                    ) : (
                      <Badge tone="accent" label={`${s.guardians.length} parent${s.guardians.length > 1 ? 's' : ''}`} />
                    )}
                  </Row>
                  <Text muted variant="small">{s.batch?.name ?? 'No batch'}</Text>
                </Card>
              ))}
            </View>
          )}
        </Section>
      </Screen>
    </>
  );
}
