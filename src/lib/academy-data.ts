import { addDays, istNow } from "./attendance";
import { dueInfo, monthRange, shortDate, type DueInfo } from "./fees";
import { formatRupees } from "./format";
import { supabase } from "./supabase";
import type {
  Academy,
  Attendance,
  Batch,
  ClassSession,
  Due,
  FeePlan,
  Guardian,
  Leave,
  Payment,
  Student,
} from "./types";
import { must } from "./use-load";

export type AcademyStudent = Student & {
  batch: Pick<
    Batch,
    "id" | "name" | "days" | "start_time" | "end_time" | "monthly_fee"
  > | null;
  guardians: Guardian[];
  user: { full_name: string; phone: string | null } | null;
  requester: { full_name: string; phone: string | null } | null;
};

export const STUDENT_FIELDS =
  "*, batch:batches(id, name, days, start_time, end_time, monthly_fee), guardians(id, full_name, phone, user_id, accepted_at), user:profiles!students_user_id_fkey(full_name, phone), requester:profiles!students_requested_by_fkey(full_name, phone)";

/** Academy, batches, students (with parents), fee plans */
export async function loadAcademyCore(id: string) {
  const [academy, batches, students, plans] = await Promise.all([
    supabase.from("academies").select("*").eq("id", id).single<Academy>(),
    supabase
      .from("batches")
      .select("*")
      .eq("academy_id", id)
      .order("start_time")
      .returns<Batch[]>(),
    supabase
      .from("students")
      .select(STUDENT_FIELDS)
      .eq("academy_id", id)
      .neq("status", "rejected")
      .order("full_name")
      .returns<AcademyStudent[]>(),
    supabase
      .from("fee_plans")
      .select("*")
      .eq("academy_id", id)
      .order("created_at")
      .returns<FeePlan[]>(),
  ]);
  return {
    academy: must(academy),
    batches: must(batches),
    students: must(students),
    plans: must(plans),
  };
}

export type FeeRow = DueInfo & {
  student: AcademyStudent | undefined;
  reminders: number;
  lastReminder: string | null;
};

/** All dues of the academy with what's been paid; creates this month's dues first */
export async function loadAcademyFees(id: string) {
  await supabase.rpc("ensure_dues", { p_academy_id: id });
  const since = addDays(istNow().date, -400);
  const [dues, payments, reminders] = await Promise.all([
    supabase
      .from("dues")
      .select("*")
      .eq("academy_id", id)
      .gte("due_date", since)
      .order("due_date")
      .returns<Due[]>(),
    supabase
      .from("payments")
      .select("*")
      .eq("academy_id", id)
      .gte("paid_on", since)
      .order("created_at", { ascending: false })
      .returns<Payment[]>(),
    supabase
      .from("fee_reminders")
      .select("due_id, sent_at")
      .eq("academy_id", id)
      .gte("sent_at", since + "T00:00:00Z"),
  ]);
  return {
    dues: must(dues),
    payments: must(payments),
    reminders: must(reminders) as { due_id: string; sent_at: string }[],
  };
}

export function feeRows(
  fees: Awaited<ReturnType<typeof loadAcademyFees>>,
  students: AcademyStudent[],
): FeeRow[] {
  const today = istNow().date;
  return fees.dues.map((d) => {
    const r = fees.reminders
      .filter((x) => x.due_id === d.id)
      .sort((a, b) => b.sent_at.localeCompare(a.sent_at));
    return {
      ...dueInfo(d, fees.payments, today),
      student: students.find((s) => s.id === d.student_id),
      reminders: r.length,
      lastReminder: r[0]?.sent_at ?? null,
    };
  });
}

/** Collected and pending for dues that fall in a month ("2026-12") */
export function monthTotals(rows: FeeRow[], month: string) {
  const { start, end } = monthRange(month);
  const inMonth = rows.filter(
    (r) =>
      r.due.due_date >= start && r.due.due_date <= end && r.state !== "waived",
  );
  const collected = inMonth.reduce(
    (n, r) => n + Math.min(r.paid, r.due.amount + r.lateFee),
    0,
  );
  const pending = inMonth.reduce((n, r) => n + r.balance, 0);
  const paidStudents = new Set(
    inMonth.filter((r) => r.state === "paid").map((r) => r.due.student_id),
  );
  const pendingStudents = new Set(
    inMonth.filter((r) => r.balance > 0).map((r) => r.due.student_id),
  );
  return {
    rows: inMonth,
    collected,
    pending,
    total: collected + pending,
    paidCount: paidStudents.size,
    pendingCount: pendingStudents.size,
  };
}

/** Today's attendance, leave and cancelled classes */
export async function loadDay(id: string, date: string, batchIds: string[]) {
  const [attendance, leaves, sessions] = await Promise.all([
    supabase
      .from("attendance")
      .select("*")
      .eq("academy_id", id)
      .eq("class_date", date)
      .returns<Attendance[]>(),
    supabase
      .from("leaves")
      .select("*")
      .eq("academy_id", id)
      .eq("leave_date", date)
      .returns<Leave[]>(),
    batchIds.length
      ? supabase
          .from("class_sessions")
          .select("*")
          .in("batch_id", batchIds)
          .eq("class_date", date)
          .returns<ClassSession[]>()
      : Promise.resolve({ data: [] as ClassSession[], error: null }),
  ]);
  return {
    attendance: must(attendance),
    leaves: must(leaves),
    sessions: must(sessions),
  };
}

/** Phone number to reach a student (their own, or the first parent's) */
export function contactPhone(s: AcademyStudent): string | null {
  const own = s.user?.phone ?? s.phone;
  if (own) return own;
  const parent = s.guardians.find((g) => /^\d{10,}$/.test(g.phone));
  return parent?.phone ?? s.requester?.phone ?? null;
}

export function studentLine(s: AcademyStudent): string {
  const parent = s.guardians.find((g) => g.full_name);
  return [
    s.batch?.name ?? "No batch",
    parent ? `Parent: ${parent.full_name}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** WhatsApp text for a fee reminder */
export function reminderText(a: Pick<Academy, "name" | "upi_id">, r: FeeRow) {
  const who = r.student?.full_name.split(" ")[0] ?? "";
  const when =
    r.state === "overdue"
      ? `was due on ${shortDate(r.due.due_date)}`
      : `is due on ${shortDate(r.due.due_date)}`;
  return [
    `Hi ${who}, a gentle reminder from ${a.name}.`,
    `${r.due.title} of ${formatRupees(r.balance)} ${when}.`,
    a.upi_id
      ? `You can pay in the StudioPass app or by UPI to ${a.upi_id}.`
      : "You can pay in the StudioPass app.",
    "Thank you!",
  ].join("\n");
}
