import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Button, Chips, ErrorBox, Field, Screen, Text } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { errorMessage, supabase } from "@/lib/supabase";
import { KIND_OPTIONS } from "@/lib/format";
import type { Academy, AcademyKind } from "@/lib/types";

export default function NewAcademy() {
  const { reload, setMode, setAcademyId } = useApp();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [kind, setKind] = useState<AcademyKind>("dance");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (name.trim().length < 2) return setError("Enter the academy name.");
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc("create_academy", {
      p_name: name.trim(),
      p_address: address.trim() || undefined,
      p_kind: kind,
    });
    const academy = data as Academy | null;
    if (error || !academy) {
      setBusy(false);
      return setError(errorMessage(error));
    }
    await reload();
    setAcademyId(academy.id);
    setMode("owner");
    setBusy(false);
    router.replace(`/academy/${academy.id}/setup`);
  }

  return (
    <Screen
      footer={
        <Button
          title="Create academy"
          icon="add"
          onPress={create}
          loading={busy}
        />
      }
    >
      <Text muted>
        You’ll get a 6-letter code to share with students and parents so they
        can join.
      </Text>
      <Field
        label="Academy name"
        placeholder="Rhythm Dance Studio"
        value={name}
        onChangeText={setName}
        icon="business-outline"
        maxLength={80}
      />
      <View style={{ gap: 6 }}>
        <Text variant="caption">What do you teach?</Text>
        <Chips options={KIND_OPTIONS} value={kind} onChange={setKind} />
      </View>
      <Field
        label="Address (optional)"
        placeholder="2nd floor, MG Road, Bengaluru"
        value={address}
        onChangeText={setAddress}
        multiline
        style={{ minHeight: 72, paddingTop: 12 }}
        icon="location-outline"
      />
      <ErrorBox message={error} />
    </Screen>
  );
}
