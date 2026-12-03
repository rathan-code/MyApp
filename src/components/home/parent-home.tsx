import { router, Tabs } from "expo-router";
import { useEffect } from "react";

import {
  FeeDueCard,
  MemberSwitcher,
  MembershipStatus,
} from "@/components/member-bits";
import {
  AcademyLogo,
  Button,
  Card,
  CardList,
  EmptyState,
  ErrorBox,
  ListItem,
  Loading,
  Notice,
  Screen,
  Section,
  Text,
  TimeRow,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import {
  addDays,
  checkinWindow,
  formatClock,
  formatDate,
  istNow,
  upcomingClassDates,
} from "@/lib/attendance";
import { logoUrl } from "@/lib/brand";
import { useAuth } from "@/lib/auth";
import { shortDate } from "@/lib/fees";
import { formatRupees, formatTime } from "@/lib/format";
import { loadStudentData, openDues } from "@/lib/student-data";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

/** Parent home: every child in one place — today's check-in, total due, what's coming up */
export function ParentHome() {
  const { profile } = useAuth();
  const {
    children,
    invites,
    activeStudent: kid,
    setActiveStudentId,
  } = useApp();
  const first = profile?.full_name.split(" ")[0] ?? "";

  const { data, loading, error, reload } = useLoad(() =>
    loadStudentData(children),
  );

  useEffect(() => {
    if (!children.length) return;
    const channel = supabase.channel(
      `parent-home-${children
        .map((c) => c.id)
        .join("-")
        .slice(0, 60)}`,
    );
    children.forEach((c) => {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance",
          filter: `student_id=eq.${c.id}`,
        },
        () => reload(),
      );
    });
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [children, reload]);

  const header = (
    <Tabs.Screen options={{ headerTitle: first ? `Hi, ${first}` : "Home" }} />
  );

  const inviteCards = invites.map((i) => (
    <Card
      key={i.guardianId}
      tone="accent"
      onPress={() => router.push(`/invite/${i.guardianId}`)}
    >
      <ListItem
        left={
          <AcademyLogo
            url={logoUrl(i.student.academy?.logo_path)}
            name={i.student.academy?.name ?? "Academy"}
            size={36}
          />
        }
        title={i.student.academy?.name ?? "An academy"}
        subtitle={`added you as ${i.student.full_name}'s parent`}
        right={
          <Button
            small
            title="View"
            onPress={() => router.push(`/invite/${i.guardianId}`)}
          />
        }
      />
    </Card>
  ));

  if (!children.length) {
    return (
      <Screen>
        {header}
        {inviteCards}
        <EmptyState
          icon="people-outline"
          title="Add your child"
          text="If the academy added your number, their invite shows up here. Or enter the academy's code to add your child."
          action={
            <Button
              title="Add my child"
              icon="person-add"
              onPress={() =>
                router.push({ pathname: "/join", params: { mode: "child" } })
              }
            />
          }
        />
      </Screen>
    );
  }
  if (loading) return <Loading />;

  const now = istNow();
  const allDues = openDues(data);
  const kidName = kid?.full_name.split(" ")[0] ?? "";
  const today = data?.attendance.find(
    (a) => a.student_id === kid?.id && a.class_date === now.date,
  );

  // Classes in the next few days for every child, plus notices
  const coming = children
    .flatMap((c) => {
      if (!c.batch || c.status !== "approved") return [];
      const w = c.academy ? checkinWindow(c.batch, c.academy) : null;
      const from =
        c.batch.days.includes(now.dow) && w && now.minutes > w.closes
          ? addDays(now.date, 1)
          : now.date;
      return upcomingClassDates(c.batch.days, from, 2).map((d) => ({
        date: d,
        child: c,
      }));
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.child.batch!.start_time.localeCompare(b.child.batch!.start_time),
    )
    .slice(0, 4);
  const dayLabel = (d: string) =>
    d === now.date
      ? "Today"
      : d === addDays(now.date, 1)
        ? "Tomorrow"
        : formatDate(d).slice(4);

  const byChild = children
    .map((c) => ({
      c,
      total: allDues
        .filter((d) => d.due.student_id === c.id)
        .reduce((n, d) => n + d.balance, 0),
    }))
    .filter((x) => x.total > 0);

  return (
    <Screen>
      {header}
      <ErrorBox message={error} />
      {inviteCards}
      <MemberSwitcher
        members={children}
        value={kid?.id ?? null}
        onChange={setActiveStudentId}
        kind="child"
      />
      {kid && <MembershipStatus m={kid} />}

      {kid &&
        kid.status === "approved" &&
        kid.batch &&
        kid.batch.days.includes(now.dow) &&
        (today && (today.status === "present" || today.status === "late") ? (
          <Notice tone="success" icon="checkmark-circle">
            <Text variant="label">{`${kidName} checked in${today.checked_in_at ? ` · ${formatClock(today.checked_in_at)}` : ""}`}</Text>
            <Text
              variant="small"
              muted
            >{`${kid.batch.name} at ${kid.academy?.name ?? ""}${today.checked_out_at ? ` · left ${formatClock(today.checked_out_at)}` : ""}`}</Text>
          </Notice>
        ) : today?.status === "absent" ? (
          <Notice tone="danger" icon="close-circle">
            <Text variant="label">{`${kidName} missed today's class`}</Text>
            <Text variant="small" muted>
              {kid.batch.name}
            </Text>
          </Notice>
        ) : (
          <Notice tone="neutral" icon="time-outline">
            <Text variant="label">{`${kidName} has class today at ${formatTime(kid.batch.start_time)}`}</Text>
            <Text variant="small" muted>
              {"You’ll see here when they check in."}
            </Text>
          </Notice>
        ))}

      <FeeDueCard
        dues={allDues}
        title={
          children.length > 1
            ? `Total due for ${children.length} children`
            : undefined
        }
        payLabel={byChild.length > 1 ? "Pay for both" : "Pay now"}
        onPay={() => router.push("/pay")}
      />
      {byChild.length > 1 && (
        <Text variant="small" muted style={{ marginTop: -6 }}>
          {byChild
            .map(
              (x) => `${x.c.full_name.split(" ")[0]} ${formatRupees(x.total)}`,
            )
            .join(" · ")}
        </Text>
      )}

      {coming.length > 0 && (
        <Section title="Coming up">
          <CardList>
            {coming.map((x) => (
              <TimeRow
                key={x.child.id + x.date}
                time={dayLabel(x.date)}
                title={`${x.child.full_name.split(" ")[0]} · ${x.child.batch!.name}`}
                subtitle={`${x.child.academy?.name ?? ""} · ${formatTime(x.child.batch!.start_time)}–${formatTime(x.child.batch!.end_time)}`}
              />
            ))}
            {(data?.notices ?? []).slice(0, 2).map((n) => (
              <TimeRow
                key={n.id}
                time={shortDate(n.created_at.slice(0, 10))}
                title={n.title}
                subtitle={n.body || undefined}
                onPress={() => router.push("/messages")}
              />
            ))}
          </CardList>
        </Section>
      )}
    </Screen>
  );
}
