import { router, Stack, useLocalSearchParams } from "expo-router";

import {
  Avatar,
  Badge,
  Button,
  ButtonPair,
  Card,
  CardList,
  EmptyState,
  ErrorBox,
  ListItem,
  Loading,
  Row,
  Screen,
  Section,
  Stat,
  StatGrid,
  Text,
} from "@/components/ui";
import { STUDENT_FIELDS, type AcademyStudent } from "@/lib/academy-data";
import {
  STATUS_LABEL,
  STATUS_TONE,
  addDays,
  attendancePercent,
  istNow,
} from "@/lib/attendance";
import { formatDays, formatRupees, formatTime } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { Attendance, Batch } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

/** One batch: schedule, students and how attendance is going */
export default function BatchDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error } = useLoad(async () => {
    const batch = must(
      await supabase
        .from("batches")
        .select("*")
        .eq("id", id)
        .single<Batch & { academy_id: string }>(),
    );
    const since = addDays(istNow().date, -30);
    const [students, attendance] = await Promise.all([
      supabase
        .from("students")
        .select(STUDENT_FIELDS)
        .eq("batch_id", id)
        .eq("status", "approved")
        .order("full_name")
        .returns<AcademyStudent[]>(),
      supabase
        .from("attendance")
        .select("*")
        .eq("batch_id", id)
        .gte("class_date", since)
        .returns<Attendance[]>(),
    ]);
    return { batch, students: must(students), attendance: must(attendance) };
  });

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );
  const { batch, students, attendance } = data;
  const today = istNow().date;
  const pct = attendancePercent(attendance.map((a) => a.status));

  return (
    <Screen
      footer={
        <ButtonPair>
          <Button
            kind="outline"
            icon="create-outline"
            title="Edit batch"
            onPress={() =>
              router.push({
                pathname: "/academy/[id]/batch-new",
                params: { id: batch.academy_id, batch: batch.id },
              })
            }
          />
          <Button
            icon="checkmark-done-outline"
            title="Attendance"
            onPress={() =>
              router.push({
                pathname: "/attendance",
                params: { batch: batch.id },
              })
            }
          />
        </ButtonPair>
      }
    >
      <Stack.Screen options={{ title: batch.name }} />
      <Card soft>
        <Text variant="heading">{batch.name}</Text>
        <Text variant="small" muted>
          {`${formatDays(batch.days)} · ${formatTime(batch.start_time)}–${formatTime(batch.end_time)}`}
        </Text>
        {batch.trainer_name ? (
          <Text variant="small" muted>
            {`Trainer: ${batch.trainer_name}`}
          </Text>
        ) : null}
      </Card>
      <StatGrid>
        <Stat label="Students" value={students.length} />
        <Stat
          label="Attendance, last 30 days"
          value={pct == null ? "–" : `${pct}%`}
          tone={pct != null && pct < 75 ? "warning" : undefined}
        />
        <Stat
          label="Monthly fee"
          value={batch.monthly_fee ? formatRupees(batch.monthly_fee) : "–"}
          sub={batch.monthly_fee ? "unless on a plan" : "set by fee plans"}
        />
      </StatGrid>
      <Section title="Students">
        {students.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="Nobody in this batch yet"
            text="Add students from the Members tab, or let them join with your code."
          />
        ) : (
          <CardList>
            {students.map((s) => {
              const a = attendance.find(
                (x) => x.student_id === s.id && x.class_date === today,
              );
              const mine = attendance.filter((x) => x.student_id === s.id);
              const p = attendancePercent(mine.map((x) => x.status));
              return (
                <ListItem
                  key={s.id}
                  left={<Avatar name={s.full_name} />}
                  title={s.full_name}
                  subtitle={
                    p == null ? "No classes yet" : `${p}% in the last 30 days`
                  }
                  right={
                    a ? (
                      <Row>
                        <Badge
                          tone={STATUS_TONE[a.status]}
                          label={`Today: ${STATUS_LABEL[a.status]}`}
                        />
                      </Row>
                    ) : undefined
                  }
                  chevron
                  onPress={() => router.push(`/student/${s.id}`)}
                />
              );
            })}
          </CardList>
        )}
      </Section>
    </Screen>
  );
}
