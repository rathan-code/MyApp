import { router, Tabs } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { NeedAcademy } from "@/components/owner/need-academy";
import {
  Avatar,
  Badge,
  Button,
  ButtonPair,
  CardList,
  EmptyState,
  ErrorBox,
  IconButton,
  LinkButton,
  ListItem,
  Loading,
  MoneyHero,
  Notice,
  Row,
  Screen,
  Section,
  Segmented,
  Text,
} from "@/components/ui";
import {
  contactPhone,
  feeRows,
  loadAcademyCore,
  loadAcademyFees,
  monthTotals,
  reminderText,
  type FeeRow,
} from "@/lib/academy-data";
import { useApp } from "@/lib/app-state";
import { istNow } from "@/lib/attendance";
import {
  METHOD_LABEL,
  duePill,
  monthLabel,
  shiftMonth,
  shortDate,
} from "@/lib/fees";
import { formatRupees } from "@/lib/format";
import { openWhatsApp } from "@/lib/links";
import { errorMessage, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

export default function Fees() {
  const { academy } = useApp();
  if (!academy) return <NeedAcademy />;
  return <FeesFor academyId={academy.id} key={academy.id} />;
}

function FeesFor({ academyId }: { academyId: string }) {
  const [month, setMonth] = useState(istNow().date.slice(0, 7));
  const [tab, setTab] = useState<"pending" | "paid" | "all">("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const [core, fees] = await Promise.all([
      loadAcademyCore(academyId),
      loadAcademyFees(academyId),
    ]);
    return { ...core, fees };
  });

  useEffect(() => {
    const channel = supabase
      .channel(`fees-${academyId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payments",
          filter: `academy_id=eq.${academyId}`,
        },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [academyId, reload]);

  const header = (
    <Tabs.Screen
      options={{
        headerRight: () => (
          <View style={{ paddingRight: 8, flexDirection: "row" }}>
            <IconButton
              icon="pricetags-outline"
              label="Fee plans"
              onPress={() => router.push(`/academy/${academyId}/fee-plans`)}
            />
            <IconButton
              icon="alarm-outline"
              label="Reminder settings"
              onPress={() => router.push(`/academy/${academyId}/reminders`)}
            />
          </View>
        ),
      }}
    />
  );

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        {header}
        <ErrorBox message={error} />
      </Screen>
    );

  const { academy, fees, students } = data;
  const rows = feeRows(fees, students).filter(
    (r) => r.student?.status === "approved",
  );
  const totals = monthTotals(rows, month);
  const thisMonth = month === istNow().date.slice(0, 7);
  // Pending also shows older unpaid fees, so nothing gets lost when the month changes
  const open = rows.filter(
    (r) => r.balance > 0 && r.due.due_date.slice(0, 7) <= month,
  );
  const list =
    tab === "pending"
      ? open.sort((a, b) => b.daysLate - a.daysLate)
      : tab === "paid"
        ? totals.rows.filter((r) => r.state === "paid")
        : totals.rows;
  const checks = fees.payments.filter((p) => p.status === "pending");
  const remindable = open.filter(
    (r) => r.state === "overdue" || r.state === "due",
  );

  async function remind(ids: string[], key: string) {
    setBusy(key);
    setActionError(null);
    const { error } = await supabase.rpc("remind_dues", {
      p_due_ids: ids,
      p_channel: "app",
    });
    setBusy(null);
    if (error) return setActionError(errorMessage(error));
    setDone((d) => ({
      ...d,
      ...Object.fromEntries(ids.map((i) => [i, true])),
    }));
  }

  async function whatsapp(r: FeeRow) {
    await supabase.rpc("remind_dues", {
      p_due_ids: [r.due.id],
      p_channel: "whatsapp",
    });
    await openWhatsApp(
      reminderText(academy, r),
      r.student ? contactPhone(r.student) : null,
    );
  }

  async function decide(id: string, confirm: boolean) {
    setBusy(id);
    setActionError(null);
    const { error } = await supabase.rpc("decide_payment", {
      p_payment_id: id,
      p_confirm: confirm,
    });
    setBusy(null);
    if (error) setActionError(errorMessage(error));
    else reload();
  }

  return (
    <Screen
      footer={
        <ButtonPair>
          <Button
            kind="outline"
            icon="cash-outline"
            title="Record payment"
            onPress={() => router.push("/record-payment")}
          />
          <Button
            icon="paper-plane-outline"
            title={
              remindable.length
                ? `Remind all (${remindable.length})`
                : "Remind all"
            }
            disabled={!remindable.length}
            loading={busy === "all"}
            onPress={() =>
              remind(
                remindable.map((r) => r.due.id),
                "all",
              )
            }
          />
        </ButtonPair>
      }
    >
      {header}
      <ErrorBox message={error ?? actionError} />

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

      <MoneyHero
        label={
          thisMonth
            ? "Collected this month"
            : `Collected in ${monthLabel(month, true)}`
        }
        value={formatRupees(totals.collected)}
        of={totals.total ? `of ${formatRupees(totals.total)}` : undefined}
        progress={totals.total ? totals.collected / totals.total : 0}
        left={`${totals.paidCount} paid`}
        right={`${formatRupees(totals.pending)} pending`}
      />

      {checks.length > 0 && (
        <Section title="UPI payments to confirm">
          <Notice tone="info" icon="information-circle-outline">
            <Text variant="small">
              Check your bank or UPI app. Confirm only when you see the money.
            </Text>
          </Notice>
          <CardList>
            {checks.map((p) => {
              const s = students.find((x) => x.id === p.student_id);
              return (
                <ListItem
                  key={p.id}
                  left={<Avatar name={s?.full_name ?? "?"} />}
                  title={`${s?.full_name ?? "Student"} · ${formatRupees(p.amount)}`}
                  subtitle={`${METHOD_LABEL[p.method]} · ${shortDate(p.paid_on)}${p.ref ? ` · Ref ${p.ref}` : ""}`}
                  right={
                    <Row>
                      <Button
                        small
                        kind="danger"
                        title="No"
                        loading={busy === p.id}
                        onPress={() => decide(p.id, false)}
                      />
                      <Button
                        small
                        title="Got it"
                        loading={busy === p.id}
                        onPress={() => decide(p.id, true)}
                      />
                    </Row>
                  }
                />
              );
            })}
          </CardList>
        </Section>
      )}

      <Segmented
        options={[
          {
            value: "pending",
            label: "Pending",
            badge: open.length || undefined,
          },
          { value: "paid", label: "Paid" },
          { value: "all", label: "All" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {list.length === 0 ? (
        <EmptyState
          icon={
            tab === "pending" ? "checkmark-done-outline" : "receipt-outline"
          }
          title={tab === "pending" ? "Nothing pending" : "No fees here yet"}
          text={
            data.plans.length || data.batches.some((b) => b.monthly_fee > 0)
              ? tab === "pending"
                ? "Everyone has paid. Nice!"
                : "Fees show up here as they become due."
              : "Set a fee plan or a monthly fee on your batches, and dues are created every month."
          }
          action={
            !data.plans.length ? (
              <Button
                title="Set fee plans"
                onPress={() => router.push(`/academy/${academyId}/fee-plans`)}
              />
            ) : undefined
          }
        />
      ) : (
        <CardList>
          {list.map((r) => {
            const pill = duePill(r);
            return (
              <ListItem
                key={r.due.id}
                left={<Avatar name={r.student?.full_name ?? "?"} />}
                title={r.student?.full_name ?? "Student"}
                subtitle={
                  <View style={{ gap: 4 }}>
                    <Text variant="small" muted numberOfLines={1}>
                      {`${r.due.title} · ${formatRupees(r.state === "paid" ? r.paid : r.balance)}${r.reminders ? ` · reminded ${r.reminders}×` : ""}`}
                    </Text>
                    <Row>
                      <Badge {...pill} />
                    </Row>
                  </View>
                }
                onPress={() => router.push(`/student/${r.due.student_id}`)}
                right={
                  r.balance > 0 ? (
                    <Row>
                      <IconButton
                        icon="logo-whatsapp"
                        label="WhatsApp"
                        color="#1FA855"
                        onPress={() => whatsapp(r)}
                      />
                      {done[r.due.id] ? (
                        <Badge tone="success" icon="checkmark" label="Sent" />
                      ) : (
                        <Button
                          small
                          title="Remind"
                          loading={busy === r.due.id}
                          onPress={() => remind([r.due.id], r.due.id)}
                        />
                      )}
                    </Row>
                  ) : undefined
                }
              />
            );
          })}
        </CardList>
      )}
      <Row style={{ justifyContent: "center", gap: 18 }}>
        <LinkButton
          title="Fee plans"
          icon="pricetags-outline"
          onPress={() => router.push(`/academy/${academyId}/fee-plans`)}
        />
        <LinkButton
          title="Reports"
          icon="bar-chart-outline"
          onPress={() => router.push(`/academy/${academyId}/reports`)}
        />
      </Row>
    </Screen>
  );
}
