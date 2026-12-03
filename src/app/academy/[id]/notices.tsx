import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  Badge,
  Button,
  ButtonPair,
  Card,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  IconButton,
  Loading,
  Row,
  Screen,
  Section,
  Text,
} from "@/components/ui";
import { formatClock } from "@/lib/attendance";
import { shortDate } from "@/lib/fees";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Announcement, Batch } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

const TEMPLATES = [
  {
    title: "Holiday",
    body: "No classes on <date> for <festival>. Classes resume on <date>.",
  },
  {
    title: "Fee reminder",
    body: "This month’s fee is due on the 5th. Pay in the StudioPass app. Thank you!",
  },
  {
    title: "Event",
    body: "Our annual show is on <date> at <place>. Costume details coming soon.",
  },
];

/** Notices to everyone, or to one batch. Students and parents get an alert. */
export default function Notices() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [batch, setBatch] = useState("all");
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const [notices, batches] = await Promise.all([
      supabase
        .from("announcements")
        .select("*")
        .eq("academy_id", id)
        .order("created_at", { ascending: false })
        .limit(50)
        .returns<Announcement[]>(),
      supabase
        .from("batches")
        .select("*")
        .eq("academy_id", id)
        .order("start_time")
        .returns<Batch[]>(),
    ]);
    return { notices: must(notices), batches: must(batches) };
  });

  if (loading) return <Loading />;

  async function post() {
    if (!title.trim()) return setActionError("Add a title.");
    setBusy(true);
    setActionError(null);
    const { error } = await supabase.rpc("post_announcement", {
      p_academy_id: id,
      p_title: title.trim(),
      p_body: body.trim(),
      p_batch_id: batch === "all" ? undefined : batch,
    });
    setBusy(false);
    if (error) return setActionError(errorMessage(error));
    setTitle("");
    setBody("");
    setWriting(false);
    reload();
  }

  async function remove(n: Announcement) {
    const { error } = await supabase
      .from("announcements")
      .delete()
      .eq("id", n.id);
    if (error) setActionError(errorMessage(error));
    reload();
  }

  const batchName = (bid: string | null) =>
    bid
      ? (data?.batches.find((b) => b.id === bid)?.name ?? "One batch")
      : "Everyone";

  return (
    <Screen
      footer={
        writing ? undefined : (
          <Button
            icon="megaphone-outline"
            title="New notice"
            onPress={() => setWriting(true)}
          />
        )
      }
    >
      <ErrorBox message={error ?? actionError} />
      {writing && (
        <Card>
          <View style={{ gap: 10 }}>
            <Row style={{ flexWrap: "wrap", gap: 6 }}>
              {TEMPLATES.map((t) => (
                <Button
                  key={t.title}
                  small
                  kind="secondary"
                  title={t.title}
                  onPress={() => {
                    setTitle(t.title);
                    setBody(t.body);
                  }}
                />
              ))}
            </Row>
            <Field
              label="Title"
              value={title}
              onChangeText={setTitle}
              maxLength={120}
              placeholder="No class on Friday"
            />
            <Field
              label="Message"
              value={body}
              onChangeText={setBody}
              maxLength={1000}
              multiline
              style={{ minHeight: 90, paddingTop: 10 }}
            />
            <Text variant="caption">Send to</Text>
            <Chips
              options={[
                { value: "all", label: "Everyone" },
                ...(data?.batches ?? []).map((b) => ({
                  value: b.id,
                  label: b.name,
                })),
              ]}
              value={batch}
              onChange={setBatch}
            />
            <ButtonPair>
              <Button
                kind="outline"
                title="Cancel"
                onPress={() => setWriting(false)}
              />
              <Button
                icon="paper-plane-outline"
                title="Send"
                loading={busy}
                onPress={post}
              />
            </ButtonPair>
          </View>
        </Card>
      )}
      {data?.notices.length ? (
        <Section title="Sent">
          {data.notices.map((n) => (
            <Card key={n.id}>
              <Row style={{ alignItems: "flex-start", gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="label">{n.title}</Text>
                  {n.body ? (
                    <Text variant="small" muted>
                      {n.body}
                    </Text>
                  ) : null}
                  <Row style={{ gap: 6, marginTop: 6, alignItems: "center" }}>
                    <Badge tone="accent" label={batchName(n.batch_id)} />
                    <Text variant="small" muted>
                      {`${shortDate(n.created_at.slice(0, 10))}, ${formatClock(n.created_at)}`}
                    </Text>
                  </Row>
                </View>
                <IconButton
                  icon="trash-outline"
                  label="Delete notice"
                  size={18}
                  onPress={() => remove(n)}
                />
              </Row>
            </Card>
          ))}
        </Section>
      ) : !writing ? (
        <EmptyState
          icon="megaphone-outline"
          title="No notices yet"
          text="Holidays, events, fee news. Everyone gets an alert on their phone."
        />
      ) : null}
    </Screen>
  );
}
