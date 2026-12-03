import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { AttendanceCalendar } from "@/components/attendance-calendar";
import { MemberSwitcher, MembershipStatus } from "@/components/member-bits";
import { NeedAcademy } from "@/components/owner/need-academy";
import { LeavePanel } from "@/components/student-attendance";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardList,
  Chip,
  EmptyState,
  ErrorBox,
  IconButton,
  LinkButton,
  ListItem,
  Loading,
  Notice,
  Row,
  Screen,
  Section,
  Segmented,
  Text,
  useColors,
} from "@/components/ui";
import { loadAcademyCore, loadDay } from "@/lib/academy-data";
import { useApp } from "@/lib/app-state";
import {
  STATUS_LABEL,
  STATUS_TONE,
  addDays,
  checkinWindow,
  formatClock,
  formatDate,
  istNow,
} from "@/lib/attendance";
import { formatTime } from "@/lib/format";
import { loadStudentData } from "@/lib/student-data";
import { errorMessage, supabase } from "@/lib/supabase";
import type { AttendanceStatus } from "@/lib/types";
import { useLoad } from "@/lib/use-load";

export default function AttendanceTab() {
  const { mode, academy } = useApp();
  if (mode === "owner")
    return academy ? (
      <OwnerAttendance academyId={academy.id} key={academy.id} />
    ) : (
      <NeedAcademy />
    );
  return <MyAttendance />;
}

/* ---------- Owner and staff: mark today's classes ---------- */

