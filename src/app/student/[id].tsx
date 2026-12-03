import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AttendanceCalendar } from '@/components/attendance-calendar';
import { StatusBadge } from '@/components/status-badge';
import { LeavePanel, TodayCheckIn, toCalendar, useStudentAttendance, type CheckinAcademy } from '@/components/student-attendance';
import {
  AcademyLogo,
  Accordion,
  Avatar,
  Badge,
  Button,
  ErrorBox,
  Field,
  Hero,
  IconTile,
  List,
  ListItem,
  Loading,
  Notice,
  Screen,
  Section,
  Segmented,
  Text,
  useColors,
} from '@/components/ui';
import { withAlpha } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { logoUrl, useApplyBrand } from '@/lib/brand';
import { formatDays, formatPhone, formatRupees, formatTime, normalizeIndianPhone } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy, Batch, Guardian, Student } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

type Detail = Student & {
  decided_at: string | null;
  academy: (Pick<Academy, 'name' | 'address' | 'owner_id' | 'brand_color' | 'logo_path'> & CheckinAcademy) | null;
  batch: Batch | null;
  guardians: Guardian[];
};

type Tab = 'attendance' | 'leave' | 'details';

export default function StudentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const uid = session!.user.id;
  const [tab, setTab] = useState<Tab>('attendance');

  const { data: s, loading, error: loadError, reload } = useLoad(async () =>
    must(
      await supabase
        .from('students')
        .select(
          '*, academy:academies(name, address, owner_id, brand_color, logo_path, latitude, checkin_open_before_min, late_after_min, checkin_close_after_min), batch:batches(*), guardians(id, full_name, phone, user_id)',
        )
        .eq('id', id)
        .single<Detail>(),
    ),
  );
  const att = useStudentAttendance(id, s?.batch_id);
  const c = useColors();
  // Students and parents see their academy's colour and logo
  useApplyBrand(s ? s.academy : undefined);

  if (loading) return <Loading />;
  if (!s) return <Screen><ErrorBox message={loadError ?? 'Not found.'} /></Screen>;

  const isOwner = s.academy?.owner_id === uid;
  const isSelf = s.user_id === uid;
  const isParent = s.guardians.some((g) => g.user_id === uid);
  const canAddParent = isOwner || isSelf || s.requested_by === uid;
  const active = s.status === 'approved' && !!s.batch && !!s.academy;

  return (
    <Screen
      hero={
        <Hero
          eyebrow={s.academy?.name}
          title={s.full_name}
          subtitle={s.batch ? `${s.batch.name} · ${formatDays(s.batch.days)} · ${formatTime(s.batch.start_time)}` : 'No batch yet'}
          left={<Avatar name={s.full_name} size={56} />}
          right={s.academy ? <AcademyLogo url={logoUrl(s.academy.logo_path)} name={s.academy.name} size={44} /> : undefined}>
          {s.status !== 'approved' && <StatusBadge status={s.status} />}
          {active && (
            <View style={{ backgroundColor: c.background, borderRadius: 16, padding: 16, boxShadow: `0 2px 10px ${withAlpha(c.accent, 0.1)}` }}>
              <TodayCheckIn
                studentId={s.id}
                academy={s.academy!}
                batch={s.batch!}
                data={att.data}
                canCheckIn={isSelf || isParent}
                onDone={att.reload}
              />
            </View>
          )}
        </Hero>
      }>
      {s.status === 'pending' && (
        <Notice tone="warning" icon="hourglass-outline">
          <Text>Waiting for the academy to approve. Attendance and check-in appear here once approved.</Text>
        </Notice>
      )}
      {s.status === 'rejected' && (
        <Notice tone="danger" icon="close-circle-outline">
          <Text>The academy didn’t approve this request. Contact them if you think it’s a mistake.</Text>
        </Notice>
      )}

      {active ? (
        <Segmented
          options={[
            { value: 'attendance', label: 'Attendance' },
            { value: 'leave', label: 'Leave' },
            { value: 'details', label: 'Details' },
          ]}
          value={tab}
          onChange={setTab}
        />
      ) : null}

      {active && tab === 'attendance' && <AttendanceCalendar data={toCalendar(s.batch!, att.data, s.decided_at?.slice(0, 10))} />}

      {active && tab === 'leave' && (
        <LeavePanel
          studentId={s.id}
          batch={s.batch!}
          academy={s.academy!}
          data={att.data}
          canRequestLeave={isSelf || isParent || s.requested_by === uid}
          onChange={att.reload}
        />
      )}

      {(!active || tab === 'details') && <Details s={s} canAddParent={canAddParent} onChange={reload} />}
    </Screen>
  );
}

function Details({ s, canAddParent, onChange }: { s: Detail; canAddParent: boolean; onChange: () => void }) {
  const [gName, setGName] = useState('');
  const [gPhone, setGPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addParent() {
    const phone = normalizeIndianPhone(gPhone);
    if (!phone) return setError('Enter a 10-digit Indian mobile number.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('invite_guardian', { p_student_id: s.id, p_name: gName.trim(), p_phone: phone });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setGName('');
    setGPhone('');
    onChange();
  }

  return (
    <View style={{ gap: 24 }}>
      <Section title="Class">
        <List>
          <ListItem left={<AcademyLogo url={logoUrl(s.academy?.logo_path)} name={s.academy?.name ?? 'Academy'} size={40} />} title={s.academy?.name ?? 'Academy'} subtitle={s.academy?.address ?? undefined} />
          {s.batch && (
            <ListItem
              left={<IconTile name="calendar-outline" />}
              title={s.batch.name}
              subtitle={`${formatDays(s.batch.days)} · ${formatTime(s.batch.start_time)} – ${formatTime(s.batch.end_time)}`}
            />
          )}
          {s.batch && <ListItem left={<IconTile name="wallet-outline" />} title="Monthly fee" right={<Text variant="label">{formatRupees(s.batch.monthly_fee)}</Text>} />}
        </List>
      </Section>

      <Section title="Parents">
        <List>
          {s.guardians.map((g) => (
            <ListItem
              key={g.id}
              left={<Avatar name={g.full_name || 'Parent'} size={38} tone="info" />}
              title={g.full_name || 'Parent'}
              subtitle={/^\d+$/.test(g.phone) ? formatPhone(g.phone) : undefined}
              right={g.user_id ? <Badge tone="success" label="On the app" /> : <Badge label="Invited" />}
            />
          ))}
          {s.guardians.length === 0 && <ListItem left={<IconTile name="people-outline" tone="neutral" />} title="No parent added yet" />}
          {canAddParent && (
            <Accordion left={<IconTile name="person-add-outline" />} title="Add a parent" subtitle="They’ll see attendance when they sign in">
              <Field label="Parent’s name" placeholder="Sunita Sharma" value={gName} onChangeText={setGName} icon="person-outline" />
              <Field label="Mobile number" placeholder="98765 43210" keyboardType="phone-pad" value={gPhone} onChangeText={setGPhone} icon="call-outline" />
              <ErrorBox message={error} />
              <Button title="Add parent" icon="add" onPress={addParent} loading={busy} />
            </Accordion>
          )}
        </List>
      </Section>
    </View>
  );
}
