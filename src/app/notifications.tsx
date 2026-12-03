import { useEffect } from "react";
import { View } from "react-native";

import { useUnread } from "@/components/alerts";
import {
  EmptyState,
  ErrorBox,
  IconTile,
  List,
  ListItem,
  Loading,
  Notice,
  Screen,
  Section,
  Text,
  useColors,
  type IconName,
} from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { formatClock, formatDate, istNow } from "@/lib/attendance";
import { openNotification, pushSupported } from "@/lib/push";
import { supabase } from "@/lib/supabase";
import type { AppNotification } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

const KIND: Record<
  string,
  { icon: IconName; tone: "accent" | "success" | "warning" | "danger" | "info" }
> = {
  absent: { icon: "close-circle", tone: "danger" },
  leave: { icon: "pause-circle", tone: "info" },
  join_request: { icon: "person-add", tone: "accent" },
  decision: { icon: "checkmark-circle", tone: "success" },
  class: { icon: "calendar", tone: "warning" },
  checkin: { icon: "qr-code", tone: "success" },
  checkout: { icon: "exit-outline", tone: "info" },
  fee: { icon: "card", tone: "warning" },
  payment: { icon: "receipt", tone: "success" },
  payment_check: { icon: "phone-portrait-outline", tone: "info" },
  notice: { icon: "megaphone", tone: "accent" },
  note: { icon: "chatbox-ellipses", tone: "accent" },
  lead: { icon: "sparkles", tone: "accent" },
  practice: { icon: "musical-notes", tone: "accent" },
};

function istDate(iso: string) {
  return new Date(new Date(iso).getTime() + 330 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

export default function Notifications() {
  const { session } = useAuth();
  const { refreshUnread } = useUnread();
  const c = useColors();
  const uid = session!.user.id;

  const { data, loading, error, reload } = useLoad(async () => {
    const list = must(
      await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100)
        .returns<AppNotification[]>(),
    );
    // Opening the inbox marks everything as read
    if (list.some((n) => !n.read_at)) {
      await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", uid)
        .is("read_at", null);
      refreshUnread();
    }
    return list;
  });

  useEffect(() => {
    const channel = supabase
      .channel(`inbox-${uid}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${uid}`,
        },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [uid, reload]);

  if (loading) return <Loading />;

  const today = istNow().date;
  const groups = [
    {
      title: "Today",
      items: data?.filter((n) => istDate(n.created_at) === today) ?? [],
    },
    {
      title: "Earlier",
      items: data?.filter((n) => istDate(n.created_at) !== today) ?? [],
    },
  ].filter((g) => g.items.length);

  return (
    <Screen>
      <ErrorBox message={error} />
      {data?.length === 0 ? (
        <EmptyState
          icon="notifications-outline"
          title="You’re all caught up"
          text="Fee reminders, payments, check-ins, missed classes and notices from your academy show up here."
        />
      ) : (
        groups.map((g) => (
          <Section key={g.title} title={g.title}>
            <List>
              {g.items.map((n) => {
                const kind = KIND[n.data?.type ?? ""] ?? {
                  icon: "notifications" as IconName,
                  tone: "accent" as const,
                };
                return (
                  <ListItem
                    key={n.id}
                    left={<IconTile name={kind.icon} tone={kind.tone} />}
                    title={n.title}
                    subtitle={
                      <View style={{ gap: 2 }}>
                        <Text variant="small" muted>
                          {n.body}
                        </Text>
                        <Text variant="small" color={c.textFaint}>
                          {g.title === "Today"
                            ? formatClock(n.created_at)
                            : `${formatDate(istDate(n.created_at))}, ${formatClock(n.created_at)}`}
                        </Text>
                      </View>
                    }
                    right={
                      !n.read_at ? (
                        <View
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: 5,
                            backgroundColor: c.accent,
                          }}
                        />
                      ) : undefined
                    }
                    onPress={() => openNotification(n.data)}
                  />
                );
              })}
            </List>
          </Section>
        ))
      )}
      {!pushSupported && (
        <Notice icon="phone-portrait-outline">
          <Text variant="small">
            Phone alerts (push) arrive once StudioPass is installed as an app.
            Until then, alerts show here.
          </Text>
        </Notice>
      )}
    </Screen>
  );
}
