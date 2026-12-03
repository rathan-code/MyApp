import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import {
  Avatar,
  Button,
  ButtonPair,
  Card,
  CardList,
  Chips,
  ErrorBox,
  Field,
  IconButton,
  ListItem,
  Loading,
  Row,
  Screen,
  Section,
  Segmented,
  Text,
  Toggle,
} from "@/components/ui";
import { loadAcademyCore } from "@/lib/academy-data";
import { formatPhone, normalizeIndianPhone } from "@/lib/format";
import { copyText, openWhatsApp, shareText } from "@/lib/links";
import { errorMessage, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

/** Get students in: share the code, approve requests, or add them by hand */
export default function Invite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<"code" | "add">("code");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [f, setF] = useState({
    name: "",
    phone: "",
    batch: "",
    child: true,
    parentName: "",
    parentPhone: "",
  });

  const { data, loading, error, reload } = useLoad(() => loadAcademyCore(id));

  useEffect(() => {
    const channel = supabase
      .channel(`invite-${id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "students",
          filter: `academy_id=eq.${id}`,
        },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, reload]);

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );
  const { academy, batches, students } = data;
  const pending = students.filter((s) => s.status === "pending");
  const message = `Join ${academy.name} on StudioPass to pay fees, check in and get class updates.\n1. Install StudioPass and sign in with your phone number\n2. Tap “Join an academy” and enter code ${academy.code}`;

  async function decide(sid: string, approve: boolean) {
    setBusy(sid);
    setActionError(null);
    const { error } = await supabase.rpc("decide_student", {
      p_student_id: sid,
      p_approve: approve,
    });
    setBusy(null);
    if (error) setActionError(errorMessage(error));
    reload();
  }

  async function add() {
    const ph = f.phone.trim() ? normalizeIndianPhone(f.phone) : null;
    const pph = f.parentPhone.trim()
      ? normalizeIndianPhone(f.parentPhone)
      : null;
    if (f.name.trim().length < 2)
      return setActionError("Enter the student’s name.");
    if (f.phone.trim() && !ph)
      return setActionError("Check the student’s mobile number.");
    if (f.parentPhone.trim() && !pph)
      return setActionError("Check the parent’s mobile number.");
    setBusy("add");
    setActionError(null);
    const { error } = await supabase.rpc("add_student", {
      p_academy_id: id,
      p_batch_id: (f.batch || batches[0]?.id) ?? undefined,
      p_name: f.name.trim(),
      p_phone: f.child ? undefined : (ph ?? undefined),
      p_parent_name: f.child ? f.parentName.trim() || undefined : undefined,
      p_parent_phone: f.child ? (pph ?? undefined) : undefined,
    });
    setBusy(null);
    if (error) return setActionError(errorMessage(error));
    setMsg(
      `${f.name.trim()} added.${(f.child ? pph : ph) ? " They’ll see the academy when they sign in with that number." : ""}`,
    );
    setF({
      name: "",
      phone: "",
      batch: f.batch,
      child: f.child,
      parentName: "",
      parentPhone: "",
    });
    reload();
  }

  return (
    <Screen>
      <ErrorBox message={error ?? actionError} />
      {pending.length > 0 && (
        <Section title={`Waiting for you · ${pending.length}`}>
          <CardList>
            {pending.map((s) => {
              const by =
                s.requester && s.requester.full_name !== s.full_name
                  ? `Parent: ${s.requester.full_name}`
                  : null;
              return (
                <ListItem
                  key={s.id}
                  left={<Avatar name={s.full_name} />}
                  title={s.full_name}
                  subtitle={[
                    s.batch?.name ?? "No batch",
                    by,
                    s.requester?.phone ? formatPhone(s.requester.phone) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  right={
                    <Row style={{ gap: 6 }}>
                      <Button
                        small
                        kind="danger"
                        title="Reject"
                        loading={busy === s.id}
                        onPress={() => decide(s.id, false)}
                      />
                      <Button
                        small
                        title="Approve"
                        loading={busy === s.id}
                        onPress={() => decide(s.id, true)}
                      />
                    </Row>
                  }
                />
              );
            })}
          </CardList>
        </Section>
      )}

      <Segmented
        options={[
          { value: "code", label: "Share code" },
          { value: "add", label: "Add by hand" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "code" ? (
        <>
          <Card style={{ alignItems: "center", paddingVertical: 22 }}>
            <Text variant="small" muted>
              Academy code
            </Text>
            <Text
              variant="display"
              style={{ letterSpacing: 8, marginVertical: 4 }}
              selectable
            >
              {academy.code}
            </Text>
            <Text variant="small" muted center>
              Students and parents enter it in the app. You approve each request
              here.
            </Text>
            <Row style={{ marginTop: 12, gap: 8 }}>
              <IconButton
                icon="copy-outline"
                label="Copy code"
                filled
                onPress={async () => {
                  await copyText(academy.code);
                  setMsg("Code copied");
                }}
              />
            </Row>
          </Card>
          <ButtonPair>
            <Button
              kind="whatsapp"
              icon="logo-whatsapp"
              title="WhatsApp"
              onPress={() => openWhatsApp(message)}
            />
            <Button
              kind="outline"
              icon="share-social-outline"
              title="Share"
              onPress={async () => {
                const r = await shareText(message);
                if (r === "copied") setMsg("Invite copied");
              }}
            />
          </ButtonPair>
          <Button
            kind="ghost"
            icon="qr-code-outline"
            title="Show the check-in QR"
            onPress={() => router.push(`/academy/${id}/qr`)}
          />
        </>
      ) : (
        <Card>
          <View style={{ gap: 10 }}>
            <CardList soft>
              <Toggle
                title="It’s a child"
                subtitle="Their parent uses the app"
                value={f.child}
                onChange={(v) => setF({ ...f, child: v })}
              />
            </CardList>
            <Field
              label="Student name"
              value={f.name}
              onChangeText={(v) => setF({ ...f, name: v })}
              maxLength={80}
            />
            {f.child ? (
              <>
                <Field
                  label="Parent name (optional)"
                  value={f.parentName}
                  onChangeText={(v) => setF({ ...f, parentName: v })}
                  maxLength={80}
                />
                <Field
                  label="Parent mobile"
                  prefix="+91"
                  keyboardType="phone-pad"
                  value={f.parentPhone}
                  onChangeText={(v) => setF({ ...f, parentPhone: v })}
                  hint="The parent sees fees and attendance when they sign in with this number"
                />
              </>
            ) : (
              <Field
                label="Student mobile (optional)"
                prefix="+91"
                keyboardType="phone-pad"
                value={f.phone}
                onChangeText={(v) => setF({ ...f, phone: v })}
                hint="They see the academy when they sign in with this number"
              />
            )}
            {batches.length > 0 && (
              <>
                <Text variant="caption">Batch</Text>
                <Chips
                  options={batches.map((b) => ({ value: b.id, label: b.name }))}
                  value={f.batch || batches[0]!.id}
                  onChange={(v) => setF({ ...f, batch: v })}
                />
              </>
            )}
            <Button
              icon="person-add"
              title="Add student"
              loading={busy === "add"}
              onPress={add}
            />
          </View>
        </Card>
      )}
      {msg ? (
        <Text variant="small" center>
          {msg}
        </Text>
      ) : null}
    </Screen>
  );
}
