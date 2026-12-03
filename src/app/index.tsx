import { Stack, router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { StatusBadge } from '@/components/status-badge';
import { Badge, Button, Card, ErrorBox, Loading, Row, Screen, Section, Text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatDays, formatTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Batch, JoinStatus } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

type Membership = {
  id: string;
  full_name: string;
  status: JoinStatus;
  academy: { name: string } | null;
  batch: Pick<Batch, 'name' | 'days' | 'start_time' | 'end_time'> | null;
};

const MEMBERSHIP_FIELDS = 'id, full_name, status, academy:academies(name), batch:batches(name, days, start_time, end_time)';

export default function Home() {
  const { profile, session, signOut } = useAuth();
  const uid = session!.user.id;

  const { data, loading, error, reload } = useLoad(async () => {
    const academies = must(await supabase.from('academies').select('id, name, code').eq('owner_id', uid).order('created_at'));
    const ids = academies.map((a) => a.id);
    const pending = ids.length
      ? must(await supabase.from('students').select('academy_id').eq('status', 'pending').in('academy_id', ids))
      : [];
    const classes = must(
      await supabase.from('students').select(MEMBERSHIP_FIELDS).eq('user_id', uid).neq('status', 'rejected').returns<Membership[]>(),
    );
    const links = must(
      await supabase.from('guardians').select(`student:students(${MEMBERSHIP_FIELDS})`).eq('user_id', uid).returns<{ student: Membership | null }[]>(),
    );
    const children = links.map((l) => l.student).filter((s): s is Membership => !!s && s.status !== 'rejected');
    const { count: unread } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
    return {
      unread: unread ?? 0,
      academies: academies.map((a) => ({ ...a, pending: pending.filter((p) => p.academy_id === a.id).length })),
      classes,
      children,
    };
  });

  // New alerts update the count (and join requests / approvals) straight away
  useEffect(() => {
    const channel = supabase
      .channel(`home-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [uid, reload]);

  const role = profile?.primary_role;
  const unread = data?.unread ?? 0;
  const actions = [
    { key: 'owner', title: 'Create an academy', onPress: () => router.push('/academy/new') },
    { key: 'student', title: 'Join an academy', onPress: () => router.push({ pathname: '/join', params: { mode: 'self' } }) },
    { key: 'parent', title: 'Add my child', onPress: () => router.push({ pathname: '/join', params: { mode: 'child' } }) },
  ].sort((a, b) => (a.key === role ? -1 : b.key === role ? 1 : 0));

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Button
              title={unread ? `Alerts (${unread})` : 'Alerts'}
              kind={unread ? 'secondary' : 'ghost'}
              small
              onPress={() => router.push('/notifications')}
            />
          ),
        }}
      />
      {loading ? (
        <Loading />
      ) : (
        <Screen>
          <Text variant="title">Hi, {profile?.full_name.split(' ')[0]}</Text>
          <ErrorBox message={error} />

          {data && data.academies.length > 0 && (
            <Section title="Your academies">
              {data.academies.map((a) => (
                <Card key={a.id} onPress={() => router.push(`/academy/${a.id}`)}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="heading">{a.name}</Text>
                    {a.pending > 0 && <Badge tone="warning" label={`${a.pending} to approve`} />}
                  </Row>
                  <Text muted>Code {a.code}</Text>
                </Card>
              ))}
            </Section>
          )}

          {data && data.classes.length > 0 && (
            <Section title="Your classes">
              {data.classes.map((m) => (
                <MembershipCard key={m.id} m={m} />
              ))}
            </Section>
          )}

          {data && data.children.length > 0 && (
            <Section title="Your children">
              {data.children.map((m) => (
                <MembershipCard key={m.id} m={m} showName />
              ))}
            </Section>
          )}

          {data && !data.academies.length && !data.classes.length && !data.children.length && (
            <Text muted>
              {role === 'owner'
                ? 'Start by creating your academy. You will get a code to share with students.'
                : 'Ask your academy for its 6-letter code, then join below.'}
            </Text>
          )}

          <View style={{ gap: 12 }}>
            {actions.map((a, i) => (
              <Button key={a.key} title={a.title} kind={i === 0 ? 'primary' : 'secondary'} onPress={a.onPress} />
            ))}
          </View>
          <Button title="Sign out" kind="ghost" small onPress={signOut} style={{ alignSelf: 'center' }} />
        </Screen>
      )}
    </>
  );
}

function MembershipCard({ m, showName }: { m: Membership; showName?: boolean }) {
  return (
    <Card onPress={() => router.push(`/student/${m.id}`)}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="heading">{showName ? m.full_name : m.academy?.name}</Text>
        <StatusBadge status={m.status} />
      </Row>
      {showName && <Text>{m.academy?.name}</Text>}
      {m.batch && (
        <Text muted>
          {m.batch.name} · {formatDays(m.batch.days)} · {formatTime(m.batch.start_time)}
        </Text>
      )}
    </Card>
  );
}
