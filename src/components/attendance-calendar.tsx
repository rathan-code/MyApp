import { useState } from "react";
import { StyleSheet, Text as RNText, View } from "react-native";

import {
  Icon,
  IconButton,
  Segmented,
  Stat,
  Text,
  toneColors,
  useColors,
  type IconName,
} from "@/components/ui";
import { Colors, mix } from "@/constants/theme";
import {
  MONTHS,
  addDays,
  attendancePercent,
  dayOfWeek,
  istNow,
} from "@/lib/attendance";
import { DAY_NAMES } from "@/lib/format";
import type { Attendance, AttendanceStatus } from "@/lib/types";

export type DayState =
  | AttendanceStatus
  | "cancelled"
  | "upcoming"
  | "today"
  | "unmarked"
  | "none";

type Marker = {
  icon: IconName;
  tone: "success" | "warning" | "danger" | "info" | "neutral";
  label: string;
};

const MARKERS: Partial<Record<DayState, Marker>> = {
  present: { icon: "checkmark", tone: "success", label: "Present" },
  late: { icon: "time", tone: "warning", label: "Late" },
  absent: { icon: "close", tone: "danger", label: "Absent" },
  leave: { icon: "pause", tone: "info", label: "Leave" },
  cancelled: { icon: "ban", tone: "neutral", label: "Cancelled" },
};

export type CalendarData = {
  classDays: number[];
  records: Pick<Attendance, "class_date" | "status">[];
  cancelledDates: string[];
  leaveDates: string[];
  /** Days before this aren't counted (when the student joined) */
  since?: string | null;
};

export function dayState(
  date: string,
  d: CalendarData,
  today: string,
): DayState {
  const record = d.records.find((r) => r.class_date === date);
  if (record) return record.status;
  if (d.cancelledDates.includes(date)) return "cancelled";
  if (d.leaveDates.includes(date)) return "leave";
  if (!d.classDays.includes(dayOfWeek(date))) return "none";
  if (date === today) return "today";
  if (date > today) return "upcoming";
  if (d.since && date < d.since) return "none";
  return "unmarked";
}

export function startOfWeek(date: string): string {
  return addDays(date, -((dayOfWeek(date) + 6) % 7)); // Monday
}

/** One round marker for a day */
export function DayMarker({
  state,
  size = 26,
}: {
  state: DayState;
  size?: number;
}) {
  const c = useColors();
  const m = MARKERS[state];
  if (m) {
    const [bg, fg] = toneColors(m.tone);
    const solid = state === "present" || state === "absent" || state === "late";
    return (
      <View
        style={[
          styles.marker,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: solid ? fg : bg,
          },
        ]}
      >
        <Icon name={m.icon} size={size * 0.58} color={solid ? "#fff" : fg} />
      </View>
    );
  }
  if (state === "today") {
    return (
      <View
        style={[
          styles.marker,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 2,
            borderColor: c.accent,
          },
        ]}
      />
    );
  }
  if (state === "upcoming" || state === "unmarked") {
    // A small dot: a class day with nothing recorded (yet)
    const dot = Math.max(6, Math.round(size * 0.28));
    return (
      <View style={[styles.marker, { width: size, height: size }]}>
        <View
          style={{
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor:
              state === "upcoming" ? mix(c.accent, "#FFFFFF", 0.6) : c.border,
          }}
        />
      </View>
    );
  }
  return <View style={{ width: size, height: size }} />;
}

/** Small row of this week's markers (used in lists) */
export function WeekStrip({ data }: { data: CalendarData }) {
  const c = useColors();
  const today = istNow().date;
  const start = startOfWeek(today);
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i);
        return (
          <View key={d} style={{ alignItems: "center", gap: 4, flex: 1 }}>
            <Text
              variant="small"
              muted
              style={
                d === today ? { color: c.accent, fontWeight: "800" } : undefined
              }
            >
              {DAY_NAMES[dayOfWeek(d)][0]}
            </Text>
            <DayMarker state={dayState(d, data, today)} size={24} />
          </View>
        );
      })}
    </View>
  );
}

