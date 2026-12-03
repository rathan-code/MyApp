import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Share, View } from 'react-native';

import { WeekStrip, type CalendarData } from '@/components/attendance-calendar';
import { TodayClasses } from '@/components/today-classes';
import {
  AcademyLogo,
  Accordion,
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorBox,
  Hero,
  IconButton,
  IconTile,
  LinkButton,
  List,
  ListItem,
  Loading,
  Notice,
  Row,
  Screen,
  Section,
  Segmented,
  Stat,
  Text,
  useColors,
} from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useApplyBrand, logoUrl } from '@/lib/brand';
import { addDays, attendancePercent, istNow, mapsLink } from '@/lib/attendance';
import { formatDays, formatPhone, formatRupees, formatTime } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy, Attendance, Batch, ClassSession, Guardian, Leave, Student } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

type StudentRow = Student & {
  decided_at: string | null;
  batch: { name: string } | null;
  requester: { full_name: string; phone: string | null } | null;
  guardians: Guardian[];
};

type Tab = 'today' | 'students' | 'batches' | 'studio';

export default function AcademyDashboard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>('today');
  const [deciding, setDeciding] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const c = useColors();

  const { data, loading, error, reload } = useLoad(async () => {
    const since = addDays(istNow().date, -70);
    const [academy, batches, students, attendance, leaves] = await Promise.all([
      supabase.from('academies').select('*').eq('id', id).single<Academy>(),
      supabase.from('batches').select('*').eq('academy_id', id).order('start_time').returns<Batch[]>(),
      supabase
        .from('students')
        .select('*, batch:batches(name), requester:profiles!students_requested_by_fkey(full_name, phone), guardians(id, full_name, phone, user_id)')
        .eq('academy_id', id)
        .neq('status', 'rejected')
        .order('full_name')
        .returns<StudentRow[]>(),
      supabase.from('attendance').select('*').eq('academy_id', id).gte('class_date', since).returns<Attendance[]>(),
      supabase.from('leaves').select('*').eq('academy_id', id).gte('leave_date', since).returns<Leave[]>(),
    ]);
    const b = must(batches);
    const sessions = b.length
      ? must(await supabase.from('class_sessions').select('*').in('batch_id', b.map((x) => x.id)).gte('class_date', since).returns<ClassSession[]>())
      : [];
    return { academy: must(academy), batches: b, students: must(students), attendance: must(attendance), leaves: must(leaves), sessions };
  });

  // Join requests and check-ins appear as they happen
  useEffect(() => {
    const channel = supabase
      .channel(`academy-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students', filter: `academy_id=eq.${id}` }, () => reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `academy_id=eq.${id}` }, () => reload())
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

  // Everyone in this academy sees its colour and logo
  useApplyBrand(data ? data.academy : undefined);

  if (loading) return <Loading />;
  if (!data) return <Screen><ErrorBox message={error ?? 'Academy not found.'} /></Screen>;

  const { academy, batches, students, attendance, leaves, sessions } = data;
  const pending = students.filter((s) => s.status === 'pending');
  const active = students.filter((s) => s.status === 'approved');
  const now = istNow();
  const todayIds = new Set(batches.filter((b) => b.days.includes(now.dow)).map((b) => b.id));
  const expected = active.filter((s) => s.batch_id && todayIds.has(s.batch_id)).length;
  const here = attendance.filter((a) => a.class_date === now.date && (a.status === 'present' || a.status === 'late')).length;

  async function shareCode() {
    const message = `Join ${academy.name} on StudioPass.\nOpen the app, tap "Join an academy" and enter code: ${academy.code}`;
    try {
      await Share.share({ message });
    } catch {
      // Sharing isn't available in every browser; the code is shown on screen anyway
    }
  }

  function calendarFor(s: StudentRow): CalendarData {
    const batch = batches.find((b) => b.id === s.batch_id);
    return {
      classDays: batch?.days ?? [],
      records: attendance.filter((a) => a.student_id === s.id),
      cancelledDates: sessions.filter((x) => x.batch_id === s.batch_id && x.cancelled).map((x) => x.class_date),
      leaveDates: leaves.filter((l) => l.student_id === s.id).map((l) => l.leave_date),
      since: s.decided_at?.slice(0, 10),
    };
  }

  return (
    <Screen
      hero={
        <Hero
          eyebrow="Academy"
          left={<AcademyLogo url={logoUrl(academy.logo_path)} name={academy.name} size={52} />}
          title={academy.name}
          subtitle={academy.address}
          right={<IconButton icon="share-social-outline" label="Share academy code" onPress={shareCode} filled color={c.accent} />}>
          <Row style={{ flexWrap: 'nowrap' }}>
            <Stat value={active.length} label="Students" />
            <Stat value={batches.length} label="Batches" />
            <Stat value={expected ? `${here}/${expected}` : '–'} label="Here today" tone="success" />
          </Row>
        </Hero>
      }>
      <ErrorBox message={error ?? actionError} />

      {pending.length > 0 && (
        <Notice tone="warning" icon="person-add-outline">
          <Text variant="label">
            {pending.length} join {pending.length === 1 ? 'request' : 'requests'}
          </Text>
          <List>
            {pending.map((s) => {
              const forChild = s.user_id === null;
              const parent = forChild ? s.requester : s.guardians[0];
              return (
                <ListItem
                  key={s.id}
                  left={<Avatar name={s.full_name} size={36} tone="warning" />}
                  title={s.full_name}
                  subtitle={[
                    s.batch?.name ?? 'No batch chosen',
                    forChild ? `added by ${s.requester?.full_name ?? 'parent'}` : formatPhone(s.requester?.phone),
                    !forChild && parent ? `parent ${formatPhone(parent.phone)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  right={
                    <Row style={{ flexWrap: 'nowrap', gap: 6 }}>
                      <IconButton icon="close" label={`Reject ${s.full_name}`} color={Colors.danger} onPress={() => decide(s.id, false)} />
                      <Button title="Approve" small onPress={() => decide(s.id, true)} loading={deciding === s.id} />
                    </Row>
                  }
                />
              );
            })}
          </List>
        </Notice>
      )}

      <Segmented
        options={[
          { value: 'today', label: 'Today' },
          { value: 'students', label: 'Students' },
          { value: 'batches', label: 'Batches' },
          { value: 'studio', label: 'Studio' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'today' && (
        <TodayClasses
          academy={academy}
          batches={batches}
          students={active}
          attendance={attendance}
          leaves={leaves}
          sessions={sessions}
          onChange={reload}
        />
      )}

      {tab === 'students' &&
        (active.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="No students yet"
            text="Share your academy code. Join requests show up at the top of this page."
            action={<Button title="Share academy code" icon="share-social-outline" onPress={shareCode} />}
          />
        ) : (
          <List>
            {active.map((s) => {
              const cal = calendarFor(s);
              const pct = attendancePercent(cal.records.map((r) => r.status));
              return (
                <Accordion
                  key={s.id}
                  left={<Avatar name={s.full_name} size={38} />}
                  title={s.full_name}
                  subtitle={s.batch?.name ?? 'No batch'}
                  right={pct != null ? <Badge tone={pct >= 75 ? 'success' : 'warning'} label={`${pct}%`} /> : undefined}>
                  <Text variant="caption">This week</Text>
                  <WeekStrip data={cal} />
                  <View style={{ gap: 4 }}>
                    <Text variant="caption">Parents</Text>
                    {s.guardians.length === 0 ? (
                      <Text muted>No parent added</Text>
                    ) : (
                      s.guardians.map((g) => (
                        <Text key={g.id}>
                          {g.full_name || 'Parent'}
                          {/^\d+$/.test(g.phone) ? <Text muted>{`  ${formatPhone(g.phone)}`}</Text> : null}
                        </Text>
                      ))
                    )}
                  </View>
                  <LinkButton title="Full attendance and details" icon="arrow-forward" onPress={() => router.push(`/student/${s.id}`)} />
                </Accordion>
              );
            })}
          </List>
        ))}

      {tab === 'batches' && (
        <View style={{ gap: 8 }}>
          {batches.length === 0 ? (
            <EmptyState
              icon="calendar-outline"
              title="Add your first batch"
              text="Batches are your class groups with fixed days and times. Students pick one when they join."
              action={<Button title="Add batch" icon="add" onPress={() => router.push(`/academy/${academy.id}/batch-new`)} />}
            />
          ) : (
            <>
              <Row style={{ justifyContent: 'flex-end' }}>
                <LinkButton title="Add batch" icon="add-circle-outline" onPress={() => router.push(`/academy/${academy.id}/batch-new`)} />
              </Row>
              <List>
                {batches.map((b) => {
                  const inBatch = active.filter((s) => s.batch_id === b.id);
                  return (
                    <Accordion
                      key={b.id}
                      left={<IconTile name="calendar" tone={b.days.includes(now.dow) ? 'success' : 'accent'} />}
                      title={b.name}
                      subtitle={`${formatDays(b.days)} · ${formatTime(b.start_time)} – ${formatTime(b.end_time)}`}
                      right={<Text variant="label">{formatRupees(b.monthly_fee)}</Text>}>
                      <Row>
                        <Badge label={`${inBatch.length} ${inBatch.length === 1 ? 'student' : 'students'}`} tone="accent" icon="people" />
                        <Badge label={`${formatRupees(b.monthly_fee)} / month`} icon="wallet-outline" />
                      </Row>
                      {inBatch.length > 0 ? (
                        <Text muted>{inBatch.map((s) => s.full_name).join(', ')}</Text>
                      ) : (
                        <Text muted>No students in this batch yet.</Text>
                      )}
                    </Accordion>
                  );
                })}
              </List>
            </>
          )}
        </View>
      )}

      {tab === 'studio' && (
        <View style={{ gap: 24 }}>
          <Section title="Academy code">
            <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
              <Text selectable color={c.accent} style={{ fontSize: 36, fontWeight: '800', letterSpacing: 8 }}>
                {academy.code}
              </Text>
              <Text muted variant="small" center>
                Students and parents enter this code in the app to ask to join.
              </Text>
            </View>
            <Button title="Share code" kind="secondary" icon="share-social-outline" onPress={shareCode} />
          </Section>
          <Section title="Look of your academy">
            <List>
              <ListItem
                left={<AcademyLogo url={logoUrl(academy.logo_path)} name={academy.name} size={40} />}
                title="Logo and colour"
                subtitle={
                  academy.logo_path || academy.brand_color
                    ? 'Students and parents see your logo and colour in the app'
                    : 'Add your logo and pick your colour'
                }
                onPress={() => router.push(`/academy/${academy.id}/branding`)}
              />
            </List>
          </Section>
          <Section title="Check-in">
            <List>
              <ListItem
                left={<IconTile name="location" tone={academy.latitude == null ? 'warning' : 'success'} />}
                title="Studio location"
                subtitle={academy.latitude == null ? 'Not set: students can’t check in yet' : `Within ${academy.checkin_radius_m} m of the pin`}
                onPress={() => router.push(`/academy/${academy.id}/location`)}
              />
              {academy.latitude != null && academy.longitude != null && (
                <ListItem
                  left={<IconTile name="map-outline" />}
                  title="View on Google Maps"
                  subtitle={`${academy.latitude.toFixed(5)}, ${academy.longitude.toFixed(5)}`}
                  onPress={() => Linking.openURL(mapsLink(academy.latitude!, academy.longitude!))}
                />
              )}
              <ListItem
                left={<IconTile name="time-outline" />}
                title="Check-in times"
                subtitle={`Opens ${academy.checkin_open_before_min} min before class · late after ${academy.late_after_min} min · closes ${academy.checkin_close_after_min} min after start`}
              />
              <ListItem
                left={<IconTile name="notifications-outline" />}
                title="Missed-class alerts"
                subtitle="Sent to the student and parents when check-in closes"
              />
            </List>
          </Section>
        </View>
      )}
    </Screen>
  );
}
