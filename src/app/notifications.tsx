import { useEffect } from 'react';
import { View } from 'react-native';

import { Card, ErrorBox, Loading, Notice, Row, Screen, Text, useColors } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatClock, formatDate, istNow } from '@/lib/attendance';
import { openNotification, pushSupported } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import type { AppNotification } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

function when(iso: string) {
  const x = new Date(new Date(iso).getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
  return x === istNow().date ? formatClock(iso) : `${formatDate(x)}, ${formatClock(iso)}`;
}

export default function Notifications() {
  const c = useColors();
  const { session } = useAuth();
  const uid = session!.user.id;

  const { data, loading, error, reload } = useLoad(async () => {
    const list = must(
      await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100).returns<AppNotification[]>(),
    );
    // Opening the inbox marks everything as read
    if (list.some((n) => !n.read_at)) {
      await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', uid).is('read_at', null);
    }
    return list;
  });

  useEffect(() => {
    const channel = supabase
      .channel(`inbox-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [uid, reload]);

  if (loading) return <Loading />;

  return (
    <Screen>
      <ErrorBox message={error} />
      {!pushSupported && (
        <Notice>
          <Text variant="small">
            Phone alerts (push) work in the installed StudioPass app. In this preview, alerts show here.
          </Text>
        </Notice>
      )}
      {data?.length === 0 && <Text muted>No alerts yet. Missed classes, leave, join requests and cancelled classes show up here.</Text>}
      <View style={{ gap: 8 }}>
        {data?.map((n) => (
          <Card key={n.id} onPress={() => openNotification(n.data)}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Row style={{ flex: 1 }}>
                {!n.read_at && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} />}
                <Text variant="label" style={{ flex: 1 }}>
                  {n.title}
                </Text>
              </Row>
              <Text muted variant="small">
                {when(n.created_at)}
              </Text>
            </Row>
            <Text muted>{n.body}</Text>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
