import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import {
  Button,
  Card,
  ErrorBox,
  Field,
  Loading,
  Notice,
  Screen,
  Section,
  Steps,
  Text,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Academy } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

const UPI_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

/** Where students' money goes: the academy's own UPI ID now, a payment gateway later */
export default function PaymentsSetup() {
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
  return <PaymentsForm data={data} />;
}

function PaymentsForm({ data }: { data: Academy }) {
  const id = data.id;
  const { reload: reloadApp } = useApp();
  const [upi, setUpi] = useState(data.upi_id ?? "");
  const [payee, setPayee] = useState(data.payee_name ?? data.name);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function save() {
    const v = upi.trim();
    if (v && !UPI_RE.test(v))
      return setSaveError(
        "That doesn’t look like a UPI ID. It looks like name@okhdfcbank or 9876543210@ybl.",
      );
    setBusy(true);
    setSaveError(null);
    const { error } = await supabase
      .from("academies")
      .update({ upi_id: v || null, payee_name: payee.trim() || null })
      .eq("id", id);
    setBusy(false);
    if (error) return setSaveError(errorMessage(error));
    await reloadApp();
    router.back();
  }

  const g = data.gateway_status ?? "not_started";
  const order = [
    "not_started",
    "account_created",
    "kyc_submitted",
    "under_review",
    "live",
  ];
  const at = order.indexOf(g);
  const step = (i: number) =>
    (at > i ? "done" : at === i ? "now" : "todo") as "done" | "now" | "todo";

  return (
    <Screen
      footer={
        <Button title="Save" icon="checkmark" loading={busy} onPress={save} />
      }
    >
      <Section title="UPI (works today)">
        <Card>
          <Text variant="small" muted style={{ marginBottom: 10 }}>
            Students tap Pay, their UPI app opens with your ID and the amount
            filled in, and the money comes straight to your bank. You confirm it
            in the Fees tab and they get a receipt. No fees for you or them.
          </Text>
          <Field
            label="Your UPI ID"
            placeholder="rhythmstudio@okhdfcbank"
            value={upi}
            onChangeText={setUpi}
            autoCapitalize="none"
            autoCorrect={false}
            icon="at"
          />
          <Field
            label="Name students will see"
            placeholder="Rhythm Dance Studio"
            value={payee}
            onChangeText={setPayee}
            maxLength={60}
            hint="Use the name on your bank account so the UPI app doesn’t warn them"
          />
        </Card>
      </Section>
      <ErrorBox message={saveError} />

      <Section title="Online payments (later)">
        <Card>
          <Text variant="small" muted style={{ marginBottom: 6 }}>
            For card, netbanking and UPI AutoPay we’ll connect a payment gateway
            that pays you directly. StudioPass never holds your money.
          </Text>
          <Steps
            steps={[
              {
                title: "Create a gateway account",
                subtitle: "Cashfree or Razorpay, with your PAN and bank",
                state: step(0),
              },
              {
                title: "Submit KYC documents",
                subtitle: "Individual or registered business",
                state: step(1),
              },
              {
                title: "Gateway reviews it",
                subtitle: "Usually 2–5 working days",
                state: step(2),
              },
              {
                title: "Turn on pay links",
                subtitle: "Students pay by card, netbanking or AutoPay",
                state: step(3),
              },
            ]}
          />
        </Card>
        <Notice tone="info" icon="construct-outline">
          <Text variant="small">
            This is still being built and is in test mode. UPI above works now.
          </Text>
        </Notice>
      </Section>
    </Screen>
  );
}
