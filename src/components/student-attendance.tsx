import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { CalendarData } from '@/components/attendance-calendar';
import { Badge, Button, ErrorBox, Field, Icon, IconTile, List, ListItem, Text, useColors } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { addDays, checkinWindow, formatClock, formatDate, getCurrentPosition, istNow, minutesToLabel, upcomingClassDates } from '@/lib/attendance';
import { formatTime } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy, Attendance, Batch, ClassSession, Leave } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

export type CheckinAcademy = Pick<Academy, 'latitude' | 'checkin_open_before_min' | 'late_after_min' | 'checkin_close_after_min'>;

/** Attendance, leave and cancelled classes for one student (live) */
export function useStudentAttendance(studentId: string, batchId: string | null | undefined) {
  const result = useLoad(async () => {
    if (!batchId) return { attendance: [] as Attendance[], leaves: [] as Leave[], sessions: [] as ClassSession[] };
    const since = addDays(istNow().date, -400);
    const [attendance, leaves, sessions] = await Promise.all([
      supabase.from('attendance').select('*').eq('student_id', studentId).gte('class_date', since).order('class_date', { ascending: false }).returns<Attendance[]>(),
      supabase.from('leaves').select('*').eq('student_id', studentId).gte('leave_date', since).order('leave_date').returns<Leave[]>(),
      supabase.from('class_sessions').select('*').eq('batch_id', batchId).gte('class_date', since).returns<ClassSession[]>(),
    ]);
    return { attendance: must(attendance), leaves: must(leaves), sessions: must(sessions) };
  });
  const { reload } = result;

  // The student's batch is known only after their details load
  useEffect(() => {
    if (batchId) reload();
  }, [batchId, reload]);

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

  return result;
}

export type StudentAttendanceData = NonNullable<ReturnType<typeof useStudentAttendance>['data']>;

export function toCalendar(batch: Batch, d: StudentAttendanceData | null, since?: string | null): CalendarData {
  return {
    classDays: batch.days,
    records: d?.attendance ?? [],
    cancelledDates: (d?.sessions ?? []).filter((s) => s.cancelled).map((s) => s.class_date),
    leaveDates: (d?.leaves ?? []).map((l) => l.leave_date),
    since,
  };
}

