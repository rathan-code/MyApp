import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  AcademyLogo,
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Field,
  Icon,
  Loading,
  OptionRow,
  Row,
  Screen,
  Text,
  useColors,
} from "@/components/ui";
import { logoUrl } from "@/lib/brand";
import { formatDays, formatTime, normalizeIndianPhone } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

type Info = {
  name: string;
  address: string | null;
  kind: string;
  logo_path: string | null;
  brand_color: string | null;
  batches: {
    name: string;
    days: number[];
    start_time: string;
    end_time: string;
  }[];
};

/** Public page (no sign-in): book a free trial class */
export default function BookTrial() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data, loading } = useLoad(async () => {
    const { data, error } = await supabase.rpc("academy_public_info", {
      p_code: code,
    });
    if (error) throw error;
    return data as Info | null;
  });

  if (loading) return <Loading />;
  if (!data) {
    return (
      <Screen>
        <EmptyState
          icon="search-outline"
          title="Academy not found"
          text="Check the link with the academy."
        />
      </Screen>
    );
  }
  const accent = data.brand_color ?? c.accent;

  async function book() {
    const ph = normalizeIndianPhone(phone);
    if (name.trim().length < 2) return setError("Enter your name.");
    if (!ph)
      return setError(
        "Enter a 10-digit mobile number so they can call you back.",
      );
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc("book_trial", {
      p_code: code,
      p_name: name.trim(),
      p_phone: ph,
      p_preferred: pick ?? undefined,
      p_note: note.trim() || undefined,
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setSent(true);
  }

  return (
    <Screen
      footer={
        sent ? undefined : (
          <Button
            title="Book my free trial"
            icon="sparkles-outline"
            loading={busy}
            onPress={book}
          />
        )
      }
    >
      <Stack.Screen options={{ title: data.name }} />
      <Card style={{ alignItems: "center", paddingVertical: 22, gap: 6 }}>
        <AcademyLogo url={logoUrl(data.logo_path)} name={data.name} size={64} />
        <Text variant="title" center>
          {data.name}
        </Text>
        {data.address ? (
          <Text variant="small" muted center>
            {data.address}
          </Text>
        ) : null}
        <Text variant="label" color={accent} style={{ marginTop: 6 }}>
          Try a class for free
        </Text>
      </Card>

      {sent ? (
        <Card tone="success">
          <Row style={{ alignItems: "center", gap: 10 }}>
            <Icon name="checkmark-circle" size={26} color={c.success} />
            <View style={{ flex: 1 }}>
              <Text variant="label">Request sent</Text>
              <Text variant="small" muted>
                {`${data.name} will call or WhatsApp you to fix a day.`}
              </Text>
            </View>
          </Row>
        </Card>
      ) : (
        <>
          <Field
            label="Your name"
            value={name}
            onChangeText={setName}
            maxLength={80}
          />
          <Field
            label="Mobile number"
            prefix="+91"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />
          {data.batches.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text variant="caption">Which class? (optional)</Text>
              {data.batches.map((b) => {
                const label = `${b.name} · ${formatDays(b.days)} ${formatTime(b.start_time)}`;
                return (
                  <OptionRow
                    key={label}
                    title={b.name}
                    description={`${formatDays(b.days)} · ${formatTime(b.start_time)}–${formatTime(b.end_time)}`}
                    selected={pick === label}
                    onPress={() => setPick(pick === label ? null : label)}
                  />
                );
              })}
            </View>
          )}
          <Field
            label="Anything we should know? (optional)"
            value={note}
            onChangeText={setNote}
            maxLength={300}
            placeholder="Age, experience, best time to call"
          />
          <ErrorBox message={error} />
          <Text variant="small" muted center>
            Your number goes only to this academy.
          </Text>
        </>
      )}
    </Screen>
  );
}
