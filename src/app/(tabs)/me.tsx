import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  LanguagePicker,
  SignOutRow,
  SwitchView,
} from "@/components/account/account-bits";
import {
  AcademyLogo,
  Avatar,
  Badge,
  Button,
  Card,
  CardList,
  ErrorBox,
  Field,
  IconTile,
  ListItem,
  Row,
  Screen,
  Section,
  Text,
  Toggle,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { useAuth } from "@/lib/auth";
import { logoUrl } from "@/lib/brand";
import { formatPhone } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";

export default function Me() {
  const { profile, session, refreshProfile } = useAuth();
  const { mode, memberships, childLinks, reload } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.full_name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const uid = session!.user.id;

  async function saveProfile(patch: Record<string, unknown>) {
    setError(null);
    const { error } = await supabase
      .from("profiles")
      .update(patch)
      .eq("id", uid);
    if (error) setError(errorMessage(error));
    await refreshProfile();
  }

  async function setChildAlert(
    guardianId: string,
    patch: { alert_absent?: boolean; alert_checkout?: boolean },
  ) {
    setError(null);
    const { error } = await supabase
      .from("guardians")
      .update(patch)
      .eq("id", guardianId);
    if (error) setError(errorMessage(error));
    await reload();
  }

  const kids = childLinks.filter((l) => l.accepted);

  return (
    <Screen>
      <ErrorBox message={error} />
      <Card>
        {editing ? (
          <View style={{ gap: 10 }}>
            <Field
              label="Your name"
              value={name}
              onChangeText={setName}
              maxLength={80}
              autoFocus
            />
            <Row style={{ gap: 8 }}>
              <Button
                small
                kind="outline"
                title="Cancel"
                onPress={() => setEditing(false)}
              />
              <Button
                small
                title="Save"
                loading={busy}
                disabled={!name.trim()}
                onPress={async () => {
                  setBusy(true);
                  await saveProfile({ full_name: name.trim() });
                  setBusy(false);
                  setEditing(false);
                }}
              />
            </Row>
          </View>
        ) : (
          <Row style={{ alignItems: "center", gap: 12 }}>
            <Avatar name={profile?.full_name ?? "?"} size={48} />
            <View style={{ flex: 1 }}>
              <Text variant="heading">{profile?.full_name}</Text>
              <Text variant="small" muted>
                {formatPhone(profile?.phone)}
              </Text>
            </View>
            <Button
              small
              kind="soft"
              icon="create-outline"
              title="Edit"
              onPress={() => setEditing(true)}
            />
          </Row>
        )}
      </Card>

      {mode === "parent" ? (
        <Section title="My children">
          <CardList>
            {kids.map((l) => (
              <ListItem
                key={l.guardianId}
                left={<Avatar name={l.student.full_name} />}
                title={l.student.full_name}
                subtitle={[l.student.academy?.name, l.student.batch?.name]
                  .filter(Boolean)
                  .join(" · ")}
                right={
                  l.student.status === "pending" ? (
                    <Badge tone="warning" label="Waiting" />
                  ) : undefined
                }
              />
            ))}
            <ListItem
              left={<IconTile name="person-add-outline" size={32} />}
              title="Add another child"
              chevron
              onPress={() =>
                router.push({ pathname: "/join", params: { mode: "child" } })
              }
            />
          </CardList>
        </Section>
      ) : (
        <Section title="My academies">
          <CardList>
            {memberships.map((m) => (
              <ListItem
                key={m.id}
                left={
                  <AcademyLogo
                    url={logoUrl(m.academy?.logo_path)}
                    name={m.academy?.name ?? "Academy"}
                    size={34}
                  />
                }
                title={m.academy?.name ?? "Academy"}
                subtitle={
                  [m.batch?.name, m.level].filter(Boolean).join(" · ") ||
                  undefined
                }
                right={
                  m.status === "pending" ? (
                    <Badge tone="warning" label="Waiting" />
                  ) : undefined
                }
              />
            ))}
            <ListItem
              left={<IconTile name="enter-outline" size={32} />}
              title="Join another academy"
              chevron
              onPress={() => router.push("/join")}
            />
          </CardList>
        </Section>
      )}

      <Section title="Alerts">
        <CardList>
          <Toggle
            title="Fee reminders"
            subtitle="Before and on the due date"
            value={profile?.notify_fees ?? true}
            onChange={(v) => saveProfile({ notify_fees: v })}
          />
          <Toggle
            title="Class updates"
            subtitle="Cancelled classes and missed check-ins"
            value={profile?.notify_class ?? true}
            onChange={(v) => saveProfile({ notify_class: v })}
          />
          {mode === "parent" &&
            kids.flatMap((l) => [
              <Toggle
                key={l.guardianId + "a"}
                title={`${l.student.full_name.split(" ")[0]} missed class`}
                subtitle="Tell me when they didn’t check in"
                value={l.alertAbsent}
                onChange={(v) =>
                  setChildAlert(l.guardianId, { alert_absent: v })
                }
              />,
              <Toggle
                key={l.guardianId + "c"}
                title={`${l.student.full_name.split(" ")[0]} checked in / out`}
                subtitle="Each time they scan at the door"
                value={l.alertCheckout}
                onChange={(v) =>
                  setChildAlert(l.guardianId, { alert_checkout: v })
                }
              />,
            ])}
        </CardList>
      </Section>

      <Section title="More">
        <CardList>
          <ListItem
            left={
              <IconTile name="notifications-outline" tone="neutral" size={32} />
            }
            title="Alerts inbox"
            chevron
            onPress={() => router.push("/notifications")}
          />
          <ListItem
            left={<IconTile name="business-outline" tone="neutral" size={32} />}
            title="I run an academy"
            subtitle="Set up your own academy"
            chevron
            onPress={() => router.push("/academy/new")}
          />
        </CardList>
      </Section>
      <SwitchView />
      <LanguagePicker />
      <SignOutRow />
    </Screen>
  );
}
