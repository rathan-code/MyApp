import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  Accordion,
  Avatar,
  Button,
  EmptyState,
  ErrorBox,
  Field,
  Icon,
  IconTile,
  LinkButton,
  List,
  ListItem,
  Notice,
  ProgressBar,
  Row,
  Text,
  toneColors,
  type IconName,
} from '@/components/ui';
import { Colors } from '@/constants/theme';
import { STATUS_LABEL, checkinWindow, formatClock, formatDate, istNow, minutesToLabel } from '@/lib/attendance';
import { DAY_NAMES, formatTime } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy, Attendance, AttendanceStatus, Batch, ClassSession, Leave, Student } from '@/lib/types';

const MARKS: { status: AttendanceStatus; icon: IconName; tone: 'success' | 'warning' | 'danger' }[] = [
  { status: 'present', icon: 'checkmark', tone: 'success' },
  { status: 'late', icon: 'time', tone: 'warning' },
  { status: 'absent', icon: 'close', tone: 'danger' },
];

type Props = {
  academy: Academy;
  batches: Batch[];
  students: Student[];
  attendance: Attendance[];
  leaves: Leave[];
  sessions: ClassSession[];
  onChange: () => void;
};

/** Owner's view of today's classes: who checked in, quick marking, and cancelling a class */
export function TodayClasses({ academy, batches, students, attendance, leaves, sessions, onChange }: Props) {
  const now = istNow();
  const todays = batches.filter((b) => b.days.includes(now.dow));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function mark(studentId: string, status: AttendanceStatus) {
    setBusy(studentId);
    setError(null);
    const { error } = await supabase.rpc('mark_attendance', { p_student_id: studentId, p_date: now.date, p_status: status });
    setBusy(null);
    if (error) setError(errorMessage(error));
    else onChange();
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
    else onChange();
  }

  const nextDay = [1, 2, 3, 4, 5, 6, 7].map((i) => (now.dow + i) % 7).find((d) => batches.some((b) => b.days.includes(d)));

  return (
    <View style={{ gap: 16 }}>
      {academy.latitude == null && (
        <Notice
          tone="warning"
          icon="location-outline"
          action={
            <Button title="Set studio location" small icon="navigate" onPress={() => router.push(`/academy/${academy.id}/location`)} style={{ alignSelf: 'flex-start' }} />
          }>
          <Text variant="label">Studio location not set</Text>
          <Text variant="small" muted>
            Students can check in only after you pin your studio.
          </Text>
        </Notice>
      )}
      <ErrorBox message={error} />
      {todays.length === 0 ? (
        <EmptyState
          icon="cafe-outline"
          title="No classes today"
          text={nextDay != null ? `Next classes are on ${DAY_NAMES[nextDay]}.` : 'Add a batch to start taking attendance.'}
        />
      ) : (
        <List>
          {todays.map((b) => (
            <BatchToday
              key={b.id}
              academy={academy}
              batch={b}
              single={todays.length === 1}
              students={students.filter((s) => s.batch_id === b.id)}
              attendance={attendance.filter((a) => a.batch_id === b.id && a.class_date === now.date)}
              leaves={leaves.filter((l) => l.leave_date === now.date)}
              session={sessions.find((s) => s.batch_id === b.id && s.class_date === now.date)}
              busy={busy}
              onMark={mark}
              onCancel={setCancelled}
            />
          ))}
        </List>
      )}
    </View>
  );
}

