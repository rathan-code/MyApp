import { router, Tabs } from "expo-router";
import { useEffect } from "react";

import {
  FeeDueCard,
  MemberSwitcher,
  MembershipStatus,
  NextClassCard,
} from "@/components/member-bits";
import {
  Button,
  CardList,
  EmptyState,
  ErrorBox,
  Loading,
  Screen,
  Section,
  Stat,
  StatGrid,
  TimeRow,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { attendancePercent, istNow } from "@/lib/attendance";
import { shortDate } from "@/lib/fees";
import { useAuth } from "@/lib/auth";
import {
  loadStudentData,
  noticesFor,
  openDues,
  streak,
} from "@/lib/student-data";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

/** Student home: fee due, next class with check-in, and news from the academy */
export function StudentHome() {
  const { profile } = useAuth();
  const { memberships, activeStudent: m, setActiveStudentId } = useApp();
  const first = profile?.full_name.split(" ")[0] ?? "";

  const { data, loading, error, reload } = useLoad(() =>
    loadStudentData(memberships),
  );

  useEffect(() => {
    if (!m) return;
    const channel = supabase
      .channel(`student-home-${m.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance",
          filter: `student_id=eq.${m.id}`,
        },
        () => reload(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payments",
          filter: `student_id=eq.${m.id}`,
        },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [m, reload]);

  const header = (
    <Tabs.Screen
      options={{ headerTitle: first ? `Hi, ${first} 👋` : "Home" }}
    />
  );

  if (!m) {
    return (
      <Screen>
        {header}
        <EmptyState
          icon="sparkles-outline"
          title="Join your academy"
          text="Ask your academy for its code, or scan the QR at the door. The owner approves, then you're in."
          action={
            <Button
              title="Join an academy"
              icon="enter-outline"
              onPress={() => router.push("/join")}
            />
          }
        />
      </Screen>
    );
  }
  if (loading) return <Loading />;

  const now = istNow();
  const month = now.date.slice(0, 7);
  const mine = (data?.attendance ?? []).filter((a) => a.student_id === m.id);
  const thisMonth = mine.filter((a) => a.class_date.startsWith(month));
  const attended = thisMonth.filter(
    (a) => a.status === "present" || a.status === "late",
  ).length;
  const counted = thisMonth.filter((a) => a.status !== "leave").length;
  const pct = attendancePercent(mine.map((a) => a.status));
  const notices = noticesFor(data, m).slice(0, 3);

  return (
    <Screen>
      {header}
      <ErrorBox message={error} />
      <MemberSwitcher
        members={memberships}
        value={m.id}
        onChange={setActiveStudentId}
        kind="academy"
      />
      <MembershipStatus m={m} />

      {m.status === "approved" && (
        <>
          <FeeDueCard
            dues={openDues(data, m.id)}
            onPay={() => router.push("/pay")}
          />
          <NextClassCard m={m} data={data} canCheckIn />
          <StatGrid>
            <Stat
              label="This month"
              value={counted ? `${attended} / ${counted}` : "–"}
              sub="classes attended"
              onPress={() => router.push("/attendance")}
            />
            <Stat
              label="Streak"
              value={streak(mine)}
              sub={`classes in a row${pct != null ? ` · ${pct}% overall` : ""}`}
            />
          </StatGrid>
        </>
      )}

      {notices.length > 0 && (
        <Section title="From your academy">
          <CardList>
            {notices.map((n) => (
              <TimeRow
                key={n.id}
                time={shortDate(n.created_at.slice(0, 10))}
                title={n.title}
                subtitle={n.body || undefined}
              />
            ))}
          </CardList>
        </Section>
      )}
    </Screen>
  );
}
