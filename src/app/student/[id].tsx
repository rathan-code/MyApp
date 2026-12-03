import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { AttendanceCalendar } from "@/components/attendance-calendar";
import {
  Avatar,
  Badge,
  Button,
  ButtonPair,
  Card,
  CardList,
  Chips,
  ErrorBox,
  Field,
  IconButton,
  ListItem,
  Loading,
  Row,
  Screen,
  Section,
  Segmented,
  Stat,
  StatGrid,
  Text,
  useColors,
} from "@/components/ui";
import {
  STUDENT_FIELDS,
  contactPhone,
  reminderText,
  type AcademyStudent,
} from "@/lib/academy-data";
import { useApp } from "@/lib/app-state";
import {
  addDays,
  attendancePercent,
  formatClock,
  formatDate,
  istNow,
} from "@/lib/attendance";
import {
  METHOD_LABEL,
  dueInfo,
  duePill,
  planSummary,
  shortDate,
} from "@/lib/fees";
import { formatPhone, formatRupees, normalizeIndianPhone } from "@/lib/format";
import { callPhone, openWhatsApp } from "@/lib/links";
import { streak } from "@/lib/student-data";
import { errorMessage, supabase } from "@/lib/supabase";
import type {
  Academy,
  Attendance,
  Batch,
  ClassSession,
  Due,
  FeePlan,
  Leave,
  Payment,
  StudentNote,
} from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

type Tab = "overview" | "fees" | "attendance" | "notes";

