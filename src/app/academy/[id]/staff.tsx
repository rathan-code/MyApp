import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Platform, View } from "react-native";

import {
  Avatar,
  Badge,
  Button,
  ButtonPair,
  Card,
  CardList,
  EmptyState,
  ErrorBox,
  Field,
  IconButton,
  ListItem,
  Loading,
  Notice,
  Screen,
  Text,
} from "@/components/ui";
import { formatPhone, normalizeIndianPhone } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Staff } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

/** Trainers and front-desk staff: they can mark attendance and record payments */
export default function StaffScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { data, loading, error, reload } = useLoad(async () =>
    must(
      await supabase
        .from("academy_staff")
        .select("*")
        .eq("academy_id", id)
        .order("full_name")
        .returns<Staff[]>(),
    ),
  );

  if (loading) return <Loading />;

  async function add() {
    const ph = normalizeIndianPhone(phone);
    if (!name.trim()) return setActionError("Enter their name.");
    if (!ph) return setActionError("Enter a 10-digit mobile number.");
    setBusy(true);
    setActionError(null);
    const { error } = await supabase.rpc("add_staff", {
      p_academy_id: id,
      p_name: name.trim(),
      p_phone: ph,
    });
    setBusy(false);
    if (error) return setActionError(errorMessage(error));
    setName("");
    setPhone("");
    setAdding(false);
    reload();
  }

  function remove(s: Staff) {
    const go = async () => {
      const { error } = await supabase
        .from("academy_staff")
        .delete()
        .eq("id", s.id);
      if (error) setActionError(errorMessage(error));
      reload();
    };
    if (Platform.OS === "web") {
      if (window.confirm(`Remove ${s.full_name}?`)) go();
    } else
      Alert.alert(
        `Remove ${s.full_name}?`,
        "They lose access to this academy.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Remove", style: "destructive", onPress: go },
        ],
      );
  }

  return (
    <Screen
      footer={
        adding ? undefined : (
          <Button
            icon="person-add-outline"
            title="Add staff"
            onPress={() => setAdding(true)}
          />
        )
      }
    >
      <ErrorBox message={error ?? actionError} />
      <Notice tone="neutral" icon="information-circle-outline">
        <Text variant="small" muted>
          Staff sign in with their own phone number. They can take attendance,
          record and confirm payments, send reminders and post notices. Adding
          students, fee plans, payment setup and staff stay with you.
        </Text>
      </Notice>
      {adding && (
        <Card>
          <View style={{ gap: 10 }}>
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              autoFocus
              maxLength={80}
            />
            <Field
              label="Mobile number"
              prefix="+91"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              hint="They get access when they sign in with this number"
            />
            <ButtonPair>
              <Button
                kind="outline"
                title="Cancel"
                onPress={() => setAdding(false)}
              />
              <Button title="Add" loading={busy} onPress={add} />
            </ButtonPair>
          </View>
        </Card>
      )}
      {data?.length ? (
        <CardList>
          {data.map((s) => (
            <ListItem
              key={s.id}
              left={<Avatar name={s.full_name} />}
              title={s.full_name}
              subtitle={formatPhone(s.phone)}
              right={
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                >
                  {s.user_id ? (
                    <Badge tone="success" label="Joined" />
                  ) : (
                    <Badge label="Invited" />
                  )}
                  <IconButton
                    icon="trash-outline"
                    label={`Remove ${s.full_name}`}
                    onPress={() => remove(s)}
                    size={18}
                  />
                </View>
              }
            />
          ))}
        </CardList>
      ) : !adding ? (
        <EmptyState
          icon="people-circle-outline"
          title="Just you for now"
          text="Add trainers so they can take attendance from their own phone."
        />
      ) : null}
    </Screen>
  );
}
