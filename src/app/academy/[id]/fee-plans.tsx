import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  Badge,
  Button,
  ButtonPair,
  Card,
  CardList,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  IconTile,
  ListItem,
  Loading,
  Notice,
  Row,
  Screen,
  Section,
  Text,
  Toggle,
} from "@/components/ui";
import { PLAN_KIND_LABEL, planSummary } from "@/lib/fees";
import { formatRupees } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Batch, FeePlan, FeePlanKind } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

const KINDS = (Object.keys(PLAN_KIND_LABEL) as FeePlanKind[]).map((k) => ({
  value: k,
  label: PLAN_KIND_LABEL[k],
}));

type Form = {
  id?: string;
  name: string;
  kind: FeePlanKind;
  amount: string;
  due: string;
  late: string;
  lateAfter: string;
  classes: string;
  valid: string;
  parts: string;
  active: boolean;
};
const EMPTY: Form = {
  name: "",
  kind: "monthly",
  amount: "",
  due: "5",
  late: "",
  lateAfter: "10",
  classes: "12",
  valid: "60",
  parts: "1",
  active: true,
};

export default function FeePlans() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const [plans, batches, students] = await Promise.all([
      supabase
        .from("fee_plans")
        .select("*")
        .eq("academy_id", id)
        .order("created_at")
        .returns<FeePlan[]>(),
      supabase
        .from("batches")
        .select("*")
        .eq("academy_id", id)
        .order("start_time")
        .returns<Batch[]>(),
      supabase
        .from("students")
        .select("fee_plan_id")
        .eq("academy_id", id)
        .eq("status", "approved"),
    ]);
    return {
      plans: must(plans),
      batches: must(batches),
      students: must(students) as { fee_plan_id: string | null }[],
    };
  });

  if (loading) return <Loading />;
  const set = (k: keyof Form) => (v: string | boolean) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  function edit(p: FeePlan) {
    setFormError(null);
    setForm({
      id: p.id,
      name: p.name,
      kind: p.kind,
      amount: String(p.amount),
      due: String(p.due_day),
      late: p.late_fee ? String(p.late_fee) : "",
      lateAfter: String(p.late_after_days),
      classes: String(p.classes ?? 12),
      valid: String(p.valid_days ?? 60),
      parts: String(p.installments),
      active: p.active,
    });
  }

  async function save() {
    if (!form) return;
    const n = (s: string) => Number(s.replace(/[^\d]/g, "") || "0");
    if (!form.name.trim())
      return setFormError("Give the plan a name, like “Monthly – Hip-hop”.");
    if (n(form.amount) <= 0) return setFormError("Enter the amount in rupees.");
    if (n(form.due) < 1 || n(form.due) > 28)
      return setFormError("Due day must be between 1 and 28.");
    const row = {
      academy_id: id,
      name: form.name.trim(),
      kind: form.kind,
      amount: n(form.amount),
      due_day: n(form.due),
      late_fee: n(form.late),
      late_after_days: Math.min(90, n(form.lateAfter)),
      classes: form.kind === "class_pack" ? Math.max(1, n(form.classes)) : null,
      valid_days:
        form.kind === "class_pack" ? Math.max(1, n(form.valid)) : null,
      installments:
        form.kind === "one_time" ? Math.min(12, Math.max(1, n(form.parts))) : 1,
      active: form.active,
    };
    setBusy(true);
    setFormError(null);
    const { error } = form.id
      ? await supabase.from("fee_plans").update(row).eq("id", form.id)
      : await supabase.from("fee_plans").insert(row);
    setBusy(false);
    if (error) return setFormError(errorMessage(error));
    setForm(null);
    reload();
  }

  const plans = data?.plans ?? [];
  const batchFees = (data?.batches ?? []).filter((b) => b.monthly_fee > 0);

  if (form) {
    return (
      <Screen
        footer={
          <ButtonPair>
            <Button
              kind="outline"
              title="Cancel"
              onPress={() => setForm(null)}
            />
            <Button
              title={form.id ? "Save plan" : "Add plan"}
              icon="checkmark"
              loading={busy}
              onPress={save}
            />
          </ButtonPair>
        }
      >
        <Field
          label="Plan name"
          placeholder="Monthly – Hip-hop"
          value={form.name}
          onChangeText={set("name")}
          maxLength={60}
        />
        <View style={{ gap: 6 }}>
          <Text variant="caption">Type</Text>
          <Chips options={KINDS} value={form.kind} onChange={set("kind")} />
        </View>
        <Field
          label={form.kind === "one_time" ? "Total amount (₹)" : "Amount (₹)"}
          prefix="₹"
          keyboardType="number-pad"
          value={form.amount}
          onChangeText={set("amount")}
        />
        {form.kind === "class_pack" ? (
          <Row style={{ gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Classes"
                keyboardType="number-pad"
                value={form.classes}
                onChangeText={set("classes")}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Valid for (days)"
                keyboardType="number-pad"
                value={form.valid}
                onChangeText={set("valid")}
              />
            </View>
          </Row>
        ) : null}
        {form.kind === "one_time" ? (
          <Field
            label="Pay in parts"
            keyboardType="number-pad"
            value={form.parts}
            onChangeText={set("parts")}
            hint="1 = one payment. Up to 12 monthly parts."
          />
        ) : null}
        <Field
          label="Due on day"
          keyboardType="number-pad"
          value={form.due}
          onChangeText={set("due")}
          hint="Of the month (1–28)"
        />
        <Row style={{ gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Late fee (₹, optional)"
              prefix="₹"
              keyboardType="number-pad"
              value={form.late}
              onChangeText={set("late")}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="After (days late)"
              keyboardType="number-pad"
              value={form.lateAfter}
              onChangeText={set("lateAfter")}
            />
          </View>
        </Row>
        {form.id ? (
          <CardList>
            <Toggle
              title="Plan is in use"
              subtitle="Turn off to stop new dues from this plan"
              value={form.active}
              onChange={set("active")}
            />
          </CardList>
        ) : null}
        <Notice tone="neutral" icon="information-circle-outline">
          <Text variant="small" muted>
            {form.amount
              ? planSummary({
                  kind: form.kind,
                  amount: Number(form.amount) || 0,
                  due_day: Number(form.due) || 5,
                  late_fee: Number(form.late) || 0,
                  late_after_days: Number(form.lateAfter) || 0,
                  classes: Number(form.classes) || null,
                  valid_days: Number(form.valid) || null,
                  installments: Number(form.parts) || 1,
                })
              : "Pick a plan on each student’s page. Students without a plan pay their batch’s monthly fee."}
          </Text>
        </Notice>
        <ErrorBox message={formError} />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <Button
          title="Add fee plan"
          icon="add"
          onPress={() => setForm({ ...EMPTY })}
        />
      }
    >
      <ErrorBox message={error} />
      {plans.length === 0 ? (
        <EmptyState
          icon="pricetags-outline"
          title="No fee plans yet"
          text="Monthly, quarterly, class packs or a one-time fee (in parts if you like). Pick a plan on each student’s page."
        />
      ) : (
        <CardList>
          {plans.map((p) => {
            const n = data!.students.filter(
              (s) => s.fee_plan_id === p.id,
            ).length;
            return (
              <ListItem
                key={p.id}
                left={
                  <IconTile
                    name="pricetag-outline"
                    tone={p.active ? "accent" : "neutral"}
                  />
                }
                title={`${p.name} · ${formatRupees(p.amount)}`}
                subtitle={planSummary(p)}
                right={
                  p.active ? (
                    <Badge label={`${n} ${n === 1 ? "student" : "students"}`} />
                  ) : (
                    <Badge label="Off" />
                  )
                }
                chevron
                onPress={() => edit(p)}
              />
            );
          })}
        </CardList>
      )}
      {batchFees.length > 0 && (
        <Section title="Batch monthly fees (for students without a plan)">
          <Card soft>
            {batchFees.map((b) => (
              <Text key={b.id} variant="small">
                {`${b.name}: ${formatRupees(b.monthly_fee)} a month`}
              </Text>
            ))}
          </Card>
        </Section>
      )}
    </Screen>
  );
}
