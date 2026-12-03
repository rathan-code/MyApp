import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Platform, View } from "react-native";

import {
  Button,
  Chip,
  ErrorBox,
  Field,
  LinkButton,
  Row,
  Screen,
  Text,
  useColors,
} from "@/components/ui";
import { DAY_NAMES, formatTime, parseTime } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Batch } from "@/lib/types";

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first

/** Add a batch, or edit one (?batch=<id>) */
export default function BatchForm() {
  const { id, batch: batchId } = useLocalSearchParams<{
    id: string;
    batch?: string;
  }>();
  const c = useColors();
  const [name, setName] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [fee, setFee] = useState("");
  const [trainer, setTrainer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!batchId) return;
    supabase
      .from("batches")
      .select("*")
      .eq("id", batchId)
      .single<Batch>()
      .then(({ data }) => {
        if (!data) return;
        setName(data.name);
        setDays(data.days);
        setStart(formatTime(data.start_time));
        setEnd(formatTime(data.end_time));
        setFee(data.monthly_fee ? String(data.monthly_fee) : "");
        setTrainer(data.trainer_name ?? "");
      });
  }, [batchId]);

  function toggle(d: number) {
    setDays((cur) =>
      cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d],
    );
  }

  async function save() {
    const startTime = parseTime(start);
    const endTime = parseTime(end);
    const feeNumber = Number(fee.replace(/[,\s₹]/g, "") || "0");
    if (!name.trim())
      return setError('Give the batch a name, like "Hip-hop beginners".');
    if (days.length === 0) return setError("Pick at least one day.");
    if (!startTime)
      return setError("Start time looks wrong. Try 6:00 pm or 18:00.");
    if (!endTime)
      return setError("End time looks wrong. Try 7:00 pm or 19:00.");
    if (endTime <= startTime)
      return setError("End time must be after the start time.");
    if (!Number.isInteger(feeNumber) || feeNumber < 0)
      return setError("Enter the monthly fee in whole rupees.");

    setBusy(true);
    setError(null);
    const row = {
      name: name.trim(),
      days,
      start_time: startTime,
      end_time: endTime,
      monthly_fee: feeNumber,
      trainer_name: trainer.trim() || null,
    };
    const { error } = batchId
      ? await supabase.from("batches").update(row).eq("id", batchId)
      : await supabase.from("batches").insert({ ...row, academy_id: id });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    router.back();
  }

  async function remove() {
    const go = async () => {
      const { error } = await supabase
        .from("batches")
        .delete()
        .eq("id", batchId!);
      if (error) return setError(errorMessage(error));
      router.dismissTo("/members");
    };
    if (Platform.OS === "web") {
      if (
        window.confirm(
          "Delete this batch? Students in it stay in your academy without a batch.",
        )
      )
        go();
    } else {
      Alert.alert(
        "Delete batch?",
        "Students in it stay in your academy without a batch.",
        [
          { text: "Keep", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: go },
        ],
      );
    }
  }

  return (
    <Screen
      footer={
        <Button
          title={batchId ? "Save changes" : "Save batch"}
          icon="checkmark"
          onPress={save}
          loading={busy}
        />
      }
    >
      <Stack.Screen options={{ title: batchId ? "Edit batch" : "New batch" }} />
      <Field
        label="Batch name"
        placeholder="Hip-hop beginners"
        value={name}
        onChangeText={setName}
        icon="pricetag-outline"
        maxLength={60}
      />
      <View style={{ gap: 6 }}>
        <Text variant="caption">Days</Text>
        <Row style={{ flexWrap: "wrap", gap: 6 }}>
          {WEEK.map((d) => (
            <Chip
              key={d}
              label={DAY_NAMES[d]}
              selected={days.includes(d)}
              onPress={() => toggle(d)}
            />
          ))}
        </Row>
      </View>
      <Row style={{ alignItems: "flex-start", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Starts at"
            placeholder="6:00 pm"
            value={start}
            onChangeText={setStart}
            autoCapitalize="none"
            icon="time-outline"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Ends at"
            placeholder="7:00 pm"
            value={end}
            onChangeText={setEnd}
            autoCapitalize="none"
          />
        </View>
      </Row>
      <Field
        label="Trainer (optional)"
        placeholder="Priya"
        value={trainer}
        onChangeText={setTrainer}
        icon="person-outline"
        maxLength={60}
      />
      <Field
        label="Monthly fee (₹)"
        placeholder="2000"
        keyboardType="number-pad"
        value={fee}
        onChangeText={setFee}
        prefix="₹"
        hint="Used when a student has no fee plan of their own. Leave empty if you use fee plans."
      />
      <ErrorBox message={error} />
      {batchId ? (
        <View style={{ alignItems: "center", marginTop: 8 }}>
          <LinkButton
            title="Delete batch"
            icon="trash-outline"
            color={c.danger}
            onPress={remove}
          />
        </View>
      ) : null}
    </Screen>
  );
}