/** Today's class status with the Check in button (shown at the top of the student page) */
export function TodayCheckIn({
  studentId,
  academy,
  batch,
  data,
  canCheckIn,
  onDone,
}: {
  studentId: string;
  academy: CheckinAcademy;
  batch: Batch;
  data: StudentAttendanceData | null;
  canCheckIn: boolean;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = istNow();
  const w = checkinWindow(batch, academy);
  const classToday = batch.days.includes(now.dow);
  const record = data?.attendance.find((a) => a.class_date === now.date);
  const cancelled = data?.sessions.find((s) => s.class_date === now.date)?.cancelled;
  const onLeave = data?.leaves.some((l) => l.leave_date === now.date);
  const next = upcomingClassDates(batch.days, addDays(now.date, 1), 1)[0];

  async function checkIn() {
    setBusy(true);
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
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  let icon: Parameters<typeof IconTile>[0]['name'] = 'calendar-outline';
  let tone: 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' = 'accent';
  let title: string;
  let detail: string | null = null;
  let showButton = false;

  if (!classToday) {
    icon = 'cafe-outline';
    tone = 'neutral';
    title = 'No class today';
    detail = next ? `Next class ${formatDate(next)} at ${formatTime(batch.start_time)}` : null;
  } else if (cancelled) {
    icon = 'ban';
    tone = 'danger';
    title = 'Today’s class is cancelled';
  } else if (record?.status === 'present' || record?.status === 'late') {
    icon = 'checkmark-circle';
    tone = record.status === 'late' ? 'warning' : 'success';
    title = record.status === 'late' ? 'Checked in · late' : 'Checked in';
    detail = record.checked_in_at ? `at ${formatClock(record.checked_in_at)}` : record.source === 'owner' ? 'Marked by the academy' : null;
  } else if (record?.status === 'absent') {
    icon = 'close-circle';
    tone = 'danger';
    title = 'Marked absent today';
    detail = 'Ask the academy if this is a mistake.';
  } else if (onLeave || record?.status === 'leave') {
    icon = 'pause-circle';
    tone = 'info';
    title = 'On leave today';
  } else if (now.minutes > w.closes) {
    icon = 'time-outline';
    tone = 'neutral';
    title = 'Check-in closed';
    detail = 'Ask the academy to mark you if you attended.';
  } else {
    const open = now.minutes >= w.opens;
    icon = 'location';
    title = open && canCheckIn ? 'Class is on. Check in now' : `Class today at ${formatTime(batch.start_time)}`;
    detail = open
      ? canCheckIn
        ? `On time until ${minutesToLabel(w.lateAfter)}`
        : `Check-in open · not checked in yet`
      : `Check-in opens at ${minutesToLabel(w.opens)}`;
    showButton = canCheckIn;
  }

  const open = now.minutes >= w.opens;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconTile name={icon} tone={tone} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{title}</Text>
          {detail ? <Text muted>{detail}</Text> : null}
        </View>
      </View>
      {showButton && academy.latitude == null && (
        <Text variant="small" color={Colors.warning}>
          The studio hasn’t pinned its location yet, so check-in won’t work.
        </Text>
      )}
      {showButton && <Button title={open ? 'Check in' : 'Check-in not open yet'} icon="location" onPress={checkIn} loading={busy} disabled={!open} />}
      {showButton && open && (
        <Text variant="small" muted center>
          Your location is checked once, only when you tap.
        </Text>
      )}
      <ErrorBox message={error} />
    </View>
  );
}

/** Upcoming class dates with "Not coming" (leave) */
export function LeavePanel({
  studentId,
  batch,
  academy,
  data,
  canRequestLeave,
  onChange,
}: {
  studentId: string;
  batch: Batch;
  academy: CheckinAcademy;
  data: StudentAttendanceData | null;
  canRequestLeave: boolean;
  onChange: () => void;
}) {
  const [reason, setReason] = useState('');
  const c = useColors();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = istNow();
  const w = checkinWindow(batch, academy);
  const todayDone = batch.days.includes(now.dow) && (now.minutes > w.closes || !!data?.attendance.some((a) => a.class_date === now.date));
  const upcoming = upcomingClassDates(batch.days, todayDone ? addDays(now.date, 1) : now.date, 8);

  async function requestLeave(date: string) {
    setBusy(date);
    setError(null);
    const { error } = await supabase.rpc('request_leave', { p_student_id: studentId, p_date: date, p_reason: reason.trim() || undefined });
    setBusy(null);
    if (error) return setError(errorMessage(error));
    setReason('');
    onChange();
  }

  async function cancelLeave(leave: Leave) {
    setBusy(leave.leave_date);
    setError(null);
    const { error } = await supabase.rpc('cancel_leave', { p_leave_id: leave.id });
    setBusy(null);
    if (error) setError(errorMessage(error));
    else onChange();
  }

  return (
    <View style={{ gap: 16 }}>
      {canRequestLeave && (
        <Field
          label="Can’t make it? Add a reason (optional)"
          placeholder="Exam, unwell, travelling..."
          value={reason}
          onChangeText={setReason}
          maxLength={200}
          icon="chatbubble-ellipses-outline"
        />
      )}
      <ErrorBox message={error} />
      <List>
        {upcoming.map((d) => {
          const leave = data?.leaves.find((l) => l.leave_date === d);
          const cancelled = data?.sessions.find((s) => s.class_date === d)?.cancelled;
          return (
            <ListItem
              key={d}
              left={
                <View style={{ width: 44, alignItems: 'center' }}>
                  <Text variant="caption" color={c.accent}>
                    {formatDate(d).split(' ')[0]}
                  </Text>
                  <Text variant="heading">{Number(d.slice(8))}</Text>
                </View>
              }
              title={d === now.date ? 'Today' : formatDate(d)}
              subtitle={leave?.reason ? `Reason: ${leave.reason}` : `${formatTime(batch.start_time)} – ${formatTime(batch.end_time)}`}
              right={
                cancelled ? (
                  <Badge tone="danger" label="Cancelled" icon="ban" />
                ) : leave ? (
                  canRequestLeave ? (
                    <Button title="On leave · Undo" small kind="secondary" icon="arrow-undo" loading={busy === d} onPress={() => cancelLeave(leave)} />
                  ) : (
                    <Badge tone="info" label="On leave" />
                  )
                ) : canRequestLeave ? (
                  <Button title="Not coming" small kind="outline" loading={busy === d} onPress={() => requestLeave(d)} />
                ) : (
                  <Icon name="checkmark-circle-outline" color={Colors.textFaint} />
                )
              }
            />
          );
        })}
      </List>
    </View>
  );
}
