import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import {
  AcademyLogo,
  Avatar,
  Badge,
  Button,
  Card,
  Icon,
  Notice,
  Text,
  useColors,
} from "@/components/ui";
import { Colors, font } from "@/constants/theme";
import type { Membership } from "@/lib/app-state";
import {
  addDays,
  checkinWindow,
  formatClock,
  formatDate,
  istNow,
  upcomingClassDates,
} from "@/lib/attendance";
import { logoUrl } from "@/lib/brand";
import { shortDate, type DueInfo } from "@/lib/fees";
import { formatRupees, formatTime } from "@/lib/format";
import type { StudentData } from "@/lib/student-data";

/** Switch between children (parent) or academies (student) */
export function MemberSwitcher({
  members,
  value,
  onChange,
  kind,
}: {
  members: Membership[];
  value: string | null;
  onChange: (id: string) => void;
  kind: "child" | "academy";
}) {
  const c = useColors();
  if (members.length < 2) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 6 }}
    >
      {members.map((m) => {
        const on = m.id === value;
        const label =
          kind === "child"
            ? m.full_name.split(" ")[0]!
            : (m.academy?.name ?? "Academy");
        return (
          <Pressable
            key={m.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(m.id)}
            style={[
              styles.kid,
              {
                borderColor: on ? c.accent : c.border,
                backgroundColor: on ? c.accentSoft : c.background,
              },
            ]}
          >
            {kind === "child" ? (
              <Avatar name={m.full_name} size={24} />
            ) : (
              <AcademyLogo
                url={logoUrl(m.academy?.logo_path)}
                name={label}
                size={24}
              />
            )}
            <Text variant="label" style={{ fontSize: 13 }} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Coral card: the next fee to pay */
export function FeeDueCard({
  dues,
  title,
  onPay,
  payLabel = "Pay now",
}: {
  dues: DueInfo[];
  title?: string;
  onPay: () => void;
  payLabel?: string;
}) {
  if (!dues.length) {
    return (
      <Card tone="success">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icon name="checkmark-circle" color={Colors.success} size={22} />
          <View style={{ flex: 1 }}>
            <Text variant="label">All fees paid</Text>
            <Text variant="small" muted>
              Nothing due right now.
            </Text>
          </View>
          <Button
            small
            kind="outline"
            title="History"
            onPress={() => router.push("/pay")}
          />
        </View>
      </Card>
    );
  }
  const total = dues.reduce((n, d) => n + d.balance, 0);
  const first = dues[0]!;
  const today = istNow().date;
  const days = Math.round(
    (Date.parse(first.due.due_date) - Date.parse(today)) / 86400000,
  );
  const when =
    first.state === "overdue"
      ? `was due on ${shortDate(first.due.due_date)} · ${first.daysLate} ${first.daysLate === 1 ? "day" : "days"} late`
      : days === 0
        ? "due today"
        : `due on ${shortDate(first.due.due_date)} · ${days} ${days === 1 ? "day" : "days"} left`;
  const checking = dues.every((d) => d.pendingCheck >= d.balance);
  return (
    <Card tone="coral">
      <Text variant="small" muted>
        {title ??
          (dues.length > 1 ? `${dues.length} fees to pay` : first.due.title)}
      </Text>
      <Text variant="amount">{formatRupees(total)}</Text>
      <Text
        variant="small"
        color={first.state === "overdue" ? Colors.danger : Colors.text}
      >
        {dues.length > 1
          ? `Oldest ${when}`
          : when.charAt(0).toUpperCase() + when.slice(1)}
      </Text>
      {checking ? (
        <View style={{ marginTop: 8 }}>
          <Badge tone="info" label="Paid by UPI · academy is checking" />
        </View>
      ) : (
        <Button
          kind="pay"
          title={payLabel}
          onPress={onPay}
          style={{ marginTop: 10 }}
        />
      )}
    </Card>
  );
}

/** Next class, with "Scan to check in" when the check-in is open */
export function NextClassCard({
  m,
  data,
  canCheckIn,
  who,
}: {
  m: Membership;
  data: StudentData | null;
  canCheckIn: boolean;
  who?: string;
}) {
  const now = istNow();
  if (!m.batch || !m.academy || m.status !== "approved") return null;
  const b = m.batch;
  const w = checkinWindow(b, m.academy);
  const record = data?.attendance.find(
    (a) => a.student_id === m.id && a.class_date === now.date,
  );
  const cancelledToday = data?.sessions.some(
    (s) => s.batch_id === b.id && s.class_date === now.date && s.cancelled,
  );
  const onLeave = data?.leaves.some(
    (l) => l.student_id === m.id && l.leave_date === now.date,
  );
  const classToday =
    b.days.includes(now.dow) && now.minutes <= w.closes && !cancelledToday;
  const next = classToday
    ? now.date
    : upcomingClassDates(b.days, addDays(now.date, 1), 1)[0];
  const day =
    next === now.date
      ? "Today"
      : next === addDays(now.date, 1)
        ? "Tomorrow"
        : next
          ? formatDate(next)
          : "";
  const open = classToday && now.minutes >= w.opens;
  const here =
    record && (record.status === "present" || record.status === "late");

  return (
    <Card>
      <Text variant="small" muted>
        {who ? `${who}'s next class` : "Next class"}
      </Text>
      <Text variant="heading">{b.name}</Text>
      <Text variant="small" muted>
        {[
          day,
          formatTime(b.start_time),
          b.trainer_name ? `Trainer ${b.trainer_name}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      {here ? (
        <View style={{ marginTop: 8 }}>
          <Notice tone="success" icon="checkmark-circle">
            <Text variant="label">{`Checked in${record!.checked_in_at ? ` · ${formatClock(record!.checked_in_at)}` : ""}`}</Text>
            {record!.checked_out_at ? (
              <Text
                variant="small"
                muted
              >{`Checked out ${formatClock(record!.checked_out_at)}`}</Text>
            ) : null}
          </Notice>
        </View>
      ) : onLeave && next === now.date ? (
        <View style={{ marginTop: 8 }}>
          <Badge tone="info" label="On leave today" />
        </View>
      ) : canCheckIn && classToday ? (
        <Button
          title={
            open
              ? "Scan to check in"
              : `Check-in opens ${formatTime(`${Math.floor(w.opens / 60)}:${w.opens % 60}`)}`
          }
          icon="qr-code-outline"
          disabled={!open}
          onPress={() =>
            router.push({ pathname: "/checkin", params: { student: m.id } })
          }
          style={{ marginTop: 10 }}
        />
      ) : null}
    </Card>
  );
}

/** "Waiting for approval" / "not approved" note */
export function MembershipStatus({ m }: { m: Membership }) {
  if (m.status === "pending") {
    return (
      <Notice tone="warning" icon="hourglass-outline">
        <Text variant="label">{`Waiting for ${m.academy?.name ?? "the academy"} to approve`}</Text>
        <Text variant="small" muted>
          {"Classes, fees and check-in show up here once you’re approved."}
        </Text>
      </Notice>
    );
  }
  return null;
}

export function shortDue(d: DueInfo) {
  return `${d.due.title} · ${formatRupees(d.balance)}`;
}

const styles = StyleSheet.create({
  kid: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    ...font("700"),
  },
});