function BatchToday(props: {
  academy: Academy;
  batch: Batch;
  single: boolean;
  students: Student[];
  attendance: Attendance[];
  leaves: Leave[];
  session: ClassSession | undefined;
  busy: string | null;
  onMark: (studentId: string, status: AttendanceStatus) => void;
  onCancel: (batchId: string, cancelled: boolean, reason?: string) => void;
}) {
  const { academy, batch, single, students, attendance, leaves, session, busy, onMark, onCancel } = props;
  const now = istNow();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const w = checkinWindow(batch, academy);
  const cancelled = !!session?.cancelled;
  const isOpen = now.minutes >= w.opens && now.minutes <= w.closes;

  const state = cancelled
    ? 'Cancelled'
    : now.minutes < w.opens
      ? `Check-in opens ${minutesToLabel(w.opens)}`
      : isOpen
        ? 'Check-in open now'
        : 'Check-in closed';

  const statusOf = (sid: string): AttendanceStatus | null =>
    attendance.find((a) => a.student_id === sid)?.status ?? (leaves.some((l) => l.student_id === sid) ? 'leave' : null);
  const here = students.filter((s) => ['present', 'late'].includes(statusOf(s.id) ?? '')).length;

  return (
    <Accordion
      defaultOpen={single || isOpen}
      left={<IconTile name={cancelled ? 'ban' : 'time-outline'} tone={cancelled ? 'danger' : isOpen ? 'success' : 'accent'} />}
      title={batch.name}
      subtitle={
        <Text variant="small" muted>
          {formatTime(batch.start_time)} – {formatTime(batch.end_time)} ·{' '}
          <Text variant="small" color={cancelled ? Colors.danger : isOpen ? Colors.success : Colors.textSecondary}>
            {state}
          </Text>
        </Text>
      }
      right={!cancelled && students.length > 0 ? <Text variant="heading">{`${here}/${students.length}`}</Text> : undefined}>
      {cancelled ? (
        <View style={{ gap: 10 }}>
          <Text muted>
            Cancelled for {formatDate(now.date)}
            {session?.cancel_reason ? `: ${session.cancel_reason}` : ''}. Students and parents were told.
          </Text>
          <Button title="Restore class" small kind="outline" icon="refresh" loading={busy === batch.id} onPress={() => onCancel(batch.id, false)} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : (
        <>
          {students.length > 0 && <ProgressBar value={here / students.length} tone="success" />}
          {students.length === 0 && <Text muted>No students in this batch yet.</Text>}
          <List>
            {students.map((s) => {
              const record = attendance.find((a) => a.student_id === s.id);
              const status = statusOf(s.id);
              const sub = record?.checked_in_at
                ? `Checked in ${formatClock(record.checked_in_at)}${record.distance_m != null ? ` · ${Math.round(record.distance_m)} m away` : ''}`
                : status
                  ? `${STATUS_LABEL[status]}${record?.source === 'owner' ? ' · marked by you' : ''}`
                  : 'Not checked in yet';
              return (
                <ListItem
                  key={s.id}
                  left={<Avatar name={s.full_name} size={34} tone={status === 'present' ? 'success' : status === 'late' ? 'warning' : status === 'absent' ? 'danger' : status === 'leave' ? 'info' : 'neutral'} />}
                  title={s.full_name}
                  subtitle={sub}
                  right={
                    <Row style={{ flexWrap: 'nowrap', gap: 6, opacity: busy === s.id ? 0.4 : 1 }}>
                      {MARKS.map((m) => (
                        <MarkButton key={m.status} icon={m.icon} tone={m.tone} selected={status === m.status} label={STATUS_LABEL[m.status]} onPress={() => onMark(s.id, m.status)} />
                      ))}
                    </Row>
                  }
                />
              );
            })}
          </List>
          {confirming ? (
            <View style={{ gap: 10 }}>
              <Field label="Reason for cancelling (optional)" placeholder="Holiday" value={reason} onChangeText={setReason} />
              <Text variant="small" muted>
                Everyone in this batch and their parents will get an alert.
              </Text>
              <Row style={{ flexWrap: 'nowrap' }}>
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
            <LinkButton title="Cancel today’s class" icon="close-circle-outline" onPress={() => setConfirming(true)} />
          )}
        </>
      )}
    </Accordion>
  );
}

function MarkButton({
  icon,
  tone,
  selected,
  label,
  onPress,
}: {
  icon: IconName;
  tone: 'success' | 'warning' | 'danger';
  selected: boolean;
  label: string;
  onPress: () => void;
}) {
  const [bg, fg] = toneColors(tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mark ${label}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={4}
      style={{
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? fg : bg,
      }}>
      <Icon name={icon} size={18} color={selected ? '#fff' : fg} />
    </Pressable>
  );
}
