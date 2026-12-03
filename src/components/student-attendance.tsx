import { useEffect, useState } from "react";
import { View } from "react-native";

import type { CalendarData } from "@/components/attendance-calendar";
import {
  Badge,
  Button,
  ErrorBox,
  Field,
  Icon,
  List,
  ListItem,
  Text,
  useColors,
} from "@/components/ui";
import { Colors } from "@/constants/theme";
import {
  addDays,
  checkinWindow,
  formatDate,
  istNow,
  upcomingClassDates,
} from "@/lib/attendance";
import { formatTime } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";
import type {
  Academy,
  Attendance,
  Batch,
  ClassSession,
  Leave,
} from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

export type CheckinAcademy = Pick<
  Academy,
  "checkin_open_before_min" | "late_after_min" | "checkin_close_after_min"
>;

/** Attendance, leave and cancelled classes for one student (live) */
export function useStudentAttendance(
  studentId: string,
  batchId: string | null | undefined,
) {
  const result = useLoad(async () => {
    if (!batchId)
      return {
        attendance: [] as Attendance[],
        leaves: [] as Leave[],
        sessions: [] as ClassSession[],
      };
    const since = addDays(istNow().date, -400);
    const [attendance, leaves, sessions] = await Promise.all([
      supabase
        .from("attendance")
        .select("*")
        .eq("student_id", studentId)
        .gte("class_date", since)
        .order("class_date", { ascending: false })
        .returns<Attendance[]>(),
      supabase
        .from("leaves")
        .select("*")
        .eq("student_id", studentId)
        .gte("leave_date", since)
        .order("leave_date")
        .returns<Leave[]>(),
      supabase
        .from("class_sessions")
        .select("*")
        .eq("batch_id", batchId)
        .gte("class_date", since)
        .returns<ClassSession[]>(),
    ]);
    return {
      attendance: must(attendance),
      leaves: must(leaves),
      sessions: must(sessions),
    };
  });
  const { reload } = result;

  // The student's batch is known only after their details load
  useEffect(() => {
    if (batchId) reload();
  }, [batchId, reload]);

  // Owner corrections and the absent job show up straight away
  useEffect(() => {
    const channel = supabase
      .channel(`student-attendance-${studentId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance",
          filter: `student_id=eq.${studentId}`,
        },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [studentId, reload]);

  return result;
}

export type StudentAttendanceData = NonNullable<
  ReturnType<typeof useStudentAttendance>["data"]
>;

export function toCalendar(
  batch: Batch,
  d: StudentAttendanceData | null,
  since?: string | null,
): CalendarData {
  return {
    classDays: batch.days,
    records: d?.attendance ?? [],
    cancelledDates: (d?.sessions ?? [])
      .filter((s) => s.cancelled)
      .map((s) => s.class_date),
    leaveDates: (d?.leaves ?? []).map((l) => l.leave_date),
    since,
  };
}

export function LeavePanel({
  studentId,
  batch,
  academy,
  data,
  canRequestLeave,
  onChange,
}: {
  studentId: string;
  batch: Batch;
  academy: CheckinAcademy;
  data: StudentAttendanceData | null;
  canRequestLeave: boolean;
  onChange: () => void;
}) {
  const [reason, setReason] = useState("");
  const c = useColors();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = istNow();
  const w = checkinWindow(batch, academy);
  const todayDone =
    batch.days.includes(now.dow) &&
    (now.minutes > w.closes ||
      !!data?.attendance.some((a) => a.class_date === now.date));
  const upcoming = upcomingClassDates(
    batch.days,
    todayDone ? addDays(now.date, 1) : now.date,
    8,
  );

  async function requestLeave(date: string) {
    setBusy(date);
    setError(null);
    const { error } = await supabase.rpc("request_leave", {
      p_student_id: studentId,
      p_date: date,
      p_reason: reason.trim() || undefined,
    });
    setBusy(null);
    if (error) return setError(errorMessage(error));
    setReason("");
    onChange();
  }

  async function cancelLeave(leave: Leave) {
    setBusy(leave.leave_date);
    setError(null);
    const { error } = await supabase.rpc("cancel_leave", {
      p_leave_id: leave.id,
    });
    setBusy(null);
    if (error) setError(errorMessage(error));
    else onChange();
  }

  return (
    <View style={{ gap: 16 }}>
      {canRequestLeave && (
        <Field
          label="Can’t make it? Add a reason (optional)"
          placeholder="Exam, unwell, travelling..."
          value={reason}
          onChangeText={setReason}
          maxLength={200}
          icon="chatbubble-ellipses-outline"
        />
      )}
      <ErrorBox message={error} />
      <List>
        {upcoming.map((d) => {
          const leave = data?.leaves.find((l) => l.leave_date === d);
          const cancelled = data?.sessions.find(
            (s) => s.class_date === d,
          )?.cancelled;
          return (
            <ListItem
              key={d}
              left={
                <View style={{ width: 44, alignItems: "center" }}>
                  <Text variant="caption" color={c.accent}>
                    {formatDate(d).split(" ")[0]}
                  </Text>
                  <Text variant="heading">{Number(d.slice(8))}</Text>
                </View>
              }
              title={d === now.date ? "Today" : formatDate(d)}
              subtitle={
                leave?.reason
                  ? `Reason: ${leave.reason}`
                  : `${formatTime(batch.start_time)} – ${formatTime(batch.end_time)}`
              }
              right={
                cancelled ? (
                  <Badge tone="danger" label="Cancelled" icon="ban" />
                ) : leave ? (
                  canRequestLeave ? (
                    <Button
                      title="On leave · Undo"
                      small
                      kind="secondary"
                      icon="arrow-undo"
                      loading={busy === d}
                      onPress={() => cancelLeave(leave)}
                    />
                  ) : (
                    <Badge tone="info" label="On leave" />
                  )
                ) : canRequestLeave ? (
                  <Button
                    title="Not coming"
                    small
                    kind="outline"
                    loading={busy === d}
                    onPress={() => requestLeave(d)}
                  />
                ) : (
                  <Icon
                    name="checkmark-circle-outline"
                    color={Colors.textFaint}
                  />
                )
              }
            />
          );
        })}
      </List>
    </View>
  );
}
