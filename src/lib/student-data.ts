import { addDays, istNow } from "./attendance";
import type { Membership } from "./app-state";
import { dueInfo, type DueInfo } from "./fees";
import { supabase } from "./supabase";
import type {
  Announcement,
  Attendance,
  ClassSession,
  Due,
  Leave,
  Payment,
  StudentNote,
} from "./types";
import { must } from "./use-load";

/** Fees, attendance, leave, notices and notes for some students (me, or my children) */
export async function loadStudentData(members: Membership[]) {
  const ids = members.map((m) => m.id);
  const batchIds = [
    ...new Set(members.map((m) => m.batch_id).filter((b): b is string => !!b)),
  ];
  const academyIds = [
    ...new Set(
      members.map((m) => m.academy?.id).filter((a): a is string => !!a),
    ),
  ];
  if (!ids.length) {
    return {
      dues: [] as Due[],
      payments: [] as Payment[],
      attendance: [] as Attendance[],
      leaves: [] as Leave[],
      sessions: [] as ClassSession[],
      notices: [] as Announcement[],
      notes: [] as StudentNote[],
    };
  }
  const since = addDays(istNow().date, -400);
  const [dues, payments, attendance, leaves, sessions, notices, notes] =
    await Promise.all([
      supabase
        .from("dues")
        .select("*")
        .in("student_id", ids)
        .order("due_date")
        .returns<Due[]>(),
      supabase
        .from("payments")
        .select("*")
        .in("student_id", ids)
        .order("created_at", { ascending: false })
        .returns<Payment[]>(),
      supabase
        .from("attendance")
        .select("*")
        .in("student_id", ids)
        .gte("class_date", since)
        .order("class_date", { ascending: false })
        .returns<Attendance[]>(),
      supabase
        .from("leaves")
        .select("*")
        .in("student_id", ids)
        .gte("leave_date", since)
        .order("leave_date")
        .returns<Leave[]>(),
      batchIds.length
        ? supabase
            .from("class_sessions")
            .select("*")
            .in("batch_id", batchIds)
            .gte("class_date", since)
            .returns<ClassSession[]>()
        : Promise.resolve({ data: [] as ClassSession[], error: null }),
      academyIds.length
        ? supabase
            .from("announcements")
            .select("*")
            .in("academy_id", academyIds)
            .order("created_at", { ascending: false })
            .limit(50)
            .returns<Announcement[]>()
        : Promise.resolve({ data: [] as Announcement[], error: null }),
      supabase
        .from("student_notes")
        .select("*")
        .in("student_id", ids)
        .order("created_at", { ascending: false })
        .limit(50)
        .returns<StudentNote[]>(),
    ]);
  return {
    dues: must(dues),
    payments: must(payments),
    attendance: must(attendance),
    leaves: must(leaves),
    sessions: must(sessions),
    notices: must(notices),
    notes: must(notes),
  };
}

export type StudentData = Awaited<ReturnType<typeof loadStudentData>>;

/** Unpaid fees (oldest first) */
export function openDues(d: StudentData | null, studentId?: string): DueInfo[] {
  if (!d) return [];
  const today = istNow().date;
  return d.dues
    .filter((x) => !studentId || x.student_id === studentId)
    .map((x) => dueInfo(x, d.payments, today))
    .filter((x) => x.balance > 0)
    .sort((a, b) => a.due.due_date.localeCompare(b.due.due_date));
}

/** Notices for a student: their academy, and their batch or everyone */
export function noticesFor(
  d: StudentData | null,
  m: Membership,
): Announcement[] {
  return (d?.notices ?? []).filter(
    (n) =>
      n.academy_id === m.academy?.id &&
      (!n.batch_id || n.batch_id === m.batch_id),
  );
}

/** Present-or-late classes in a row, newest first (leave doesn't break a streak) */
export function streak(records: Attendance[]): number {
  let n = 0;
  for (const r of [...records].sort((a, b) =>
    b.class_date.localeCompare(a.class_date),
  )) {
    if (r.status === "leave") continue;
    if (r.status === "absent") break;
    n++;
  }
  return n;
}
