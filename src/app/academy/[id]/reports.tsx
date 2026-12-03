import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  Card,
  CardList,
  ErrorBox,
  IconButton,
  ListItem,
  Loading,
  ProgressBar,
  Row,
  Screen,
  Section,
  Stat,
  StatGrid,
  Text,
  useColors,
} from "@/components/ui";
import {
  feeRows,
  loadAcademyCore,
  loadAcademyFees,
  monthTotals,
} from "@/lib/academy-data";
import { attendancePercent, istNow } from "@/lib/attendance";
import {
  METHOD_LABEL,
  compactRupees,
  monthLabel,
  monthRange,
  shiftMonth,
} from "@/lib/fees";
import { formatRupees } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { Attendance, PaymentMethod } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

/** Collected vs pending and attendance, by month */
export default function Reports() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const [month, setMonth] = useState(istNow().date.slice(0, 7));

  const { data, loading, error } = useLoad(async () => {
    const since = shiftMonth(istNow().date.slice(0, 7), -11) + "-01";
    const [core, fees, att] = await Promise.all([
      loadAcademyCore(id),
      loadAcademyFees(id),
      supabase
        .from("attendance")
        .select("batch_id, class_date, status")
        .eq("academy_id", id)
        .gte("class_date", since)
        .returns<Pick<Attendance, "batch_id" | "class_date" | "status">[]>(),
    ]);
    return { ...core, fees, attendance: must(att) };
  });

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );

  const rows = feeRows(data.fees, data.students);
  const totals = monthTotals(rows, month);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
  const series = months.map((m) => ({ m, ...monthTotals(rows, m) }));
  const max = Math.max(1, ...series.map((s) => s.total));
  const { start, end } = monthRange(month);
  const paidIn = data.fees.payments.filter(
    (p) => p.status === "confirmed" && p.paid_on >= start && p.paid_on <= end,
  );
  const byMethod = (
    ["cash", "upi", "online", "card", "other"] as PaymentMethod[]
  )
    .map((m) => ({
      m,
      total: paidIn
        .filter((p) => p.method === m)
        .reduce((n, p) => n + p.amount, 0),
    }))
    .filter((x) => x.total > 0);
  const att = data.attendance.filter(
    (a) => a.class_date >= start && a.class_date <= end,
  );
  const pct = attendancePercent(att.map((a) => a.status));

  return (
    <Screen>
      <Row style={{ alignItems: "center" }}>
        <IconButton
          icon="chevron-back"
          label="Previous month"
          onPress={() => setMonth(shiftMonth(month, -1))}
        />
        <Text variant="heading" center style={{ flex: 1 }}>
          {monthLabel(month, true)}
        </Text>
        <IconButton
          icon="chevron-forward"
          label="Next month"
          onPress={() => setMonth(shiftMonth(month, 1))}
        />
      </Row>
      <StatGrid>
        <Stat
          label="Collected"
          value={formatRupees(totals.collected)}
          tone="success"
          sub={`${totals.paidCount} ${totals.paidCount === 1 ? "student" : "students"} paid`}
        />
        <Stat
          label="Pending"
          value={formatRupees(totals.pending)}
          tone={totals.pending ? "danger" : undefined}
          sub={`${totals.pendingCount} ${totals.pendingCount === 1 ? "student" : "students"}`}
        />
        <Stat
          label="Attendance"
          value={pct == null ? "–" : `${pct}%`}
          sub={`${att.length} ${att.length === 1 ? "class record" : "class records"}`}
        />
        <Stat
          label="Students"
          value={data.students.filter((s) => s.status === "approved").length}
          sub={`${data.batches.length} ${data.batches.length === 1 ? "batch" : "batches"}`}
        />
      </StatGrid>

      <Section title="Last 6 months">
        <Card>
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              height: 140,
              gap: 10,
            }}
          >
            {series.map((s) => (
              <View key={s.m} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                <Text variant="small" muted style={{ fontSize: 10.5 }}>
                  {s.collected ? compactRupees(s.collected) : ""}
                </Text>
                <View
                  style={{
                    width: "70%",
                    height: 100,
                    justifyContent: "flex-end",
                  }}
                >
                  <View
                    style={{
                      height: `${(s.pending / max) * 100}%`,
                      backgroundColor: c.coralSoft,
                      borderTopLeftRadius: 4,
                      borderTopRightRadius: 4,
                    }}
                  />
                  <View
                    style={{
                      height: `${(s.collected / max) * 100}%`,
                      backgroundColor: s.m === month ? c.accent : c.accentSoft,
                      borderRadius: s.pending ? 0 : 4,
                    }}
                  />
                </View>
                <Text
                  variant="small"
                  style={{
                    fontSize: 11,
                    fontWeight: s.m === month ? "800" : "500",
                  }}
                >
                  {monthLabel(s.m)}
                </Text>
              </View>
            ))}
          </View>
          <Row style={{ gap: 14, marginTop: 10 }}>
            <Row style={{ gap: 6, alignItems: "center" }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  backgroundColor: c.accent,
                }}
              />
              <Text variant="small" muted>
                Collected
              </Text>
            </Row>
            <Row style={{ gap: 6, alignItems: "center" }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  backgroundColor: c.coralSoft,
                }}
              />
              <Text variant="small" muted>
                Pending
              </Text>
            </Row>
          </Row>
        </Card>
      </Section>

      {byMethod.length > 0 && (
        <Section title="How people paid">
          <CardList>
            {byMethod.map((x) => (
              <ListItem
                key={x.m}
                title={METHOD_LABEL[x.m]}
                right={<Text variant="label">{formatRupees(x.total)}</Text>}
              />
            ))}
          </CardList>
        </Section>
      )}

      {data.batches.length > 0 && (
        <Section title="By batch">
          <CardList>
            {data.batches.map((b) => {
              const ids = new Set(
                data.students
                  .filter((s) => s.batch_id === b.id)
                  .map((s) => s.id),
              );
              const t = totals.rows.filter((r) => ids.has(r.due.student_id));
              const collected = t.reduce(
                (n, r) => n + Math.min(r.paid, r.due.amount + r.lateFee),
                0,
              );
              const all = collected + t.reduce((n, r) => n + r.balance, 0);
              const p = attendancePercent(
                att.filter((a) => a.batch_id === b.id).map((a) => a.status),
              );
              return (
                <ListItem
                  key={b.id}
                  title={b.name}
                  subtitle={
                    <View style={{ gap: 6, marginTop: 4 }}>
                      <Text variant="small" muted>
                        {`${formatRupees(collected)} of ${formatRupees(all)} · attendance ${p == null ? "–" : `${p}%`}`}
                      </Text>
                      <ProgressBar
                        value={all ? collected / all : 0}
                        height={6}
                      />
                    </View>
                  }
                />
              );
            })}
          </CardList>
        </Section>
      )}
    </Screen>
  );
}