function OwnerAttendance({ academyId }: { academyId: string }) {
  const params = useLocalSearchParams<{ batch?: string }>();
  const [date, setDate] = useState(istNow().date);
  // A batch picked here wins until the screen is opened for another batch
  const [picked, setPicked] = useState<{ from?: string; id: string } | null>(
    null,
  );
  const batchId =
    picked && picked.from === params.batch ? picked.id : (params.batch ?? null);
  const setBatchId = (id: string) => setPicked({ from: params.batch, id });
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const c = useColors();

  const { data, loading, error, reload } = useLoad(async () => {
    const core = await loadAcademyCore(academyId);
    const day = await loadDay(
      academyId,
      date,
      core.batches.map((b) => b.id),
    );
    return { ...core, day, date };
  });

  useEffect(() => {
    if (data && data.date !== date) reload();
  }, [date, data, reload]);

  useEffect(() => {
    const channel = supabase
      .channel(`attendance-${academyId}`)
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

  const now = istNow();
  const dow = new Date(date + "T00:00:00Z").getUTCDay();
  const todays = data.batches.filter((b) => b.days.includes(dow));
  const batch = todays.find((b) => b.id === batchId) ?? todays[0] ?? null;
  const students = batch
    ? data.students.filter(
        (s) => s.status === "approved" && s.batch_id === batch.id,
      )
    : [];
  const att = data.day.attendance;
  const qrCount = att.filter((a) => a.source === "qr").length;
  const cancelled = batch
    ? data.day.sessions.some((s) => s.batch_id === batch.id && s.cancelled)
    : false;
  const isFuture = date > now.date;
  const w = batch ? checkinWindow(batch, data.academy) : null;

  async function mark(studentId: string, status: AttendanceStatus) {
    setBusy(studentId + status);
    setActionError(null);
    const { error } = await supabase.rpc("mark_attendance", {
      p_student_id: studentId,
      p_date: date,
      p_status: status,
    });
    setBusy(null);
    if (error) setActionError(errorMessage(error));
    else reload();
  }

  async function toggleCancel() {
    if (!batch) return;
    setBusy("cancel");
    setActionError(null);
    const { error } = await supabase.rpc("set_class_cancelled", {
      p_batch_id: batch.id,
      p_date: date,
      p_cancelled: !cancelled,
    });
    setBusy(null);
    if (error) setActionError(errorMessage(error));
    else reload();
  }

  const here = students.filter((s) =>
    att.some(
      (a) =>
        a.student_id === s.id &&
        (a.status === "present" || a.status === "late"),
    ),
  ).length;

  return (
    <Screen>
      <ErrorBox message={error ?? actionError} />
      <Row style={{ alignItems: "center" }}>
        <IconButton
          icon="chevron-back"
          label="Previous day"
          onPress={() => setDate(addDays(date, -1))}
        />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text variant="heading">
            {date === now.date ? "Today" : formatDate(date)}
          </Text>
          {date !== now.date && (
            <LinkButton
              title="Back to today"
              onPress={() => setDate(now.date)}
            />
          )}
        </View>
        <IconButton
          icon="chevron-forward"
          label="Next day"
          onPress={() => setDate(addDays(date, 1))}
        />
      </Row>

      {date === now.date && (
        <Notice
          tone="accent"
          icon="qr-code-outline"
          right={
            <LinkButton
              title="QR poster"
              onPress={() => router.push(`/academy/${academyId}/qr`)}
            />
          }
        >
          <Text variant="label">
            {qrCount
              ? `${qrCount} checked in by QR today`
              : "Students scan the QR at the door"}
          </Text>
          <Text variant="small" muted>
            You can still mark anyone by hand below.
          </Text>
        </Notice>
      )}

      {todays.length === 0 ? (
        <EmptyState
          icon="cafe-outline"
          title="No classes on this day"
          text={
            data.batches.length
              ? "Pick another day."
              : "Add a batch to start taking attendance."
          }
        />
      ) : (
        <>
          <Row style={{ flexWrap: "wrap", gap: 6 }}>
            {todays.map((b) => (
              <Chip
                key={b.id}
                label={`${formatTime(b.start_time)} · ${b.name}`}
                selected={b.id === batch?.id}
                onPress={() => setBatchId(b.id)}
              />
            ))}
          </Row>

          {batch && (
            <Section
              title={
                cancelled
                  ? "Class cancelled"
                  : `${here} of ${students.length} here${w && date === now.date && now.minutes < w.opens ? " · check-in not open yet" : ""}`
              }
              action={
                isFuture || date === now.date ? (
                  <LinkButton
                    title={cancelled ? "Restore class" : "Cancel class"}
                    color={cancelled ? c.accent : c.danger}
                    onPress={toggleCancel}
                  />
                ) : undefined
              }
            >
              {cancelled ? (
                <Card soft>
                  <Text variant="small" muted>
                    Students and parents were told. Restore it if the class is
                    on after all.
                  </Text>
                </Card>
              ) : students.length === 0 ? (
                <Card soft>
                  <Text variant="small" muted>
                    No students in this batch yet.
                  </Text>
                </Card>
              ) : (
                <CardList>
                  {students.map((s) => {
                    const a = att.find((x) => x.student_id === s.id);
                    const onLeave = data.day.leaves.some(
                      (l) => l.student_id === s.id,
                    );
                    const status: AttendanceStatus | null =
                      a?.status ?? (onLeave ? "leave" : null);
                    const sub = a?.checked_in_at
                      ? `${a.source === "qr" ? "Scanned" : "Marked"} ${formatClock(a.checked_in_at)}${a.checked_out_at ? ` · left ${formatClock(a.checked_out_at)}` : ""}`
                      : status
                        ? STATUS_LABEL[status]
                        : "Not marked";
                    return (
                      <ListItem
                        key={s.id}
                        left={<Avatar name={s.full_name} />}
                        title={s.full_name}
                        subtitle={
                          <Row style={{ gap: 6, alignItems: "center" }}>
                            {status ? (
                              <Badge
                                tone={STATUS_TONE[status]}
                                label={STATUS_LABEL[status]}
                              />
                            ) : null}
                            <Text variant="small" muted>
                              {status && !a?.checked_in_at ? "" : sub}
                            </Text>
                          </Row>
                        }
                        right={
                          isFuture ? undefined : (
                            <Row style={{ gap: 2 }}>
                              <MarkButton
                                icon="checkmark"
                                on={status === "present"}
                                tone="success"
                                label="Present"
                                busy={busy === s.id + "present"}
                                onPress={() => mark(s.id, "present")}
                              />
                              <MarkButton
                                icon="time-outline"
                                on={status === "late"}
                                tone="warning"
                                label="Late"
                                busy={busy === s.id + "late"}
                                onPress={() => mark(s.id, "late")}
                              />
                              <MarkButton
                                icon="close"
                                on={status === "absent"}
                                tone="danger"
                                label="Absent"
                                busy={busy === s.id + "absent"}
                                onPress={() => mark(s.id, "absent")}
                              />
                            </Row>
                          )
                        }
                      />
                    );
                  })}
                </CardList>
              )}
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}

function MarkButton({
  icon,
  on,
  tone,
  label,
  onPress,
  busy,
}: {
  icon: "checkmark" | "time-outline" | "close";
  on: boolean;
  tone: "success" | "warning" | "danger";
  label: string;
  onPress: () => void;
  busy: boolean;
}) {
  const c = useColors();
  const color = { success: c.success, warning: c.warning, danger: c.danger }[
    tone
  ];
  const soft = {
    success: c.successSoft,
    warning: c.warningSoft,
    danger: c.dangerSoft,
  }[tone];
  return (
    <View
      style={{
        borderRadius: 10,
        backgroundColor: on ? soft : "transparent",
        opacity: busy ? 0.4 : 1,
      }}
    >
      <IconButton
        icon={icon}
        label={label}
        color={on ? color : c.textFaint}
        onPress={onPress}
        size={20}
      />
    </View>
  );
}

/* ---------- Student and parent: calendar and leave ---------- */

function MyAttendance() {
  const {
    mode,
    memberships,
    children,
    activeStudent: m,
    setActiveStudentId,
  } = useApp();
  const members = mode === "parent" ? children : memberships;
  const [tab, setTab] = useState<"calendar" | "leave">("calendar");
  const { data, loading, error, reload } = useLoad(() =>
    loadStudentData(members),
  );

  if (!m) {
    return (
      <Screen>
        <EmptyState
          icon="calendar-outline"
          title="No classes yet"
          text={
            mode === "parent"
              ? "Add your child to an academy to see their attendance."
              : "Join an academy to see your attendance."
          }
          action={
            <Button
              title={mode === "parent" ? "Add my child" : "Join an academy"}
              onPress={() =>
                router.push({
                  pathname: "/join",
                  params: mode === "parent" ? { mode: "child" } : {},
                })
              }
            />
          }
        />
      </Screen>
    );
  }
  if (loading) return <Loading />;

  const mine = {
    attendance: (data?.attendance ?? []).filter((a) => a.student_id === m.id),
    leaves: (data?.leaves ?? []).filter((l) => l.student_id === m.id),
    sessions: (data?.sessions ?? []).filter((s) => s.batch_id === m.batch_id),
  };

  return (
    <Screen>
      <ErrorBox message={error} />
      <MemberSwitcher
        members={members}
        value={m.id}
        onChange={setActiveStudentId}
        kind={mode === "parent" ? "child" : "academy"}
      />
      <MembershipStatus m={m} />
      {m.status === "approved" && m.batch && m.academy ? (
        <>
          <Segmented
            options={[
              { value: "calendar", label: "Calendar" },
              { value: "leave", label: "Leave" },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === "calendar" ? (
            <Card>
              <AttendanceCalendar
                data={{
                  classDays: m.batch.days,
                  records: mine.attendance,
                  cancelledDates: mine.sessions
                    .filter((s) => s.cancelled)
                    .map((s) => s.class_date),
                  leaveDates: mine.leaves.map((l) => l.leave_date),
                  since: m.decided_at?.slice(0, 10),
                }}
              />
            </Card>
          ) : (
            <Card>
              <Text variant="small" muted style={{ marginBottom: 10 }}>
                {`Tap “Not coming” for a class ${mode === "parent" ? `${m.full_name.split(" ")[0]} will` : "you’ll"} miss. The academy is told, and it won’t count as absent.`}
              </Text>
              <LeavePanel
                studentId={m.id}
                batch={m.batch}
                academy={m.academy}
                data={mine}
                canRequestLeave
                onChange={reload}
              />
            </Card>
          )}
        </>
      ) : null}
    </Screen>
  );
}
