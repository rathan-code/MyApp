import type { Tone } from "@/components/ui";
import { MONTHS, addDays, istNow } from "./attendance";
import { formatRupees } from "./format";
import type { Due, FeePlanKind, Payment, PaymentMethod } from "./types";

/** Days between two "YYYY-MM-DD" dates (b - a) */
export function daysBetween(a: string, b: string): number {
  return Math.round(
    (Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000,
  );
}

export type DueInfo = {
  due: Due;
  paid: number; // confirmed payments
  pendingCheck: number; // UPI payments the academy hasn't confirmed yet
  lateFee: number;
  balance: number;
  state: "paid" | "upcoming" | "due" | "overdue" | "waived";
  daysLate: number;
};

/** Same rule as the database: late fee applies after `late_after_days` */
export function dueInfo(
  due: Due,
  payments: Payment[],
  today = istNow().date,
): DueInfo {
  const mine = payments.filter((p) => p.due_id === due.id);
  const paid = mine
    .filter((p) => p.status === "confirmed")
    .reduce((n, p) => n + p.amount, 0);
  const pendingCheck = mine
    .filter((p) => p.status === "pending")
    .reduce((n, p) => n + p.amount, 0);
  const daysLate = Math.max(0, daysBetween(due.due_date, today));
  const lateFee =
    due.late_fee > 0 && daysLate > due.late_after_days ? due.late_fee : 0;
  const balance = due.waived ? 0 : Math.max(0, due.amount + lateFee - paid);
  const state: DueInfo["state"] = due.waived
    ? "waived"
    : balance <= 0
      ? "paid"
      : daysLate > 0
        ? "overdue"
        : daysBetween(today, due.due_date) <= 7
          ? "due"
          : "upcoming";
  return { due, paid, pendingCheck, lateFee, balance, state, daysLate };
}

/** "5 Dec" */
export function shortDate(date: string): string {
  return `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}

/** Label and colour for a fee pill */
export function duePill(d: DueInfo): { label: string; tone: Tone } {
  if (d.state === "waived") return { label: "Waived", tone: "neutral" };
  if (d.state === "paid") return { label: "Paid", tone: "success" };
  if (d.pendingCheck > 0) return { label: "Checking UPI", tone: "info" };
  if (d.state === "overdue")
    return {
      label: d.daysLate === 1 ? "1 day late" : `${d.daysLate} days late`,
      tone: "danger",
    };
  return { label: `Due ${shortDate(d.due.due_date)}`, tone: "warning" };
}

export function monthRange(month: string): { start: string; end: string } {
  // month = "2026-12"
  const start = `${month}-01`;
  const end = addDays(addDays(start, 40).slice(0, 8) + "01", -1);
  return { start, end };
}

export function monthLabel(month: string, long = false): string {
  const m = Number(month.slice(5, 7)) - 1;
  return long ? `${FULL_MONTHS[m]} ${month.slice(0, 4)}` : MONTHS[m]!;
}

export function shiftMonth(month: string, n: number): string {
  const d = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1),
  );
  return d.toISOString().slice(0, 7);
}

export const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  online: "Online",
  other: "Other",
};

export const PLAN_KIND_LABEL: Record<FeePlanKind, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  class_pack: "Class pack",
  one_time: "One-time",
};

export function planSummary(p: {
  kind: FeePlanKind;
  amount: number;
  due_day: number;
  late_fee: number;
  late_after_days: number;
  classes: number | null;
  valid_days: number | null;
  installments: number;
}): string {
  const due = `due on the ${ordinal(p.due_day)}`;
  const late =
    p.late_fee > 0
      ? ` · late fee ${formatRupees(p.late_fee)} after ${p.late_after_days} days`
      : "";
  switch (p.kind) {
    case "monthly":
      return `Every month, ${due}${late}`;
    case "quarterly":
      return `Every 3 months, ${due}${late}`;
    case "class_pack":
      return `${p.classes ?? "?"} classes · valid ${p.valid_days ?? "?"} days`;
    case "one_time":
      return p.installments > 1
        ? `${p.installments} installments of about ${formatRupees(Math.ceil(p.amount / p.installments))}`
        : `One payment${late}`;
  }
}

export function ordinal(n: number): string {
  const s =
    n % 100 >= 11 && n % 100 <= 13
      ? "th"
      : (({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ??
        "th");
  return `${n}${s}`;
}

/** "₹21.6k" for chart labels */
export function compactRupees(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(n >= 1000000 ? 0 : 1)}L`;
  if (n >= 1000)
    return `₹${(n / 1000).toFixed(n >= 10000 ? 1 : 1).replace(/\.0$/, "")}k`;
  return `₹${n}`;
}
