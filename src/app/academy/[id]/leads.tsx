import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  Accordion,
  Avatar,
  Badge,
  Button,
  ButtonPair,
  Card,
  CardList,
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
  type Tone,
} from "@/components/ui";
import { shortDate } from "@/lib/fees";
import { formatPhone, normalizeIndianPhone } from "@/lib/format";
import {
  bookingLink,
  callPhone,
  copyText,
  openWhatsApp,
  shareText,
} from "@/lib/links";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Academy, Lead } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

const STATUS: { value: Lead["status"]; label: string; tone: Tone }[] = [
  { value: "new", label: "New", tone: "coral" },
  { value: "call_back", label: "Call back", tone: "warning" },
  { value: "trial_booked", label: "Trial booked", tone: "info" },
  { value: "joined", label: "Joined", tone: "success" },
  { value: "lost", label: "Not interested", tone: "neutral" },
];
const SOURCES: { value: Lead["source"]; label: string }[] = [
  { value: "walk_in", label: "Walk-in" },
  { value: "instagram", label: "Instagram" },
  { value: "referral", label: "Friend" },
  { value: "link", label: "Booking link" },
  { value: "other", label: "Other" },
];

/** People who want a free trial: from the booking link, Instagram or walk-ins */
export default function Leads() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({
    name: "",
    phone: "",
    source: "walk_in" as Lead["source"],
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const [academy, leads] = await Promise.all([
      supabase.from("academies").select("*").eq("id", id).single<Academy>(),
      supabase
        .from("leads")
        .select("*")
        .eq("academy_id", id)
        .order("created_at", { ascending: false })
        .returns<Lead[]>(),
    ]);
    return { academy: must(academy), leads: must(leads) };
  });

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );
  const link = bookingLink(data.academy.code);

  async function add() {
    const phone = f.phone.trim() ? normalizeIndianPhone(f.phone) : null;
    if (!f.name.trim()) return setActionError("Enter their name.");
    if (f.phone.trim() && !phone)
      return setActionError("Enter a 10-digit mobile number.");
    setBusy(true);
    setActionError(null);
    const { error } = await supabase
      .from("leads")
      .insert({
        academy_id: id,
        name: f.name.trim(),
        phone: phone?.replace(/\D/g, "") ?? null,
        source: f.source,
        note: f.note.trim() || null,
      });
    setBusy(false);
    if (error) return setActionError(errorMessage(error));
    setF({ name: "", phone: "", source: "walk_in", note: "" });
    setAdding(false);
    reload();
  }

  async function setStatus(l: Lead, status: Lead["status"]) {
    setActionError(null);
    const { error } = await supabase
      .from("leads")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", l.id);
    if (error) setActionError(errorMessage(error));
    reload();
  }

  const open = data.leads.filter(
    (l) => l.status !== "joined" && l.status !== "lost",
  );
  const closed = data.leads.filter(
    (l) => l.status === "joined" || l.status === "lost",
  );

  const row = (l: Lead) => {
    const s = STATUS.find((x) => x.value === l.status)!;
    return (
      <Accordion
        key={l.id}
        left={<Avatar name={l.name} />}
        title={l.name}
        subtitle={[
          SOURCES.find((x) => x.value === l.source)?.label,
          shortDate(l.created_at.slice(0, 10)),
          l.preferred,
        ]
          .filter(Boolean)
          .join(" · ")}
        right={<Badge tone={s.tone} label={s.label} />}
      >
        <View style={{ gap: 10 }}>
          {l.note ? (
            <Text variant="small" muted>
              {l.note}
            </Text>
          ) : null}
          {l.phone ? (
            <Row style={{ gap: 8, alignItems: "center" }}>
              <Text variant="label" style={{ flex: 1 }}>
                {formatPhone(l.phone)}
              </Text>
              <IconButton
                icon="call-outline"
                label="Call"
                filled
                onPress={() => callPhone(l.phone!)}
              />
              <IconButton
                icon="logo-whatsapp"
                label="WhatsApp"
                color="#1FA855"
                filled
                onPress={() =>
                  openWhatsApp(
                    `Hi ${l.name.split(" ")[0]}, thanks for your interest in ${data.academy.name}! When would you like to come for a free trial class?`,
                    l.phone,
                  )
                }
              />
            </Row>
          ) : null}
          <Chips
            options={STATUS.map(({ value, label }) => ({ value, label }))}
            value={l.status}
            onChange={(v) => setStatus(l, v)}
          />
        </View>
      </Accordion>
    );
  };

  return (
    <Screen>
      <ErrorBox message={error ?? actionError} />
      <Card tone="accent">
        <Text variant="label">Your free-trial booking link</Text>
        <Text variant="small" muted style={{ marginBottom: 10 }} selectable>
          {link}
        </Text>
        <Text variant="small" muted style={{ marginBottom: 10 }}>
          Put it in your Instagram bio or WhatsApp status. People pick a batch
          and leave their number; they show up here.
        </Text>
        <ButtonPair>
          <Button
            small
            kind="outline"
            icon="copy-outline"
            title="Copy"
            onPress={async () => {
              await copyText(link);
              setMsg("Link copied");
            }}
          />
          <Button
            small
            icon="share-social-outline"
            title="Share"
            onPress={async () => {
              const r = await shareText(
                `Book a free trial class at ${data.academy.name}: ${link}`,
              );
              if (r === "copied") setMsg("Link copied");
            }}
          />
        </ButtonPair>
        {msg ? (
          <Text variant="small" style={{ marginTop: 6 }}>
            {msg}
          </Text>
        ) : null}
      </Card>

      {adding ? (
        <Card>
          <View style={{ gap: 10 }}>
            <Field
              label="Name"
              value={f.name}
              onChangeText={(v) => setF({ ...f, name: v })}
              autoFocus
              maxLength={80}
            />
            <Field
              label="Phone"
              prefix="+91"
              keyboardType="phone-pad"
              value={f.phone}
              onChangeText={(v) => setF({ ...f, phone: v })}
            />
            <Text variant="caption">Came from</Text>
            <Chips
              options={SOURCES}
              value={f.source}
              onChange={(v) => setF({ ...f, source: v })}
            />
            <Field
              label="Note (optional)"
              value={f.note}
              onChangeText={(v) => setF({ ...f, note: v })}
              placeholder="Wants evening batch, age 9"
              maxLength={300}
            />
            <ButtonPair>
              <Button
                kind="outline"
                title="Cancel"
                onPress={() => setAdding(false)}
              />
              <Button title="Add lead" loading={busy} onPress={add} />
            </ButtonPair>
          </View>
        </Card>
      ) : (
        <Button
          kind="soft"
          icon="add"
          title="Add a walk-in or call"
          onPress={() => setAdding(true)}
        />
      )}

      {data.leads.length === 0 ? (
        <EmptyState
          icon="sparkles-outline"
          title="No leads yet"
          text="Share your booking link and new enquiries land here."
        />
      ) : (
        <>
          {open.length > 0 && (
            <Section title={`To follow up · ${open.length}`}>
              <CardList>{open.map(row)}</CardList>
            </Section>
          )}
          {closed.length > 0 && (
            <Section title="Done">
              <CardList>{closed.map(row)}</CardList>
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}