export function Legend() {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
      {(["present", "late", "absent", "leave", "cancelled"] as const).map(
        (s) => (
          <View
            key={s}
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <DayMarker state={s} size={16} />
            <Text variant="small" muted>
              {MARKERS[s]!.label}
            </Text>
          </View>
        ),
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <DayMarker state="upcoming" size={16} />
        <Text variant="small" muted>
          Class day
        </Text>
      </View>
    </View>
  );
}

/** Week or month view of attendance with ✓ / ✗ markers and a summary */
export function AttendanceCalendar({ data }: { data: CalendarData }) {
  const today = istNow().date;
  const [mode, setMode] = useState<"week" | "month">("week");
  const c = useColors();
  const todayStyle = { backgroundColor: c.accent, color: c.onAccent };
  const [anchor, setAnchor] = useState(today);

  const weekStart = startOfWeek(anchor);
  const monthStart = anchor.slice(0, 8) + "01";
  const monthEnd = addDays(addDays(monthStart, 40).slice(0, 8) + "01", -1);
  const rangeStart = mode === "week" ? weekStart : monthStart;
  const rangeEnd = mode === "week" ? addDays(weekStart, 6) : monthEnd;

  const inRange = data.records.filter(
    (r) => r.class_date >= rangeStart && r.class_date <= rangeEnd,
  );
  const count = (s: AttendanceStatus) =>
    inRange.filter((r) => r.status === s).length +
    // upcoming leave isn't recorded as attendance yet, but still counts as leave
    (s === "leave"
      ? data.leaveDates.filter(
          (d) =>
            d >= rangeStart &&
            d <= rangeEnd &&
            !inRange.some((r) => r.class_date === d),
        ).length
      : 0);
  const percent = attendancePercent(inRange.map((r) => r.status));

  function move(dir: 1 | -1) {
    if (mode === "week") setAnchor(addDays(anchor, dir * 7));
    else
      setAnchor(
        (dir === 1 ? addDays(monthEnd, 1) : addDays(monthStart, -1)).slice(
          0,
          8,
        ) + "01",
      );
  }

  const label =
    mode === "week"
      ? `${Number(weekStart.slice(8))} ${MONTHS[Number(weekStart.slice(5, 7)) - 1]} – ${Number(rangeEnd.slice(8))} ${MONTHS[Number(rangeEnd.slice(5, 7)) - 1]}`
      : `${FULL_MONTHS[Number(monthStart.slice(5, 7)) - 1]} ${monthStart.slice(0, 4)}`;

  // Month grid: Monday-first weeks covering the month
  const gridStart = startOfWeek(monthStart);
  const weeks: string[][] = [];
  for (let d = gridStart; d <= monthEnd; d = addDays(d, 7))
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));

  return (
    <View style={{ gap: 16 }}>
      <Segmented
        options={[
          { value: "week", label: "Week" },
          { value: "month", label: "Month" },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setAnchor(today);
        }}
      />
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <IconButton
          icon="chevron-back"
          label="Previous"
          onPress={() => move(-1)}
          size={18}
        />
        <Text
          variant="label"
          center
          style={{ flex: 1, fontSize: 15 }}
          numberOfLines={1}
        >
          {label}
        </Text>
        <IconButton
          icon="chevron-forward"
          label="Next"
          onPress={() => move(1)}
          size={18}
        />
      </View>

      <View style={{ flexDirection: "row" }}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <Text key={d} variant="caption" center style={{ flex: 1 }}>
            {DAY_NAMES[d]}
          </Text>
        ))}
      </View>

      {mode === "week" ? (
        <View style={{ flexDirection: "row" }}>
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(weekStart, i);
            return (
              <View key={d} style={{ flex: 1, alignItems: "center", gap: 8 }}>
                <RNText style={[styles.dateNum, d === today && todayStyle]}>
                  {Number(d.slice(8))}
                </RNText>
                <DayMarker state={dayState(d, data, today)} size={34} />
              </View>
            );
          })}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {weeks.map((w) => (
            <View key={w[0]} style={{ flexDirection: "row" }}>
              {w.map((d) => {
                const inMonth = d >= monthStart && d <= monthEnd;
                const state = inMonth ? dayState(d, data, today) : "none";
                return (
                  <View
                    key={d}
                    style={{ flex: 1, alignItems: "center", gap: 4 }}
                  >
                    <RNText
                      style={[
                        styles.dateNum,
                        { fontSize: 13 },
                        !inMonth && { color: "transparent" },
                        inMonth &&
                          state === "none" && {
                            color: Colors.textFaint,
                            fontWeight: "500",
                          },
                        inMonth && d === today && todayStyle,
                      ]}
                    >
                      {Number(d.slice(8))}
                    </RNText>
                    <DayMarker state={state} size={24} />
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <View style={styles.summary}>
        <Stat
          value={percent == null ? "–" : `${percent}%`}
          label="Overall"
          tone={
            percent == null ? "neutral" : percent >= 75 ? "success" : "warning"
          }
        />
        <Stat value={count("present")} label="Present" tone="success" />
        <Stat value={count("late")} label="Late" tone="warning" />
        <Stat value={count("absent")} label="Absent" tone="danger" />
        <Stat value={count("leave")} label="Leave" tone="info" />
      </View>
      <Legend />
    </View>
  );
}

const FULL_MONTHS = [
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

const styles = StyleSheet.create({
  marker: { alignItems: "center", justifyContent: "center" },
  dateNum: {
    fontSize: 15,
    fontWeight: "700",
    color: Colors.text,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    overflow: "hidden",
  },
  summary: {
    gap: 6,
    flexDirection: "row",
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
});
