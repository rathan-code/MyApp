import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import {
  Card,
  CardList,
  ErrorBox,
  Loading,
  Notice,
  Screen,
  Section,
  Text,
  Toggle,
} from "@/components/ui";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Academy } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

type Keys =
  | "remind_before"
  | "remind_on_due"
  | "remind_after"
  | "remind_weekly"
  | "remind_parents";

/** When StudioPass sends fee reminders for the academy (every day at 10 AM) */
export default function Reminders() {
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
  return <ReminderToggles data={data} />;
}

function ReminderToggles({ data }: { data: Academy }) {
  const id = data.id;
  const [v, setV] = useState<Record<Keys, boolean>>({
    remind_before: data.remind_before,
    remind_on_due: data.remind_on_due,
    remind_after: data.remind_after,
    remind_weekly: data.remind_weekly,
    remind_parents: data.remind_parents,
  });
  const [saveError, setSaveError] = useState<string | null>(null);

  async function set(k: Keys, value: boolean) {
    setV((x) => ({ ...x, [k]: value }));
    setSaveError(null);
    const { error } = await supabase
      .from("academies")
      .update({ [k]: value })
      .eq("id", id);
    if (error) {
      setSaveError(errorMessage(error));
      setV((x) => ({ ...x, [k]: !value }));
    }
  }

  const name = data.name;
  return (
    <Screen>
      <ErrorBox message={saveError} />
      <Text muted>
        StudioPass sends these for you at 10 AM, in the app and as a phone
        alert. Nobody gets the same reminder twice a day, and paid fees are
        skipped.
      </Text>
      <Section title="Send a reminder">
        <CardList>
          <Toggle
            title="3 days before the due date"
            value={v.remind_before}
            onChange={(x) => set("remind_before", x)}
          />
          <Toggle
            title="On the due date"
            value={v.remind_on_due}
            onChange={(x) => set("remind_on_due", x)}
          />
          <Toggle
            title="3 days after, if unpaid"
            value={v.remind_after}
            onChange={(x) => set("remind_after", x)}
          />
          <Toggle
            title="Then once a week"
            subtitle="10, 17 and 24 days late"
            value={v.remind_weekly}
            onChange={(x) => set("remind_weekly", x)}
          />
        </CardList>
      </Section>
      <Section title="Who gets them">
        <CardList>
          <Toggle
            title="Parents too"
            subtitle="Not just the student"
            value={v.remind_parents}
            onChange={(x) => set("remind_parents", x)}
          />
        </CardList>
      </Section>
      <Section title="What they see">
        <Card soft>
          <Text variant="label">Fee reminder</Text>
          <Text variant="small" muted>
            {`Hi Ananya, December 2026 fee of ₹2,000 is due on 5 Dec. Pay in the app. Paid in cash? Ignore this.`}
          </Text>
          <Text variant="small" muted style={{ marginTop: 6 }}>
            {`From ${name}`}
          </Text>
        </Card>
      </Section>
      <Notice tone="neutral" icon="logo-whatsapp">
        <Text variant="small" muted>
          Automatic WhatsApp messages need a WhatsApp Business account; that
          comes later. Today you can send a WhatsApp reminder yourself from the
          Fees tab in one tap.
        </Text>
      </Notice>
    </Screen>
  );
}
