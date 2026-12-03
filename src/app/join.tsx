import { Stack, router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import {
  AcademyLogo,
  Button,
  Card,
  CardList,
  ErrorBox,
  Field,
  OptionRow,
  Row,
  Screen,
  Text,
  Toggle,
  useColors,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { useAuth } from "@/lib/auth";
import {
  formatDays,
  formatRupees,
  formatTime,
  normalizeIndianPhone,
} from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Batch } from "@/lib/types";

type FoundAcademy = {
  id: string;
  name: string;
  address: string | null;
  batches: Batch[];
};

/** Join an academy with its 6-letter code: for me, or for my child */
export default function Join() {
  const params = useLocalSearchParams<{ mode?: "self" | "child" }>();
  const { profile } = useAuth();
  const { reload, setMode, setActiveStudentId } = useApp();
  const c = useColors();
  const [forChild, setForChild] = useState(
    params.mode === "child" || profile?.primary_role === "parent",
  );
  const [code, setCode] = useState("");
  const [academy, setAcademy] = useState<FoundAcademy | null>(null);
  const [looking, setLooking] = useState(false);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const latest = useRef("");

  /** Looks the academy up as soon as 6 characters are typed */
  async function lookUp(raw: string) {
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
    setCode(clean);
    latest.current = clean;
    setAcademy(null);
    setError(null);
    if (clean.length !== 6) return;
    setLooking(true);
    const { data, error } = await supabase.rpc("find_academy", {
      p_code: clean,
    });
    if (latest.current !== clean) return;
    setLooking(false);
    if (error) return setError(errorMessage(error));
    if (!data)
      return setError("No academy has that code. Check it with your academy.");
    const found = data as FoundAcademy;
    setAcademy(found);
    setBatchId(found.batches.length === 1 ? found.batches[0]!.id : null);
  }

  async function submit() {
    if (!academy) return;
    const who = forChild
      ? name.trim()
      : name.trim() || profile?.full_name || "";
    if (who.length < 2)
      return setError(
        forChild ? "Enter your child’s full name." : "Enter your full name.",
      );
    if (academy.batches.length > 0 && !batchId)
      return setError("Choose the batch.");
    let phone: string | null = null;
    if (!forChild && parentPhone.trim()) {
      phone = normalizeIndianPhone(parentPhone);
      if (!phone)
        return setError("Parent’s number should be a 10-digit mobile number.");
    }
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc("request_join", {
      p_code: code.trim(),
      p_batch_id: batchId,
      p_student_name: who,
      p_for_child: forChild,
      p_parent_name: forChild ? null : parentName.trim() || null,
      p_parent_phone: phone,
    });
    if (error || !data) {
      setBusy(false);
      return setError(errorMessage(error));
    }
    await reload();
    setMode(forChild ? "parent" : "student");
    setActiveStudentId((data as { id: string }).id);
    setBusy(false);
    router.dismissTo("/");
  }

  return (
    <Screen
      footer={
        academy ? (
          <Button
            title={forChild ? "Send request for my child" : "Send join request"}
            icon="paper-plane-outline"
            onPress={submit}
            loading={busy}
          />
        ) : undefined
      }
    >
      <Stack.Screen
        options={{ title: forChild ? "Add my child" : "Join an academy" }}
      />
      <Text muted>
        Enter the 6-letter code your academy shared. The academy approves, then
        you’re in.
      </Text>
      <Field
        label="Academy code"
        placeholder="9FS4N9"
        value={code}
        onChangeText={lookUp}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        icon="key-outline"
        style={{ letterSpacing: 4, fontSize: 18 }}
      />
      {looking && <ActivityIndicator color={c.accent} />}
      <ErrorBox message={error} />

      {academy && (
        <>
          <Card tone="accent">
            <Row style={{ alignItems: "center", gap: 12 }}>
              <AcademyLogo name={academy.name} size={44} />
              <View style={{ flex: 1 }}>
                <Text variant="heading">{academy.name}</Text>
                {academy.address ? (
                  <Text variant="small" muted numberOfLines={2}>
                    {academy.address}
                  </Text>
                ) : null}
              </View>
            </Row>
          </Card>
          <CardList>
            <Toggle
              title="This is for my child"
              subtitle="You’ll see their fees and attendance as a parent"
              value={forChild}
              onChange={setForChild}
            />
          </CardList>
          <Field
            label={forChild ? "Child’s full name" : "Your full name"}
            placeholder={forChild ? "Ananya Rao" : (profile?.full_name ?? "")}
            value={name}
            onChangeText={setName}
            maxLength={80}
          />
          {academy.batches.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text variant="caption">Batch</Text>
              {academy.batches.map((b) => (
                <OptionRow
                  key={b.id}
                  title={b.name}
                  description={`${formatDays(b.days)} · ${formatTime(b.start_time)}–${formatTime(b.end_time)}${b.monthly_fee ? ` · ${formatRupees(b.monthly_fee)}/month` : ""}`}
                  selected={batchId === b.id}
                  onPress={() => setBatchId(b.id)}
                />
              ))}
            </View>
          )}
          {!forChild && (
            <>
              <Field
                label="Parent’s name (optional)"
                value={parentName}
                onChangeText={setParentName}
                maxLength={80}
              />
              <Field
                label="Parent’s mobile (optional)"
                prefix="+91"
                keyboardType="phone-pad"
                value={parentPhone}
                onChangeText={setParentPhone}
                hint="Under 18? Your parent gets fee and attendance alerts"
              />
            </>
          )}
        </>
      )}
    </Screen>
  );
}
