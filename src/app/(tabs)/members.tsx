import { router, Tabs } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { NeedAcademy, type FeeState } from "@/components/owner/need-academy";
import {
  Avatar,
  Badge,
  Button,
  CardList,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  ListItem,
  Loading,
  Screen,
  Segmented,
  Text,
  type Tone,
} from "@/components/ui";
import {
  feeRows,
  loadAcademyCore,
  loadAcademyFees,
  studentLine,
} from "@/lib/academy-data";
import { useApp } from "@/lib/app-state";
import { formatRupees, formatDays, formatTime } from "@/lib/format";
import { useLoad } from "@/lib/use-load";

type Filter = "all" | "paid" | "pending" | "overdue";

const PILL: Record<FeeState, { label: string; tone: Tone }> = {
  paid: { label: "Paid", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  overdue: { label: "Overdue", tone: "danger" },
  none: { label: "No fee", tone: "neutral" },
};

export default function Members() {
  const { academy } = useApp();
  if (!academy) return <NeedAcademy />;
  return <MembersFor academyId={academy.id} key={academy.id} />;
}

function MembersFor({ academyId }: { academyId: string }) {
  const [tab, setTab] = useState<"members" | "batches">("members");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const { data, loading, error } = useLoad(async () => {
    const [core, fees] = await Promise.all([
      loadAcademyCore(academyId),
      loadAcademyFees(academyId),
    ]);
    return { ...core, fees };
  });

  const header = (
    <Tabs.Screen
      options={{
        headerRight: () => (
          <View style={{ paddingRight: 12 }}>
            <Button
              small
              icon="add"
              title={tab === "members" ? "Add" : "Batch"}
              onPress={() =>
                router.push(
                  tab === "members"
                    ? `/academy/${academyId}/invite`
                    : `/academy/${academyId}/batch-new`,
                )
              }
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

  const rows = feeRows(data.fees, data.students);
  const stateOf = (id: string): FeeState => {
    const mine = rows.filter(
      (r) => r.due.student_id === id && r.state !== "waived",
    );
    if (!mine.length) return "none";
    if (mine.some((r) => r.state === "overdue")) return "overdue";
    if (mine.some((r) => r.balance > 0 && r.state === "due")) return "pending";
    return "paid";
  };
  const pending = data.students.filter((s) => s.status === "pending");
  const active = data.students.filter((s) => s.status === "approved");
  const q = query.trim().toLowerCase();
  const shown = active
    .map((s) => ({ s, state: stateOf(s.id) }))
    .filter(
      ({ s }) =>
        !q ||
        s.full_name.toLowerCase().includes(q) ||
        (s.batch?.name ?? "").toLowerCase().includes(q),
    )
    .filter(({ state }) => filter === "all" || state === filter);

  return (
    <Screen>
      {header}
      <ErrorBox message={error} />
      <Segmented
        options={[
          { value: "members", label: `Members · ${active.length}` },
          { value: "batches", label: `Batches · ${data.batches.length}` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "members" ? (
        <>
          {pending.length > 0 && (
            <CardList>
              <ListItem
                left={<Avatar name="?" tone="warning" />}
                title={`${pending.length} waiting to join`}
                subtitle={pending.map((s) => s.full_name).join(", ")}
                right={
                  <Button
                    small
                    title="Review"
                    onPress={() => router.push(`/academy/${academyId}/invite`)}
                  />
                }
              />
            </CardList>
          )}
          <Field
            label="Search"
            placeholder="Name or batch"
            icon="search"
            value={query}
            onChangeText={setQuery}
          />
          <Chips
            options={[
              { value: "all", label: "All" },
              { value: "paid", label: "Paid" },
              { value: "pending", label: "Pending" },
              { value: "overdue", label: "Overdue" },
            ]}
            value={filter}
            onChange={setFilter}
          />
          {active.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title="No students yet"
              text="Share your academy code, or add students yourself."
              action={
                <Button
                  title="Add students"
                  icon="person-add"
                  onPress={() => router.push(`/academy/${academyId}/invite`)}
                />
              }
            />
          ) : shown.length === 0 ? (
            <Text muted center>
              Nobody matches.
            </Text>
          ) : (
            <CardList>
              {shown.map(({ s, state }) => (
                <ListItem
                  key={s.id}
                  left={<Avatar name={s.full_name} />}
                  title={s.full_name}
                  subtitle={studentLine(s)}
                  right={<Badge {...PILL[state]} />}
                  onPress={() => router.push(`/student/${s.id}`)}
                />
              ))}
            </CardList>
          )}
        </>
      ) : data.batches.length === 0 ? (
        <EmptyState
          icon="time-outline"
          title="No batches yet"
          text="A batch is a class group with fixed days and time, like “Hip-hop beginners, Mon/Wed/Fri 6 PM”."
          action={
            <Button
              title="Add batch"
              icon="add"
              onPress={() => router.push(`/academy/${academyId}/batch-new`)}
            />
          }
        />
      ) : (
        <CardList>
          {data.batches.map((b) => {
            const n = active.filter((s) => s.batch_id === b.id).length;
            return (
              <ListItem
                key={b.id}
                left={
                  <View style={{ width: 54 }}>
                    <Text variant="label" style={{ fontSize: 12 }}>
                      {formatTime(b.start_time).toUpperCase()}
                    </Text>
                  </View>
                }
                title={b.name}
                subtitle={[
                  formatDays(b.days),
                  b.trainer_name,
                  b.monthly_fee ? `${formatRupees(b.monthly_fee)}/mo` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                right={
                  <Badge
                    tone="accent"
                    label={`${n} ${n === 1 ? "student" : "students"}`}
                  />
                }
                onPress={() => router.push(`/batch/${b.id}`)}
              />
            );
          })}
        </CardList>
      )}
    </Screen>
  );
}
