import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AttendanceBadge } from '@/components/status-badge';
import { Badge, Button, Card, ErrorBox, Field, Notice, Row, Section, Text, useColors } from '@/components/ui';
import {
  attendancePercent,
  checkinWindow,
  formatClock,
  formatDate,
  getCurrentPosition,
  istNow,
  minutesToLabel,
  upcomingClassDates,
} from '@/lib/attendance';
import { formatTime } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy, Attendance, Batch, ClassSession, Leave } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

type Props = {
  studentId: string;
  academy: Pick<Academy, 'latitude' | 'checkin_open_before_min' | 'late_after_min' | 'checkin_close_after_min'>;
  batch: Batch;
  /** The student or a linked parent: can check in */
  canCheckIn: boolean;
  /** Student, parent or whoever added them: can ask for leave */
  canRequestLeave: boolean;
};

/** Today's check-in, upcoming classes with leave, and attendance history for one student */
export function StudentAttendance({ studentId, academy, batch, canCheckIn, canRequestLeave }: Props) {
  const c = useColors();
  const now = istNow();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const { data, reload } = useLoad(async () => {
    const today = istNow().date;
    const [attendance, leaves, sessions] = await Promise.all([
      supabase.from('attendance').select('*').eq('student_id', studentId).order('class_date', { ascending: false }).limit(60).returns<Attendance[]>(),
      supabase.from('leaves').select('*').eq('student_id', studentId).gte('leave_date', today).order('leave_date').returns<Leave[]>(),
      supabase.from('class_sessions').select('*').eq('batch_id', batch.id).gte('class_date', today).returns<ClassSession[]>(),
    ]);
    return { attendance: must(attendance), leaves: must(leaves), sessions: must(sessions) };
  });

  // Owner corrections and the absent job show up straight away
  useEffect(() => {
    const channel = supabase
      .channel(`student-attendance-${studentId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `student_id=eq.${studentId}` }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [studentId, reload]);

  const w = checkinWindow(batch, academy);
  const classToday = batch.days.includes(now.dow);
  const todayRecord = data?.attendance.find((a) => a.class_date === now.date && a.batch_id === batch.id);
  const todayCancelled = data?.sessions.find((s) => s.class_date === now.date)?.cancelled;
  const todayLeave = data?.leaves.find((l) => l.leave_date === now.date);
  // Today drops out of "upcoming" once check-in has closed or attendance is recorded
  const firstDate = classToday && (now.minutes > w.closes || !!todayRecord) ? 1 : 0;
  const upcoming = upcomingClassDates(batch.days, now.date, 6 + firstDate).slice(firstDate);
  const history = data?.attendance ?? [];
  const percent = attendancePercent(history.map((a) => a.status));

  async function checkIn() {
    setBusy('checkin');
    setError(null);
    try {
      const p = await getCurrentPosition();
      const { error } = await supabase.rpc('check_in', {
        p_student_id: studentId,
        p_lat: p.lat,
        p_lng: p.lng,
        p_accuracy_m: p.accuracy ?? undefined,
        p_is_mock: p.mocked,
      });
      if (error) throw error;
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function requestLeave(date: string) {
    setBusy(date);
    setError(null);
    const { error } = await supabase.rpc('request_leave', { p_student_id: studentId, p_date: date, p_reason: reason.trim() || undefined });
    setBusy(null);
    if (error) return setError(errorMessage(error));
    setReason('');
    reload();
  }

  async function cancelLeave(leave: Leave) {
    setBusy(leave.leave_date);
    setError(null);
    const { error } = await supabase.rpc('cancel_leave', { p_leave_id: leave.id });
    setBusy(null);
    if (error) setError(errorMessage(error));
    else reload();
  }

  function todayCard() {
    if (!classToday) {
      return <Text muted>No class today. Next class: {upcoming[0] ? `${formatDate(upcoming[0])}, ${formatTime(batch.start_time)}` : '—'}.</Text>;
    }
    if (todayCancelled) return <Notice tone="warning"><Text>Today’s class is cancelled.</Text></Notice>;
    if (todayRecord?.status === 'present' || todayRecord?.status === 'late') {
      return (
        <Notice tone="success">
          <Text variant="label">
            {todayRecord.status === 'late' ? 'Checked in (late)' : 'Checked in'}
            {todayRecord.checked_in_at ? ` at ${formatClock(todayRecord.checked_in_at)}` : ''}
          </Text>
          {todayRecord.source === 'owner' ? <Text muted variant="small">Marked by the academy.</Text> : null}
        </Notice>
      );
    }
    if (todayRecord?.status === 'absent') {
      return <Notice tone="warning"><Text>Marked absent for today’s class.</Text></Notice>;
    }
    if (todayLeave || todayRecord?.status === 'leave') {
      return <Notice><Text>On leave today.</Text></Notice>;
    }
    if (now.minutes > w.closes) {
      return <Text muted>Check-in for today’s class has closed. Ask the academy if you attended.</Text>;
    }
    const open = now.minutes >= w.opens;
    return (
      <View style={{ gap: 8 }}>
        <Text muted>
          {open
            ? `Class at ${formatTime(batch.start_time)}. Check in before ${minutesToLabel(w.lateAfter)} to be on time.`
            : `Check-in opens at ${minutesToLabel(w.opens)}, ${academy.checkin_open_before_min} minutes before class.`}
        </Text>
        {academy.latitude == null && (
          <Text variant="small" color={c.warning}>
            The studio hasn’t set its location yet, so check-in won’t work.
          </Text>
        )}
        {canCheckIn ? (
          <Button title="Check in" onPress={checkIn} loading={busy === 'checkin'} disabled={!open} />
        ) : null}
        {canCheckIn && open ? (
          <Text muted variant="small">Your location is checked once, only when you tap.</Text>
        ) : null}
      </View>
    );
  }

  return (
    <>
      <Section title="Today">
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="label">{formatDate(now.date)}</Text>
            {classToday && !todayCancelled ? (
              <Text muted variant="small">
                {formatTime(batch.start_time)} – {formatTime(batch.end_time)}
              </Text>
            ) : null}
          </Row>
          {todayCard()}
        </Card>
        <ErrorBox message={error} />
      </Section>

      <Section title="Upcoming classes">
        {canRequestLeave && (
          <Field
            label="Can’t come? Reason (optional)"
            placeholder="Exam, unwell, travelling..."
            value={reason}
            onChangeText={setReason}
            maxLength={200}
          />
        )}
        <View style={{ gap: 8 }}>
          {upcoming.map((d) => {
            const leave = data?.leaves.find((l) => l.leave_date === d);
            const cancelled = data?.sessions.find((s) => s.class_date === d)?.cancelled;
            return (
              <Card key={d}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <Text variant="label">{formatDate(d)}</Text>
                    {leave?.reason ? <Text muted variant="small">{leave.reason}</Text> : null}
                  </View>
                  {cancelled ? (
                    <Badge tone="danger" label="Cancelled" />
                  ) : leave ? (
                    <Row>
                      <Badge tone="accent" label="On leave" />
                      {canRequestLeave && (
                        <Button title="Undo" small kind="ghost" loading={busy === d} onPress={() => cancelLeave(leave)} />
                      )}
                    </Row>
                  ) : canRequestLeave ? (
                    <Button title="Not coming" small kind="secondary" loading={busy === d} onPress={() => requestLeave(d)} />
                  ) : null}
                </Row>
              </Card>
            );
          })}
        </View>
      </Section>

      <Section title="Attendance" action={percent != null ? <Badge tone={percent >= 75 ? 'success' : 'warning'} label={`${percent}%`} /> : undefined}>
        {history.length === 0 ? (
          <Text muted>No classes recorded yet.</Text>
        ) : (
          <Card>
            {history.slice(0, 30).map((a) => (
              <Row key={a.id} style={{ justifyContent: 'space-between' }}>
                <Text>
                  {formatDate(a.class_date)}
                  {a.checked_in_at ? <Text muted variant="small">{`  ${formatClock(a.checked_in_at)}`}</Text> : null}
                </Text>
                <AttendanceBadge status={a.status} />
              </Row>
            ))}
          </Card>
        )}
      </Section>
    </>
  );
}
