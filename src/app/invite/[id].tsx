import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  AcademyLogo,
  Avatar,
  Button,
  ButtonPair,
  Card,
  EmptyState,
  ErrorBox,
  Row,
  Screen,
  Text,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { logoUrl } from "@/lib/brand";
import { formatDays, formatTime } from "@/lib/format";
import { errorMessage, supabase } from "@/lib/supabase";

/** A parent accepts the academy's invite to follow their child */
export default function AcceptInvite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { childLinks, reload, setMode, setActiveStudentId } = useApp();
  const link = childLinks.find((l) => l.guardianId === id);
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!link)
    return (
      <Screen>
        <EmptyState
          icon="mail-open-outline"
          title="Invite not found"
          text="It may have been accepted already."
        />
      </Screen>
    );
  const s = link.student;

  async function answer(accept: boolean) {
    setBusy(accept ? "yes" : "no");
    setError(null);
    const { error } = await supabase.rpc("accept_guardian_invite", {
      p_guardian_id: id,
      p_accept: accept,
    });
    if (error) {
      setBusy(null);
      return setError(errorMessage(error));
    }
    await reload();
    if (accept) {
      setMode("parent");
      setActiveStudentId(s.id);
    }
    router.dismissTo("/");
  }

  return (
    <Screen
      footer={
        <ButtonPair>
          <Button
            kind="outline"
            title="Not my child"
            loading={busy === "no"}
            onPress={() => answer(false)}
          />
          <Button
            title="Yes, that’s my child"
            loading={busy === "yes"}
            onPress={() => answer(true)}
          />
        </ButtonPair>
      }
    >
      <ErrorBox message={error} />
      <Card style={{ alignItems: "center", paddingVertical: 24, gap: 8 }}>
        <AcademyLogo
          url={logoUrl(s.academy?.logo_path)}
          name={s.academy?.name ?? "Academy"}
          size={60}
        />
        <Text variant="title" center>
          {s.academy?.name}
        </Text>
        <Text muted center>
          added you as a parent of
        </Text>
        <Row style={{ alignItems: "center", gap: 10, marginTop: 6 }}>
          <Avatar name={s.full_name} size={40} />
          <View>
            <Text variant="heading">{s.full_name}</Text>
            {s.batch ? (
              <Text variant="small" muted>
                {`${s.batch.name} · ${formatDays(s.batch.days)} ${formatTime(s.batch.start_time)}`}
              </Text>
            ) : null}
          </View>
        </Row>
      </Card>
      <Text variant="small" muted center>
        You’ll see their fees, attendance and notes from teachers, and get an
        alert if they miss a class.
      </Text>
    </Screen>
  );
}
