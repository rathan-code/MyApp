import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  Avatar,
  Button,
  CardList,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  Icon,
  ListItem,
  Loading,
  Screen,
  Section,
  Text,
  Toggle,
  useColors,
} from "@/components/ui";
import { feeRows, loadAcademyCore, loadAcademyFees } from "@/lib/academy-data";
import { useApp } from "@/lib/app-state";
import { istNow } from "@/lib/attendance";
import { duePill } from "@/lib/fees";
import { formatRupees } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Payment, PaymentMethod } from "@/lib/types";
import { useLoad } from "@/lib/use-load";

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "other", label: "Other" },
];

/** The owner records cash or a direct UPI payment; the student gets a receipt */
export default function RecordPayment() {
  const params = useLocalSearchParams<{ student?: string; due?: string }>();
  const { academy } = useApp();
  const c = useColors();
  const [studentId, setStudentId] = useState<string | null>(
    params.student ?? null,
  );
  const [dueId, setDueId] = useState<string | null>(params.due ?? null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [date, setDate] = useState(istNow().date);
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState(true);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { data, loading, error } = useLoad(async () => {
    const [core, fees] = await Promise.all([
      loadAcademyCore(academy!.id),
      loadAcademyFees(academy!.id),
    ]);
    return { ...core, fees };
  });

  if (!academy)
    return <EmptyState icon="business-outline" title="No academy" />;
  if (loading) return <Loading />;

  const students = (data?.students ?? []).filter(
    (s) => s.status === "approved",
  );
  const student = students.find((s) => s.id === studentId);
  const open = data
    ? feeRows(data.fees, data.students).filter(
        (r) => r.due.student_id === studentId && r.balance > 0,
      )
    : [];

  function pickDue(id: string | null) {
    setDueId(id);
    const r = open.find((x) => x.due.id === id);
    if (r) setAmount(String(r.balance));
  }

  async function save() {
    const n = Number(amount.replace(/[^\d]/g, ""));
    if (!studentId) return setSaveError("Pick the student.");
    if (!n) return setSaveError("Enter the amount.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
      return setSaveError("Date should look like 2026-12-03.");
    setBusy(true);
    setSaveError(null);
    const { data: p, error } = await supabase.rpc("record_payment", {
      p_student_id: studentId,
      p_amount: n,
      p_method: method,
      p_paid_on: date,
      p_due_id: dueId ?? undefined,
      p_note: note.trim() || undefined,
      p_send_receipt: receipt,
    });
    setBusy(false);
    if (error) return setSaveError(errorMessage(error));
    router.replace(`/receipt/${(p as Payment).id}`);
  }

  if (!student) {
    const q = query.trim().toLowerCase();
    const shown = students.filter(
      (s) => !q || s.full_name.toLowerCase().includes(q),
    );
    return (
      <Screen>
        <ErrorBox message={error} />
        <Field
          label="Who paid?"
          placeholder="Search by name"
          icon="search"
          value={query}
          onChangeText={setQuery}
          autoFocus
        />
        <CardList>
          {shown.map((s) => {
            const due = data
              ? feeRows(data.fees, data.students).filter(
                  (r) => r.due.student_id === s.id && r.balance > 0,
                )
              : [];
            const total = due.reduce((n, r) => n + r.balance, 0);
            return (
              <ListItem
                key={s.id}
                left={<Avatar name={s.full_name} />}
                title={s.full_name}
                subtitle={s.batch?.name ?? undefined}
                right={
                  total ? (
                    <Text variant="label" color={c.coral}>
                      {formatRupees(total)}
                    </Text>
                  ) : undefined
                }
                onPress={() => {
                  setStudentId(s.id);
                  const first = due[0];
                  setDueId(first?.due.id ?? null);
                  setAmount(first ? String(first.balance) : "");
                }}
              />
            );
          })}
        </CardList>
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <Button
          title={`Save ${amount ? formatRupees(Number(amount) || 0) : "payment"}`}
          icon="checkmark"
          loading={busy}
          onPress={save}
        />
      }
    >
      <CardList>
        <ListItem
          left={<Avatar name={student.full_name} />}
          title={student.full_name}
          subtitle={student.batch?.name ?? undefined}
          right={
            params.student ? undefined : (
              <Text variant="small" color={c.accent}>
                Change
              </Text>
            )
          }
          onPress={params.student ? undefined : () => setStudentId(null)}
        />
      </CardList>

      <Section title="For which fee?">
        <CardList>
          {open.map((r) => {
            const pill = duePill(r);
            return (
              <ListItem
                key={r.due.id}
                left={
                  <Icon
                    name={
                      dueId === r.due.id
                        ? "radio-button-on"
                        : "radio-button-off"
                    }
                    color={dueId === r.due.id ? c.accent : c.textFaint}
                  />
                }
                title={`${r.due.title} · ${formatRupees(r.balance)}`}
                subtitle={pill.label}
                onPress={() => pickDue(r.due.id)}
              />
            );
          })}
          <ListItem
            left={
              <Icon
                name={dueId === null ? "radio-button-on" : "radio-button-off"}
                color={dueId === null ? c.accent : c.textFaint}
              />
            }
            title="Something else"
            subtitle="Advance, costume, event fee…"
            onPress={() => pickDue(null)}
          />
        </CardList>
      </Section>

      <Field
        label="Amount"
        prefix="₹"
        keyboardType="number-pad"
        value={amount}
        onChangeText={setAmount}
      />
      <View style={{ gap: 6 }}>
        <Text variant="caption">Paid by</Text>
        <Chips options={METHODS} value={method} onChange={setMethod} />
      </View>
      <Field
        label="Date"
        value={date}
        onChangeText={setDate}
        icon="calendar-outline"
        hint="YYYY-MM-DD"
      />
      <Field
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        maxLength={200}
        placeholder={dueId ? "" : "What is it for?"}
      />
      <CardList>
        <Toggle
          title="Send a receipt"
          subtitle="To the student and parents in the app"
          value={receipt}
          onChange={setReceipt}
        />
      </CardList>
      <ErrorBox message={saveError} />
    </Screen>
  );
}
