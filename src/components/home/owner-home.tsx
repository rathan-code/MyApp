import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import {
  Badge,
  Button,
  Card,
  CardList,
  EmptyState,
  ErrorBox,
  ListItem,
  Loading,
  MoneyHero,
  Notice,
  ProgressBar,
  Screen,
  Section,
  Stat,
  StatGrid,
  Text,
  TimeRow,
  Avatar,
  LinkButton,
} from "@/components/ui";
import {
  feeRows,
  loadAcademyCore,
  loadAcademyFees,
  loadDay,
  monthTotals,
} from "@/lib/academy-data";
import { useApp } from "@/lib/app-state";
import { checkinWindow, istNow, minutesToLabel } from "@/lib/attendance";
import { monthLabel } from "@/lib/fees";
import { formatRupees, formatTime } from "@/lib/format";
import { qrPrinted, setupSteps } from "@/lib/setup";
import { errorMessage, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

/** Owner and staff home: money first, then who needs a nudge, then today's classes */
export function OwnerHome() {
  const { academy: current } = useApp();
  if (!current) return <NoAcademy />;
  return <Dashboard academyId={current.id} key={current.id} />;
}

function Dashboard({ academyId }: { academyId: string }) {
  const [reminded, setReminded] = useState<Record<string, "busy" | "done">>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const now = istNow();
    const core = await loadAcademyCore(academyId);
    const [fees, day, leads, printed] = await Promise.all([
      loadAcademyFees(academyId),
      loadDay(
        academyId,
        now.date,
        core.batches.map((b) => b.id),
      ),
      supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("academy_id", academyId)
        .eq("status", "new"),
      qrPrinted(academyId),
    ]);
    return { ...core, fees, day, newLeads: leads.count ?? 0, printed };
  });

  // Check-ins, join requests and payments appear as they happen
  useEffect(() => {
    const channel = supabase
      .channel(`owner-home-${academyId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance",
          filter: `academy_id=eq.${academyId}`,
        },
        () => reload(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "students",
          filter: `academy_id=eq.${academyId}`,
        },
        () => reload(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payments",
          filter: `academy_id=eq.${academyId}`,
        },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [academyId, reload]);

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );

  const { academy, batches, students, plans, fees, day } = data;
  const now = istNow();
  const month = now.date.slice(0, 7);
  const active = students.filter((s) => s.status === "approved");
  const pending = students.filter((s) => s.status === "pending");
  const rows = feeRows(fees, students);
  const totals = monthTotals(rows, month);
  const overdue = rows
    .filter((r) => r.state === "overdue" && r.student?.status === "approved")
    .sort((a, b) => b.daysLate - a.daysLate);
  const overdueAmount = overdue.reduce((n, r) => n + r.balance, 0);
  const upiChecks = fees.payments.filter((p) => p.status === "pending");
  const todays = batches.filter((b) => b.days.includes(now.dow));
  const expected = active.filter(
    (s) => s.batch_id && todays.some((b) => b.id === s.batch_id),
  ).length;
  const here = day.attendance.filter(
    (a) => a.status === "present" || a.status === "late",
  ).length;
  const steps = setupSteps(
    academy,
    batches,
    plans,
    active.length,
    data.printed,
  );
  const done = steps.filter((s) => s.state === "done").length;
  const needsSetup = steps.slice(0, 5).some((s) => s.state !== "done");

  async function remind(dueId: string) {
    setReminded((r) => ({ ...r, [dueId]: "busy" }));
    setActionError(null);
    const { error } = await supabase.rpc("remind_dues", {
      p_due_ids: [dueId],
      p_channel: "app",
    });
    if (error) {
      setActionError(errorMessage(error));
      setReminded((r) => ({ ...r, [dueId]: undefined as never }));
    } else setReminded((r) => ({ ...r, [dueId]: "done" }));
  }

  return (
    <Screen>
      <ErrorBox message={error ?? actionError} />

      {needsSetup && (
        <Card soft onPress={() => router.push(`/academy/${academy.id}/setup`)}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text variant="label">{`You're ${done} of ${steps.length} steps done`}</Text>
            <LinkButton
              title="Continue"
              onPress={() => router.push(`/academy/${academy.id}/setup`)}
            />
          </View>
          <View style={{ marginTop: 8 }}>
            <ProgressBar value={done / steps.length} />
          </View>
        </Card>
      )}

      {pending.length > 0 && (
        <Notice
          tone="warning"
          icon="person-add-outline"
          right={
            <Button
              small
              title="Review"
              onPress={() => router.push(`/academy/${academy.id}/invite`)}
            />
          }
        >
          <Text variant="label">{`${pending.length} waiting to join`}</Text>
          <Text variant="small" muted numberOfLines={1}>
            {pending.map((s) => s.full_name).join(", ")}
          </Text>
        </Notice>
      )}

      {upiChecks.length > 0 && (
        <Notice
          tone="info"
          icon="phone-portrait-outline"
          right={
            <Button small title="Check" onPress={() => router.push("/fees")} />
          }
        >
          <Text variant="label">{`${upiChecks.length} UPI ${upiChecks.length === 1 ? "payment" : "payments"} to confirm`}</Text>
          <Text variant="small" muted>
            Students say they paid you. Confirm once you see it in your bank.
          </Text>
        </Notice>
      )}

      <MoneyHero
        label={`Collected in ${monthLabel(month, true)}`}
        value={formatRupees(totals.collected)}
        of={totals.total ? `of ${formatRupees(totals.total)}` : undefined}
        progress={totals.total ? totals.collected / totals.total : 0}
        left={`${totals.paidCount} paid`}
        right={`${totals.pendingCount} pending`}
      />

      <StatGrid>
        <Stat
          label="Check-ins today"
          value={expected ? `${here} / ${expected}` : "–"}
          sub={
            todays.length
              ? `${todays.length} ${todays.length === 1 ? "class" : "classes"}`
              : "No class today"
          }
          onPress={() => router.push("/attendance")}
        />
        <Stat
          label="Overdue"
          value={overdue.length}
          sub={overdue.length ? formatRupees(overdueAmount) : "Nobody late"}
          tone={overdue.length ? "danger" : undefined}
          onPress={() => router.push("/fees")}
        />
        <Stat
          label="New trial leads"
          value={data.newLeads}
          sub="from your booking link"
          onPress={() => router.push(`/academy/${academy.id}/leads`)}
        />
        <Stat
          label="Students"
          value={active.length}
          sub={`${batches.length} ${batches.length === 1 ? "batch" : "batches"}`}
          onPress={() => router.push("/members")}
        />
      </StatGrid>

      {overdue.length > 0 && (
        <Section
          title="Overdue, needs a nudge"
          action={
            overdue.length > 4 ? (
              <LinkButton
                title="See all"
                onPress={() => router.push("/fees")}
              />
            ) : undefined
          }
        >
          <CardList>
            {overdue.slice(0, 4).map((r) => (
              <ListItem
                key={r.due.id}
                left={<Avatar name={r.student?.full_name ?? "?"} />}
                title={r.student?.full_name ?? "Student"}
                subtitle={`${r.student?.batch?.name ?? r.due.title} · ${r.daysLate} ${r.daysLate === 1 ? "day" : "days"} late`}
                onPress={() => router.push(`/student/${r.due.student_id}`)}
                right={
                  reminded[r.due.id] === "done" ? (
                    <Badge tone="success" label="Reminded" icon="checkmark" />
                  ) : (
                    <Button
                      small
                      title="Remind"
                      loading={reminded[r.due.id] === "busy"}
                      onPress={() => remind(r.due.id)}
                    />
                  )
                }
              />
            ))}
          </CardList>
        </Section>
      )}

      <Section
        title="Today's batches"
        action={
          <LinkButton
            title="Attendance"
            onPress={() => router.push("/attendance")}
          />
        }
      >
        {todays.length === 0 ? (
          <Card soft>
            <Text variant="small" muted>
              {batches.length
                ? "No classes today."
                : "Add your first batch to start taking attendance."}
            </Text>
            {!batches.length && (
              <Button
                small
                title="Add batch"
                style={{ marginTop: 8, alignSelf: "flex-start" }}
                onPress={() => router.push(`/academy/${academy.id}/batch-new`)}
              />
            )}
          </Card>
        ) : (
          <CardList>
            {todays.map((b) => {
              const w = checkinWindow(b, academy);
              const total = active.filter((s) => s.batch_id === b.id).length;
              const inCount = day.attendance.filter(
                (a) =>
                  a.batch_id === b.id &&
                  (a.status === "present" || a.status === "late"),
              ).length;
              const cancelled = day.sessions.some(
                (x) => x.batch_id === b.id && x.cancelled,
              );
              const pill = cancelled ? (
                <Badge tone="danger" label="Cancelled" />
              ) : now.minutes < w.opens ? (
                <Badge
                  label={
                    now.minutes >= w.opens - 60
                      ? "Starts soon"
                      : `Opens ${minutesToLabel(w.opens)}`
                  }
                />
              ) : (
                <Badge tone="accent" label={`${inCount}/${total} in`} />
              );
              return (
                <TimeRow
                  key={b.id}
                  time={formatTime(b.start_time).toUpperCase()}
                  title={b.name}
                  subtitle={
                    b.trainer_name
                      ? `Trainer: ${b.trainer_name}`
                      : `${total} ${total === 1 ? "student" : "students"}`
                  }
                  right={pill}
                  onPress={() =>
                    router.push({
                      pathname: "/attendance",
                      params: { batch: b.id },
                    })
                  }
                />
              );
            })}
          </CardList>
        )}
      </Section>
    </Screen>
  );
}

/** Owner without an academy yet */
function NoAcademy() {
  return (
    <Screen>
      <EmptyState
        icon="business-outline"
        title="Set up your academy"
        text="Create your academy to get a join code for students and parents, then add batches and fees."
        action={
          <Button
            title="Create academy"
            icon="add"
            onPress={() => router.push("/academy/new")}
          />
        }
      />
    </Screen>
  );
}
