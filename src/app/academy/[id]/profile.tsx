import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  Button,
  Card,
  Chips,
  ErrorBox,
  Field,
  Loading,
  Row,
  Screen,
  Section,
  Text,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { KIND_OPTIONS, formatPhone, normalizeIndianPhone } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Academy, AcademyKind } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

/** Name, address, contact number, check-in times and the default due day */
export default function AcademyProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error } = useLoad(async () =>
    must(
      await supabase
        .from("academies")
        .select("*")
        .eq("id", id)
        .single<Academy>(),
    ),
  );
  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );
  return <ProfileForm data={data} />;
}

function ProfileForm({ data }: { data: Academy }) {
  const id = data.id;
  const { reload: reloadApp } = useApp();
  const [f, setF] = useState({
    name: data.name,
    address: data.address ?? "",
    phone: data.contact_phone
      ? formatPhone(data.contact_phone).replace(/^\+91\s*/, "")
      : "",
    kind: data.kind as AcademyKind,
    open: String(data.checkin_open_before_min),
    late: String(data.late_after_min),
    close: String(data.checkin_close_after_min),
    due: String(data.default_due_day),
  });
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) =>
    setF((x) => ({ ...x, [k]: v }));

  async function save() {
    const n = (s: string) => Number(s.replace(/\D/g, ""));
    const phone = f.phone.trim() ? normalizeIndianPhone(f.phone) : null;
    if (f.name.trim().length < 2)
      return setSaveError("Enter the academy name.");
    if (f.phone.trim() && !phone)
      return setSaveError("Enter a 10-digit mobile number.");
    if (n(f.open) > 120 || n(f.late) > 120 || n(f.close) > 240)
      return setSaveError(
        "Check-in times look too long. Use minutes, like 15.",
      );
    if (n(f.close) <= n(f.late))
      return setSaveError("Check-in must close after the “late” time.");
    if (n(f.due) < 1 || n(f.due) > 28)
      return setSaveError("Pick a due day between 1 and 28.");
    setBusy(true);
    setSaveError(null);
    const { error } = await supabase
      .from("academies")
      .update({
        name: f.name.trim(),
        address: f.address.trim() || null,
        contact_phone: phone ? phone.replace(/\D/g, "") : null,
        kind: f.kind,
        checkin_open_before_min: n(f.open),
        late_after_min: n(f.late),
        checkin_close_after_min: n(f.close),
        default_due_day: n(f.due),
      })
      .eq("id", id);
    setBusy(false);
    if (error) return setSaveError(errorMessage(error));
    await reloadApp();
    router.back();
  }

  return (
    <Screen
      footer={
        <Button title="Save" icon="checkmark" loading={busy} onPress={save} />
      }
    >
      <Field
        label="Academy name"
        value={f.name}
        onChangeText={set("name")}
        maxLength={80}
        icon="business-outline"
      />
      <View style={{ gap: 6 }}>
        <Text variant="caption">What do you teach?</Text>
        <Chips options={KIND_OPTIONS} value={f.kind} onChange={set("kind")} />
      </View>
      <Field
        label="Address"
        value={f.address}
        onChangeText={set("address")}
        multiline
        style={{ minHeight: 64, paddingTop: 10 }}
        icon="location-outline"
      />
      <Field
        label="Contact number"
        prefix="+91"
        keyboardType="phone-pad"
        value={f.phone}
        onChangeText={set("phone")}
        hint="Students and parents use it to WhatsApp or call you"
      />
      <Section title="Check-in times">
        <Card soft>
          <Row style={{ gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Opens (min before)"
                keyboardType="number-pad"
                value={f.open}
                onChangeText={set("open")}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Late after (min)"
                keyboardType="number-pad"
                value={f.late}
                onChangeText={set("late")}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Closes (min after)"
                keyboardType="number-pad"
                value={f.close}
                onChangeText={set("close")}
              />
            </View>
          </Row>
          <Text variant="small" muted style={{ marginTop: 8 }}>
            {`For a 6:00 PM class: scanning opens ${f.open || 0} min before, counts as late after ${f.late || 0} min, and anyone not in ${f.close || 0} min after start is marked absent.`}
          </Text>
        </Card>
      </Section>
      <Field
        label="Fees are due on day"
        keyboardType="number-pad"
        value={f.due}
        onChangeText={set("due")}
        hint="Of every month (1–28). Fee plans can use their own day."
        icon="calendar-outline"
      />
      <ErrorBox message={saveError} />
    </Screen>
  );
}
