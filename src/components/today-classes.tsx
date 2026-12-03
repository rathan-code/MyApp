import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AttendanceBadge } from '@/components/status-badge';
import { Badge, Button, Card, Chip, ErrorBox, Field, Notice, Row, Section, Text } from '@/components/ui';
import { checkinWindow, formatClock, formatDate, istNow, minutesToLabel } from '@/lib/attendance';
import { formatTime } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy, Attendance, AttendanceStatus, Batch, ClassSession, Leave, Student } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

const MARKS: { status: AttendanceStatus; label: string }[] = [
  { status: 'present', label: 'Present' },
  { status: 'late', label: 'Late' },
  { status: 'absent', label: 'Absent' },
];

/** Owner's view of today's classes: who checked in, manual marking, and cancelling a class */
export function TodayClasses({ academy, batches, students }: { academy: Academy; batches: Batch[]; students: Student[] }) {
  const now = istNow();
  const todays = batches.filter((b) => b.days.includes(now.dow));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, reload } = useLoad(async () => {
    const today = istNow().date;
    const [attendance, leaves, sessions] = await Promise.all([
      supabase.from('attendance').select('*').eq('academy_id', academy.id).eq('class_date', today).returns<Attendance[]>(),
      supabase.from('leaves').select('*').eq('academy_id', academy.id).eq('leave_date', today).returns<Leave[]>(),
      supabase.from('class_sessions').select('*').eq('class_date', today).in('batch_id', batches.map((b) => b.id)).returns<ClassSession[]>(),
    ]);
    return { attendance: must(attendance), leaves: must(leaves), sessions: must(sessions) };
  });

  // Check-ins appear as they happen
  useEffect(() => {
    const channel = supabase
      .channel(`attendance-${academy.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `academy_id=eq.${academy.id}` }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [academy.id, reload]);

  async function mark(studentId: string, status: AttendanceStatus) {
    setBusy(studentId);
    setError(null);
    const { error } = await supabase.rpc('mark_attendance', { p_student_id: studentId, p_date: now.date, p_status: status });
    setBusy(null);
    if (error) setError(errorMessage(error));
    else reload();
  }

  async function setCancelled(batchId: string, cancelled: boolean, reason?: string) {
    setBusy(batchId);
    setError(null);
    const { error } = await supabase.rpc('set_class_cancelled', {
      p_batch_id: batchId,
      p_date: now.date,
      p_cancelled: cancelled,
      p_reason: reason ?? undefined,
    });
    setBusy(null);
    if (error) setError(errorMessage(error));
    else reload();
  }

  return (
    <Section title={`Today · ${formatDate(now.date)}`}>
      {academy.latitude == null && (
        <Notice tone="warning">
          <Text>Set your studio location so students can check in.</Text>
          <Button
            title="Set studio location"
            small
            onPress={() => router.push(`/academy/${academy.id}/location`)}
            style={{ alignSelf: 'flex-start', marginTop: 8 }}
          />
        </Notice>
      )}
      <ErrorBox message={error} />
      {todays.length === 0 ? (
        <Text muted>No classes today.</Text>
      ) : (
        todays.map((b) => (
          <BatchToday
            key={b.id}
            academy={academy}
            batch={b}
            nowMinutes={now.minutes}
            students={students.filter((s) => s.batch_id === b.id)}
            attendance={data?.attendance.filter((a) => a.batch_id === b.id) ?? []}
            leaves={data?.leaves ?? []}
            session={data?.sessions.find((s) => s.batch_id === b.id)}
            busy={busy}
            onMark={mark}
            onCancel={setCancelled}
          />
        ))
      )}
    </Section>
  );
}

function BatchToday(props: {
  academy: Academy;
  batch: Batch;
  nowMinutes: number;
  students: Student[];
  attendance: Attendance[];
  leaves: Leave[];
  session: ClassSession | undefined;
  busy: string | null;
  onMark: (studentId: string, status: AttendanceStatus) => void;
  onCancel: (batchId: string, cancelled: boolean, reason?: string) => void;
}) {
  const { academy, batch, nowMinutes, students, attendance, leaves, session, busy, onMark, onCancel } = props;
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const w = checkinWindow(batch, academy);
  const cancelled = !!session?.cancelled;

  const state = cancelled
    ? { tone: 'danger' as const, label: 'Cancelled' }
    : nowMinutes < w.opens
      ? { tone: 'neutral' as const, label: `Check-in opens ${minutesToLabel(w.opens)}` }
      : nowMinutes <= w.closes
        ? { tone: 'success' as const, label: 'Check-in open' }
        : { tone: 'neutral' as const, label: 'Check-in closed' };

  const statusOf = (sid: string): AttendanceStatus | null =>
    attendance.find((a) => a.student_id === sid)?.status ?? (leaves.some((l) => l.student_id === sid) ? 'leave' : null);
  const here = students.filter((s) => ['present', 'late'].includes(statusOf(s.id) ?? '')).length;

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Text variant="heading">{batch.name}</Text>
        <Badge tone={state.tone} label={state.label} />
      </Row>
      <Text muted>
        {formatTime(batch.start_time)} – {formatTime(batch.end_time)}
        {!cancelled && students.length > 0 ? ` · ${here} of ${students.length} here` : ''}
      </Text>

      {cancelled ? (
        <>
          {session?.cancel_reason ? <Text muted variant="small">Reason: {session.cancel_reason}</Text> : null}
          <Button
            title="Restore class"
            small
            kind="secondary"
            loading={busy === batch.id}
            onPress={() => onCancel(batch.id, false)}
            style={{ alignSelf: 'flex-start' }}
          />
        </>
      ) : (
        <>
          {students.length === 0 && <Text muted variant="small">No students in this batch yet.</Text>}
          {students.map((s) => {
            const record = attendance.find((a) => a.student_id === s.id);
            const status = statusOf(s.id);
            return (
              <View key={s.id} style={{ gap: 6, paddingTop: 8 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="label">{s.full_name}</Text>
                  <AttendanceBadge status={status} />
                </Row>
                {record?.checked_in_at ? (
                  <Text muted variant="small">
                    Checked in {formatClock(record.checked_in_at)}
                    {record.distance_m != null ? ` · ${Math.round(record.distance_m)} m away` : ''}
                    {record.source === 'owner' ? ' · changed by you' : ''}
                  </Text>
                ) : record?.source === 'owner' ? (
                  <Text muted variant="small">Marked by you</Text>
                ) : null}
                <Row style={{ flexWrap: 'wrap', opacity: busy === s.id ? 0.5 : 1 }}>
                  {MARKS.map((m) => (
                    <Chip key={m.status} label={m.label} selected={status === m.status} onPress={() => onMark(s.id, m.status)} />
                  ))}
                </Row>
              </View>
            );
          })}
          {confirming ? (
            <View style={{ gap: 8, paddingTop: 8 }}>
              <Field label="Reason (optional)" placeholder="Holiday" value={reason} onChangeText={setReason} />
              <Text muted variant="small">Students and parents in this batch will get an alert.</Text>
              <Row>
                <Button
                  title="Cancel class"
                  small
                  kind="danger"
                  loading={busy === batch.id}
                  onPress={() => {
                    onCancel(batch.id, true, reason.trim() || undefined);
                    setConfirming(false);
                  }}
                  style={{ flex: 1 }}
                />
                <Button title="Keep class" small kind="ghost" onPress={() => setConfirming(false)} style={{ flex: 1 }} />
              </Row>
            </View>
          ) : (
            <Button
              title="Cancel today’s class"
              small
              kind="ghost"
              onPress={() => setConfirming(true)}
              style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
            />
          )}
        </>
      )}
    </Card>
  );
}
