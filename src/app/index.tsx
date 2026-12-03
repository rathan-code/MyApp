import { router } from 'expo-router';
import { View } from 'react-native';

import { AttendanceBadge } from '@/components/status-badge';
import { AcademyLogo, Avatar, Badge, Button, EmptyState, ErrorBox, Hero, IconTile, List, ListItem, Loading, Row, Screen, Section, Stat, Text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { logoUrl, useApplyBrand, type BrandSource } from '@/lib/brand';
import { MONTHS, checkinWindow, istNow } from '@/lib/attendance';
import { DAY_NAMES, formatTime } from '@/lib/format';
import { Colors } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import type { Attendance, Batch, JoinStatus } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

type Membership = {
  id: string;
  full_name: string;
  status: JoinStatus;
  academy: { id: string; name: string; brand_color: string | null; logo_path: string | null; checkin_open_before_min: number; late_after_min: number; checkin_close_after_min: number } | null;
  batch: Pick<Batch, 'name' | 'days' | 'start_time' | 'end_time'> | null;
};

const MEMBERSHIP_FIELDS =
  'id, full_name, status, academy:academies(id, name, brand_color, logo_path, checkin_open_before_min, late_after_min, checkin_close_after_min), batch:batches(name, days, start_time, end_time)';

const FULL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Home() {
  const { profile, session } = useAuth();
  const uid = session!.user.id;
  const now = istNow();

  const { data, loading, error } = useLoad(async () => {
    const today = istNow().date;
    const academies = must(await supabase.from('academies').select('id, name, code, brand_color, logo_path').eq('owner_id', uid).order('created_at'));
    const ids = academies.map((a) => a.id);
    const [students, batches, attendance] = ids.length
      ? await Promise.all([
          supabase.from('students').select('academy_id, batch_id, status').in('academy_id', ids).neq('status', 'rejected'),
          supabase.from('batches').select('id, academy_id, name, days, start_time, end_time').in('academy_id', ids).order('start_time').returns<Batch[]>(),
          supabase.from('attendance').select('batch_id, status').in('academy_id', ids).eq('class_date', today),
        ]).then(([s, b, a]) => [must(s), must(b), must(a)] as const)
      : [[], [], []];

    const classes = must(
      await supabase.from('students').select(MEMBERSHIP_FIELDS).eq('user_id', uid).neq('status', 'rejected').returns<Membership[]>(),
    );
    const links = must(
      await supabase.from('guardians').select(`student:students(${MEMBERSHIP_FIELDS})`).eq('user_id', uid).returns<{ student: Membership | null }[]>(),
    );
    const children = links.map((l) => l.student).filter((s): s is Membership => !!s && s.status !== 'rejected');
    const memberIds = [...classes, ...children].map((m) => m.id);
    const myToday = memberIds.length
      ? must(await supabase.from('attendance').select('student_id, status').in('student_id', memberIds).eq('class_date', today).returns<Pick<Attendance, 'student_id' | 'status'>[]>())
      : [];

    return {
      academies: academies.map((a) => ({
        ...a,
        pending: students.filter((s) => s.academy_id === a.id && s.status === 'pending').length,
        active: students.filter((s) => s.academy_id === a.id && s.status === 'approved').length,
      })),
      todayBatches: batches
        .filter((b) => b.days.includes(istNow().dow))
        .map((b) => ({
          ...b,
          academyName: academies.find((a) => a.id === b.academy_id)?.name ?? '',
          total: students.filter((s) => s.batch_id === b.id && s.status === 'approved').length,
          here: attendance.filter((x) => x.batch_id === b.id && (x.status === 'present' || x.status === 'late')).length,
        })),
      classes,
      children,
      myToday,
    };
  });

  // With one academy the app takes on its colour and logo; with several it keeps the StudioPass colours
  const mine = data
    ? [...data.academies, ...[...data.classes, ...data.children].flatMap((m) => (m.academy ? [m.academy] : []))]
    : null;
  const unique = mine ? [...new Map(mine.map((a) => [a.id, a])).values()] : null;
  const brand: BrandSource | null | undefined = unique === null ? undefined : unique.length === 1 ? unique[0]! : null;
  useApplyBrand(brand);

  if (loading) return <Loading />;

  const role = profile?.primary_role;
  const firstName = profile?.full_name.split(' ')[0] ?? '';
  const hour = Math.floor(now.minutes / 60);
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const dateLabel = `${FULL_DAYS[now.dow]}, ${Number(now.date.slice(8))} ${MONTHS[Number(now.date.slice(5, 7)) - 1]}`;

  const owns = (data?.academies.length ?? 0) > 0;
  const nothing = data && !owns && !data.classes.length && !data.children.length;
  const pendingTotal = data?.academies.reduce((n, a) => n + a.pending, 0) ?? 0;
  const hereTotal = data?.todayBatches.reduce((n, b) => n + b.here, 0) ?? 0;
  const expectedTotal = data?.todayBatches.reduce((n, b) => n + b.total, 0) ?? 0;

  return (
    <Screen
      hero={
        <Hero
          eyebrow={brand ? `${brand.name} · ${dateLabel}` : dateLabel}
          title={`${greeting}, ${firstName}`}
          right={brand?.logo_path ? <AcademyLogo url={logoUrl(brand.logo_path)} name={brand.name} size={52} /> : undefined}
          subtitle={
            owns
              ? 'Here’s how your studio looks today.'
              : data?.children.length
                ? 'Here’s how your children are doing.'
                : data?.classes.length
                  ? 'Here’s your class schedule.'
                  : 'Welcome to StudioPass.'
          }>
          {owns && (
            <Row style={{ flexWrap: 'nowrap', marginTop: 4 }}>
              <Stat value={data!.todayBatches.length} label="Classes today" />
              <Stat value={expectedTotal ? `${hereTotal}/${expectedTotal}` : '–'} label="Checked in" tone="success" />
              <Stat value={pendingTotal} label="To approve" tone={pendingTotal ? 'warning' : 'neutral'} />
            </Row>
          )}
        </Hero>
      }>
      <ErrorBox message={error} />

      {owns && (
        <Section title="Your academies">
          <List>
            {data!.academies.map((a) => (
              <ListItem
                key={a.id}
                left={<AcademyLogo url={logoUrl(a.logo_path)} name={a.name} />}
                title={a.name}
                subtitle={`${a.active} ${a.active === 1 ? 'student' : 'students'} · Code ${a.code}`}
                right={a.pending > 0 ? <Badge tone="warning" label={`${a.pending} new`} /> : undefined}
                onPress={() => router.push(`/academy/${a.id}`)}
              />
            ))}
          </List>
        </Section>
      )}

      {owns && data!.todayBatches.length > 0 && (
        <Section title="Today’s classes">
          <List>
            {data!.todayBatches.map((b) => (
              <ListItem
                key={b.id}
                left={<IconTile name="time-outline" tone="info" />}
                title={b.name}
                subtitle={`${formatTime(b.start_time)} · ${b.academyName}`}
                right={<Text variant="label" color={b.here ? Colors.success : undefined}>{`${b.here}/${b.total}`}</Text>}
                onPress={() => router.push(`/academy/${b.academy_id}`)}
              />
            ))}
          </List>
        </Section>
      )}

      {data && data.classes.length > 0 && (
        <Section title="Your classes">
          <List>
            {data.classes.map((m) => (
              <MembershipRow key={m.id} m={m} status={data.myToday.find((t) => t.student_id === m.id)?.status} />
            ))}
          </List>
        </Section>
      )}

      {data && data.children.length > 0 && (
        <Section title="Your children">
          <List>
            {data.children.map((m) => (
              <MembershipRow key={m.id} m={m} child status={data.myToday.find((t) => t.student_id === m.id)?.status} />
            ))}
          </List>
        </Section>
      )}

      {nothing && (
        <View>
          {role === 'owner' ? (
            <EmptyState
              icon="business-outline"
              title="Set up your academy"
              text="Create your academy to get a code you can share with students and parents."
              action={<Button title="Create an academy" icon="add" onPress={() => router.push('/academy/new')} />}
            />
          ) : role === 'parent' ? (
            <EmptyState
              icon="people-outline"
              title="Add your child"
              text="Ask the academy for its 6-letter code to follow your child’s classes and attendance."
              action={<Button title="Add my child" icon="person-add" onPress={() => router.push({ pathname: '/join', params: { mode: 'child' } })} />}
            />
          ) : (
            <EmptyState
              icon="sparkles-outline"
              title="Join your academy"
              text="Ask your academy for its 6-letter code. You’ll be able to check in once they approve you."
              action={<Button title="Join an academy" icon="enter-outline" onPress={() => router.push({ pathname: '/join', params: { mode: 'self' } })} />}
            />
          )}
          <Text variant="small" muted center>
            More options are in the menu ☰
          </Text>
        </View>
      )}
    </Screen>
  );
}

function MembershipRow({ m, child, status }: { m: Membership; child?: boolean; status?: Attendance['status'] }) {
  const now = istNow();
  let right = null;
  let line = m.batch ? `${m.batch.name} · ${formatTime(m.batch.start_time)}` : 'No batch yet';
  if (m.status === 'pending') right = <Badge tone="warning" label="Awaiting approval" />;
  else if (m.batch && m.academy) {
    const today = m.batch.days.includes(now.dow);
    if (status) right = <AttendanceBadge status={status} />;
    else if (today) {
      const w = checkinWindow(m.batch, m.academy);
      right =
        now.minutes >= w.opens && now.minutes <= w.closes ? (
          <Badge tone="accent" icon="location" label="Check in now" />
        ) : now.minutes < w.opens ? (
          <Badge tone="accent" label={`Today ${formatTime(m.batch.start_time)}`} />
        ) : null;
    } else {
      const next = [1, 2, 3, 4, 5, 6, 7].map((i) => (now.dow + i) % 7).find((d) => m.batch!.days.includes(d));
      if (next != null) line += ` · next ${DAY_NAMES[next]}`;
    }
  }
  return (
    <ListItem
      left={child ? <Avatar name={m.full_name} /> : <AcademyLogo url={logoUrl(m.academy?.logo_path)} name={m.academy?.name ?? 'Academy'} />}
      title={child ? m.full_name : (m.academy?.name ?? 'Academy')}
      subtitle={child ? `${m.academy?.name ?? ''} · ${line}` : line}
      right={right}
      onPress={() => router.push(`/student/${m.id}`)}
    />
  );
}