/** One student: for the academy (fees, notes, contact, edit) or for a parent (attendance, fees, notes) */
export default function StudentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { team } = useApp();
  const c = useColors();
  const [tab, setTab] = useState<Tab>("overview");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<null | {
    name: string;
    batch: string;
    level: string;
    dob: string;
  }>(null);
  const [parent, setParent] = useState<null | { name: string; phone: string }>(
    null,
  );

  const { data, loading, error, reload } = useLoad(async () => {
    const s = must(
      await supabase
        .from("students")
        .select(STUDENT_FIELDS)
        .eq("id", id)
        .single<AcademyStudent>(),
    );
    const since = addDays(istNow().date, -400);
    const [
      academy,
      batches,
      plans,
      dues,
      payments,
      attendance,
      leaves,
      sessions,
      notes,
    ] = await Promise.all([
      supabase
        .from("academies")
        .select("*")
        .eq("id", s.academy_id)
        .single<Academy>(),
      supabase
        .from("batches")
        .select("*")
        .eq("academy_id", s.academy_id)
        .order("start_time")
        .returns<Batch[]>(),
      supabase
        .from("fee_plans")
        .select("*")
        .eq("academy_id", s.academy_id)
        .eq("active", true)
        .returns<FeePlan[]>(),
      supabase
        .from("dues")
        .select("*")
        .eq("student_id", id)
        .order("due_date", { ascending: false })
        .returns<Due[]>(),
      supabase
        .from("payments")
        .select("*")
        .eq("student_id", id)
        .order("created_at", { ascending: false })
        .returns<Payment[]>(),
      supabase
        .from("attendance")
        .select("*")
        .eq("student_id", id)
        .gte("class_date", since)
        .order("class_date", { ascending: false })
        .returns<Attendance[]>(),
      supabase
        .from("leaves")
        .select("*")
        .eq("student_id", id)
        .gte("leave_date", since)
        .returns<Leave[]>(),
      s.batch_id
        ? supabase
            .from("class_sessions")
            .select("*")
            .eq("batch_id", s.batch_id)
            .gte("class_date", since)
            .returns<ClassSession[]>()
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("student_notes")
        .select("*")
        .eq("student_id", id)
        .order("created_at", { ascending: false })
        .returns<StudentNote[]>(),
    ]);
    return {
      s,
      academy: must(academy),
      batches: must(batches),
      plans: must(plans),
      dues: must(dues),
      payments: must(payments),
      attendance: must(attendance),
      leaves: must(leaves),
      sessions: must(sessions) as ClassSession[],
      notes: must(notes),
    };
  });

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );

  const { s, academy } = data;
  const me = team.find((a) => a.id === s.academy_id);
  const isTeam = !!me;
  const isOwner = !!me?.isOwner;
  const today = istNow().date;
  const infos = data.dues.map((d) => dueInfo(d, data.payments, today));
  const open = infos.filter((d) => d.balance > 0);
  const owed = open.reduce((n, d) => n + d.balance, 0);
  const pct = attendancePercent(data.attendance.map((a) => a.status));
  const phone = contactPhone(s);
  const batch = data.batches.find((b) => b.id === s.batch_id) ?? null;
  const plan = data.plans.find((p) => p.id === s.fee_plan_id) ?? null;

  async function run(
    key: string,
    fn: () => PromiseLike<{ error: unknown }>,
    after?: () => void,
  ) {
    setBusy(key);
    setActionError(null);
    const { error } = await fn();
    setBusy(null);
    if (error) return setActionError(errorMessage(error));
    after?.();
    reload();
  }

  const header = (
    <Card>
      <Row style={{ alignItems: "center", gap: 12 }}>
        <Avatar name={s.full_name} size={52} />
        <View style={{ flex: 1 }}>
          <Text variant="heading">{s.full_name}</Text>
          <Text variant="small" muted>
            {[
              batch?.name ?? "No batch",
              s.level,
              s.status === "pending" ? "Waiting for approval" : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
        {isTeam && phone ? (
          <Row style={{ gap: 4 }}>
            <IconButton
              icon="logo-whatsapp"
              label="WhatsApp"
              color={c.whatsapp}
              filled
              onPress={() =>
                openWhatsApp(`Hi ${s.full_name.split(" ")[0]}, `, phone)
              }
            />
            <IconButton
              icon="call-outline"
              label="Call"
              filled
              onPress={() => callPhone(phone)}
            />
          </Row>
        ) : null}
      </Row>
    </Card>
  );

  const calendar = batch ? (
    <Card>
      <AttendanceCalendar
        data={{
          classDays: batch.days,
          records: data.attendance,
          cancelledDates: data.sessions
            .filter((x) => x.cancelled)
            .map((x) => x.class_date),
          leaveDates: data.leaves.map((l) => l.leave_date),
          since: s.decided_at?.slice(0, 10),
        }}
      />
    </Card>
  ) : (
    <Card soft>
      <Text variant="small" muted>
        Not in a batch yet.
      </Text>
    </Card>
  );

  const feeList = (
    <CardList>
      {infos.length === 0 ? (
        <ListItem
          title="No fees yet"
          subtitle={
            isOwner
              ? "Pick a fee plan, or set a monthly fee on the batch."
              : undefined
          }
        />
      ) : (
        infos.slice(0, 24).map((d) => {
          const pill = duePill(d);
          return (
            <ListItem
              key={d.due.id}
              title={`${d.due.title} · ${formatRupees(d.due.amount + d.lateFee)}`}
              subtitle={
                <Row style={{ gap: 6, marginTop: 2 }}>
                  <Badge {...pill} />
                  {d.paid > 0 && d.balance > 0 ? (
                    <Badge
                      tone="success"
                      label={`${formatRupees(d.paid)} paid`}
                    />
                  ) : null}
                </Row>
              }
              right={
                isOwner && (d.balance > 0 || d.state === "waived") ? (
                  <Button
                    small
                    kind="ghost"
                    title={d.state === "waived" ? "Undo waive" : "Waive"}
                    loading={busy === d.due.id}
                    onPress={() =>
                      run(d.due.id, () =>
                        supabase.rpc("waive_due", {
                          p_due_id: d.due.id,
                          p_waived: d.state !== "waived",
                        }),
                      )
                    }
                  />
                ) : undefined
              }
            />
          );
        })
      )}
    </CardList>
  );

  const payList =
    data.payments.length > 0 ? (
      <Section title="Payments">
        <CardList>
          {data.payments.map((p) => (
            <ListItem
              key={p.id}
              title={`${formatRupees(p.amount)} · ${METHOD_LABEL[p.method]}`}
              subtitle={`${shortDate(p.paid_on)}${p.receipt_no ? ` · ${p.receipt_no}` : ""}`}
              right={
                p.status === "confirmed" ? (
                  <Badge tone="success" label="Receipt" />
                ) : p.status === "pending" ? (
                  <Badge tone="info" label="To confirm" />
                ) : (
                  <Badge tone="danger" label="Rejected" />
                )
              }
              onPress={
                p.status === "confirmed"
                  ? () => router.push(`/receipt/${p.id}`)
                  : undefined
              }
            />
          ))}
        </CardList>
      </Section>
    ) : null;

  const noteList = data.notes.map((n) => (
    <Card key={n.id} soft>
      <Text variant="small">{n.body}</Text>
      <Text variant="small" muted style={{ marginTop: 4 }}>
        {`${n.author_name ?? "Teacher"} · ${shortDate(n.created_at.slice(0, 10))}, ${formatClock(n.created_at)}`}
      </Text>
    </Card>
  ));

  /* ----- Parent / student view ----- */
  if (!isTeam) {
    return (
      <Screen>
        <Stack.Screen options={{ title: s.full_name.split(" ")[0] }} />
        <ErrorBox message={error} />
        {header}
        <StatGrid>
          <Stat label="Attendance" value={pct == null ? "–" : `${pct}%`} />
          <Stat
            label="Due now"
            value={owed ? formatRupees(owed) : "Nothing"}
            tone={owed ? "coral" : "success"}
            onPress={owed ? () => router.push("/pay") : undefined}
          />
        </StatGrid>
        {calendar}
        <Section title="Fees">{feeList}</Section>
        {noteList.length > 0 && (
          <Section title="Notes from the academy">{noteList}</Section>
        )}
        <Text variant="small" muted center>
          {academy.name}
        </Text>
      </Screen>
    );
  }

  /* ----- Academy view ----- */
  return (
    <Screen>
      <Stack.Screen options={{ title: s.full_name.split(" ")[0] }} />
      <ErrorBox message={error ?? actionError} />
      {header}
      <Segmented
        options={[
          { value: "overview", label: "Overview" },
          { value: "fees", label: "Fees", badge: open.length || undefined },
          { value: "attendance", label: "Classes" },
          { value: "notes", label: "Notes" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "overview" && (
        <>
          <StatGrid>
            <Stat
              label="Due now"
              value={owed ? formatRupees(owed) : "Nothing"}
              tone={
                open.some((d) => d.state === "overdue")
                  ? "danger"
                  : owed
                    ? "coral"
                    : "success"
              }
              onPress={() => setTab("fees")}
            />
            <Stat
              label="Attendance"
              value={pct == null ? "–" : `${pct}%`}
              sub={`streak ${streak(data.attendance)}`}
              onPress={() => setTab("attendance")}
            />
          </StatGrid>
          {editing ? (
            <Card>
              <View style={{ gap: 10 }}>
                <Field
                  label="Name"
                  value={editing.name}
                  onChangeText={(v) => setEditing({ ...editing, name: v })}
                  maxLength={80}
                />
                <Text variant="caption">Batch</Text>
                <Chips
                  options={[
                    { value: "", label: "No batch" },
                    ...data.batches.map((b) => ({
                      value: b.id,
                      label: b.name,
                    })),
                  ]}
                  value={editing.batch}
                  onChange={(v) => setEditing({ ...editing, batch: v })}
                />
                <Field
                  label="Level (optional)"
                  placeholder="Beginner, Grade 2…"
                  value={editing.level}
                  onChangeText={(v) => setEditing({ ...editing, level: v })}
                  maxLength={40}
                />
                <Field
                  label="Date of birth (optional)"
                  placeholder="2015-06-21"
                  value={editing.dob}
                  onChangeText={(v) => setEditing({ ...editing, dob: v })}
                />
                <ButtonPair>
                  <Button
                    kind="outline"
                    title="Cancel"
                    onPress={() => setEditing(null)}
                  />
                  <Button
                    title="Save"
                    loading={busy === "edit"}
                    onPress={() => {
                      if (
                        editing.dob &&
                        !/^\d{4}-\d{2}-\d{2}$/.test(editing.dob)
                      )
                        return setActionError(
                          "Date of birth should look like 2015-06-21.",
                        );
                      run(
                        "edit",
                        () =>
                          supabase.rpc("update_student", {
                            p_student_id: s.id,
                            p_name: editing.name.trim(),
                            p_batch_id: editing.batch || null,
                            p_level: editing.level.trim() || null,
                            p_date_of_birth: editing.dob || null,
                          }),
                        () => setEditing(null),
                      );
                    }}
                  />
                </ButtonPair>
              </View>
            </Card>
          ) : (
            <Section
              title="Details"
              action={
                isOwner ? (
                  <Button
                    small
                    kind="soft"
                    icon="create-outline"
                    title="Edit"
                    onPress={() =>
                      setEditing({
                        name: s.full_name,
                        batch: s.batch_id ?? "",
                        level: s.level ?? "",
                        dob: s.date_of_birth ?? "",
                      })
                    }
                  />
                ) : undefined
              }
            >
              <CardList>
                <ListItem
                  title="Phone"
                  subtitle={
                    s.user?.phone || s.phone
                      ? formatPhone(s.user?.phone ?? s.phone)
                      : "Not added"
                  }
                />
                <ListItem
                  title="Batch"
                  subtitle={batch ? `${batch.name}` : "No batch"}
                />
                {s.date_of_birth ? (
                  <ListItem
                    title="Date of birth"
                    subtitle={formatDate(s.date_of_birth)}
                  />
                ) : null}
                <ListItem
                  title="Joined"
                  subtitle={
                    s.decided_at
                      ? formatDate(s.decided_at.slice(0, 10))
                      : "Not approved yet"
                  }
                />
                <ListItem
                  title="Fee plan"
                  subtitle={
                    plan
                      ? `${plan.name} · ${formatRupees(plan.amount)}`
                      : batch?.monthly_fee
                        ? `Batch fee · ${formatRupees(batch.monthly_fee)}/month`
                        : "None"
                  }
                />
              </CardList>
            </Section>
          )}
          <Section title="Parents">
            <CardList>
              {s.guardians.map((g) => (
                <ListItem
                  key={g.id}
                  left={<Avatar name={g.full_name ?? "Parent"} size={30} />}
                  title={g.full_name ?? "Parent"}
                  subtitle={formatPhone(g.phone)}
                  right={
                    <Row style={{ gap: 4, alignItems: "center" }}>
                      {g.user_id ? (
                        <Badge tone="success" label="On app" />
                      ) : (
                        <Badge label="Invited" />
                      )}
                      <IconButton
                        icon="logo-whatsapp"
                        label="WhatsApp parent"
                        color={c.whatsapp}
                        onPress={() =>
                          openWhatsApp(
                            `Hi ${g.full_name?.split(" ")[0] ?? ""}, `,
                            g.phone,
                          )
                        }
                      />
                    </Row>
                  }
                />
              ))}
              {parent ? (
                <View style={{ gap: 10, paddingVertical: 12 }}>
                  <Field
                    label="Parent name"
                    value={parent.name}
                    onChangeText={(v) => setParent({ ...parent, name: v })}
                    maxLength={80}
                  />
                  <Field
                    label="Parent mobile"
                    prefix="+91"
                    keyboardType="phone-pad"
                    value={parent.phone}
                    onChangeText={(v) => setParent({ ...parent, phone: v })}
                  />
                  <ButtonPair>
                    <Button
                      kind="outline"
                      title="Cancel"
                      onPress={() => setParent(null)}
                    />
                    <Button
                      title="Add parent"
                      loading={busy === "parent"}
                      onPress={() => {
                        const ph = normalizeIndianPhone(parent.phone);
                        if (!ph)
                          return setActionError(
                            "Enter a 10-digit mobile number.",
                          );
                        run(
                          "parent",
                          () =>
                            supabase.rpc("invite_guardian", {
                              p_student_id: s.id,
                              p_name: parent.name.trim() || "Parent",
                              p_phone: ph,
                            }),
                          () => setParent(null),
                        );
                      }}
                    />
                  </ButtonPair>
                </View>
              ) : (
                <ListItem
                  title="Add a parent"
                  left={
                    <IconButton
                      icon="person-add-outline"
                      label="Add parent"
                      onPress={() => setParent({ name: "", phone: "" })}
                    />
                  }
                  onPress={() => setParent({ name: "", phone: "" })}
                />
              )}
            </CardList>
          </Section>
        </>
      )}

      {tab === "fees" && (
        <>
          {open.length > 0 && (
            <Card tone="coral">
              <Text variant="small" muted>
                Due now
              </Text>
              <Text variant="amount">{formatRupees(owed)}</Text>
              <Row style={{ gap: 8, marginTop: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    kind="whatsapp"
                    icon="logo-whatsapp"
                    title="Remind"
                    onPress={async () => {
                      const d = open[0]!;
                      await supabase.rpc("remind_dues", {
                        p_due_ids: [d.due.id],
                        p_channel: "whatsapp",
                      });
                      await openWhatsApp(
                        reminderText(academy, {
                          ...d,
                          student: s,
                          reminders: 0,
                          lastReminder: null,
                        }),
                        phone,
                      );
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    icon="cash-outline"
                    title="Record"
                    onPress={() =>
                      router.push({
                        pathname: "/record-payment",
                        params: { student: s.id, due: open[0]!.due.id },
                      })
                    }
                  />
                </View>
              </Row>
            </Card>
          )}
          {open.length === 0 && (
            <Button
              icon="cash-outline"
              kind="outline"
              title="Record a payment"
              onPress={() =>
                router.push({
                  pathname: "/record-payment",
                  params: { student: s.id },
                })
              }
            />
          )}
          {isOwner && (
            <Section title="Fee plan">
              <Chips
                options={[
                  {
                    value: "",
                    label: batch?.monthly_fee
                      ? `Batch fee ${formatRupees(batch.monthly_fee)}`
                      : "No plan",
                  },
                  ...data.plans.map((p) => ({
                    value: p.id,
                    label: `${p.name} ${formatRupees(p.amount)}`,
                  })),
                ]}
                value={s.fee_plan_id ?? ""}
                onChange={(v) =>
                  run("plan", () =>
                    supabase.rpc("assign_fee_plan", {
                      p_student_id: s.id,
                      p_plan_id: v || null,
                    }),
                  )
                }
              />
              {plan ? (
                <Text variant="small" muted>
                  {planSummary(plan)}
                </Text>
              ) : null}
            </Section>
          )}
          <Section title="Fees">{feeList}</Section>
          {payList}
        </>
      )}

      {tab === "attendance" && calendar}

      {tab === "notes" && (
        <>
          <Card>
            <View style={{ gap: 8 }}>
              <Field
                label={`Note to ${s.full_name.split(" ")[0]}${s.guardians.length ? " and parents" : ""}`}
                placeholder="Great progress on turns this week!"
                value={note}
                onChangeText={setNote}
                multiline
                maxLength={1000}
                style={{ minHeight: 70, paddingTop: 10 }}
              />
              <Button
                small
                icon="paper-plane-outline"
                title="Send note"
                disabled={!note.trim()}
                loading={busy === "note"}
                onPress={() =>
                  run(
                    "note",
                    () =>
                      supabase.rpc("add_student_note", {
                        p_student_id: s.id,
                        p_body: note.trim(),
                      }),
                    () => setNote(""),
                  )
                }
              />
            </View>
          </Card>
          {noteList.length ? (
            noteList
          ) : (
            <Text variant="small" muted center>
              No notes yet. They get an alert for each one.
            </Text>
          )}
        </>
      )}
    </Screen>
  );
}
