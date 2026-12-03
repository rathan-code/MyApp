import type { AcademyKind } from "./types";

export const DAY_NAMES = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

/** [1, 3, 5] -> "Mon, Wed, Fri" (week starts Monday) */
export function formatDays(days: number[]): string {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const sorted = [...days].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  if (sorted.length === 7) return "Every day";
  if (sorted.join() === "1,2,3,4,5") return "Mon to Fri";
  return sorted.map((d) => DAY_NAMES[d]).join(", ");
}

/** "18:30:00" -> "6:30 pm" */
export function formatTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "6:30 pm", "18:30", "6.30pm" -> "18:30", or null if not a valid time */
export function parseTime(input: string): string | null {
  const s = input.trim().toLowerCase().replace(".", ":").replace(/\s+/g, "");
  const match = s.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)?$/);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2] ?? "0");
  const ampm = match[3];
  if (m > 59) return null;
  if (ampm) {
    if (h < 1 || h > 12) return null;
    if (ampm === "pm" && h !== 12) h += 12;
    if (ampm === "am" && h === 12) h = 0;
  } else if (h > 23) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatRupees(n: number): string {
  return "₹" + n.toLocaleString("en-IN");
}

/** "919876543210" -> "+91 98765 43210" */
export function formatPhone(p?: string | null): string {
  if (!p) return "";
  const d = p.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91"))
    return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return "+" + d;
}

/** Accepts 10-digit Indian mobile numbers with or without +91 / 0 -> "+919876543210", or null */
export function normalizeIndianPhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return "+91" + d;
}

export const KIND_OPTIONS: { value: AcademyKind; label: string }[] = [
  { value: "dance", label: "Dance" },
  { value: "fitness", label: "Gym / fitness" },
  { value: "yoga", label: "Yoga" },
  { value: "martial_arts", label: "Martial arts" },
  { value: "music", label: "Music" },
  { value: "swimming", label: "Swimming" },
  { value: "tuition", label: "Tuition" },
  { value: "other", label: "Other" },
];
