import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { DAY_NAMES, formatTime } from './format';
import type { Academy, AttendanceStatus, Batch } from './types';

// Class times are India time, whatever time zone the phone is set to.
const IST_OFFSET_MS = 330 * 60 * 1000;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Today's date ("2026-12-03"), weekday (0 = Sunday) and minutes since midnight, in India time */
export function istNow() {
  const x = new Date(Date.now() + IST_OFFSET_MS);
  return { date: x.toISOString().slice(0, 10), dow: x.getUTCDay(), minutes: x.getUTCHours() * 60 + x.getUTCMinutes() };
}

export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function dayOfWeek(date: string): number {
  return new Date(date + 'T00:00:00Z').getUTCDay();
}

/** "2026-12-07" -> "Mon 7 Dec" */
export function formatDate(date: string): string {
  const d = new Date(date + 'T00:00:00Z');
  return `${DAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** ISO timestamp -> "5:52 pm" in India time */
export function formatClock(iso: string): string {
  const x = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
  return formatTime(`${x.getUTCHours()}:${x.getUTCMinutes()}`);
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToLabel(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return formatTime(`${Math.floor(m / 60)}:${m % 60}`);
}

type WindowSettings = Pick<Academy, 'checkin_open_before_min' | 'late_after_min' | 'checkin_close_after_min'>;

/** Minutes since midnight when check-in opens, becomes late, and closes */
export function checkinWindow(batch: Pick<Batch, 'start_time'>, a: WindowSettings) {
  const start = timeToMinutes(batch.start_time);
  return {
    opens: start - a.checkin_open_before_min,
    start,
    lateAfter: start + a.late_after_min,
    closes: start + a.checkin_close_after_min,
  };
}

/** The next `count` class dates from `from` (inclusive) */
export function upcomingClassDates(days: number[], from: string, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; out.length < count && i < 60; i++) {
    const d = addDays(from, i);
    if (days.includes(dayOfWeek(d))) out.push(d);
  }
  return out;
}

export const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  leave: 'On leave',
};

export const STATUS_TONE = {
  present: 'success',
  late: 'warning',
  absent: 'danger',
  leave: 'info',
} as const;

/** Present or late out of all classes that counted (leave doesn't count against the student) */
export function attendancePercent(statuses: AttendanceStatus[]): number | null {
  const counted = statuses.filter((s) => s !== 'leave');
  if (!counted.length) return null;
  return Math.round((counted.filter((s) => s !== 'absent').length / counted.length) * 100);
}

export type Position = { lat: number; lng: number; accuracy: number | null; mocked: boolean };

/** Asks for permission and reads the phone's current GPS position */
export async function getCurrentPosition(): Promise<Position> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Allow location access so the app can confirm you are at the studio.');
  }
  if (Platform.OS !== 'web' && !(await Location.hasServicesEnabledAsync())) {
    throw new Error('Turn on Location (GPS) on your phone and try again.');
  }
  const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return {
    lat: loc.coords.latitude,
    lng: loc.coords.longitude,
    accuracy: loc.coords.accuracy ?? null,
    mocked: !!loc.mocked,
  };
}

/** "17.4400, 78.3489" or a Google Maps link -> coordinates, or null */
export function parseCoordinates(input: string): { lat: number; lng: number } | null {
  const m = input.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

export function mapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
