import { View } from "react-native";

import {
  AcademyLogo,
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Loading,
  Row,
  Screen,
  Section,
  Text,
  useColors,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { formatClock } from "@/lib/attendance";
import { logoUrl } from "@/lib/brand";
import { shortDate } from "@/lib/fees";
import { callPhone, openWhatsApp } from "@/lib/links";
import { loadStudentData } from "@/lib/student-data";
import { useLoad } from "@/lib/use-load";

/** Notices from the academy and notes from teachers, newest first */
export default function Messages() {
  const { mode, memberships, children } = useApp();
  const members = mode === "parent" ? children : memberships;
  const c = useColors();
  const { data, loading, error } = useLoad(() => loadStudentData(members));

  if (loading) return <Loading />;

  type Item = {
    id: string;
    at: string;
    title: string;
    body: string;
    from: string;
    logo: string | null;
    kind: "notice" | "note";
  };
  const items: Item[] = [
    ...(data?.notices ?? [])
      .filter((n) =>
        members.some(
          (m) =>
            m.academy?.id === n.academy_id &&
            (!n.batch_id || n.batch_id === m.batch_id),
        ),
      )
      .map((n) => {
        const a = members.find((m) => m.academy?.id === n.academy_id)?.academy;
        return {
          id: n.id,
          at: n.created_at,
          title: n.title,
          body: n.body,
          from: a?.name ?? "Academy",
          logo: a?.logo_path ?? null,
          kind: "notice" as const,
        };
      }),
    ...(data?.notes ?? []).map((n) => {
      const s = members.find((m) => m.id === n.student_id);
      return {
        id: n.id,
        at: n.created_at,
        title: `Note about ${s?.full_name.split(" ")[0] ?? ""}`,
        body: n.body,
        from: n.author_name ?? s?.academy?.name ?? "Teacher",
        logo: null,
        kind: "note" as const,
      };
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const academies = [
    ...new Map(
      members.filter((m) => m.academy).map((m) => [m.academy!.id, m.academy!]),
    ).values(),
  ];

  return (
    <Screen>
      <ErrorBox message={error} />
      {items.length === 0 ? (
        <EmptyState
          icon="chatbox-outline"
          title="No messages yet"
          text="Notices from the academy and notes from teachers show up here."
        />
      ) : (
        items.map((i) => (
          <Card key={i.id}>
            <Row style={{ alignItems: "center", gap: 10, marginBottom: 6 }}>
              {i.kind === "notice" ? (
                <AcademyLogo url={logoUrl(i.logo)} name={i.from} size={30} />
              ) : (
                <Avatar name={i.from} size={30} />
              )}
              <View style={{ flex: 1 }}>
                <Text variant="label" numberOfLines={1}>
                  {i.from}
                </Text>
                <Text variant="small" style={{ color: c.textFaint }}>
                  {`${shortDate(i.at.slice(0, 10))}, ${formatClock(i.at)}${i.kind === "note" ? " · teacher’s note" : ""}`}
                </Text>
              </View>
            </Row>
            <Text variant="label">{i.title}</Text>
            {i.body ? (
              <Text variant="small" muted>
                {i.body}
              </Text>
            ) : null}
          </Card>
        ))
      )}

      {academies.some((a) => a.contact_phone) && (
        <Section title="Talk to the academy">
          {academies
            .filter((a) => a.contact_phone)
            .map((a) => (
              <Card key={a.id} soft>
                <Text variant="label" style={{ marginBottom: 8 }}>
                  {a.name}
                </Text>
                <Row style={{ gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      kind="whatsapp"
                      icon="logo-whatsapp"
                      title="WhatsApp"
                      onPress={() =>
                        openWhatsApp(`Hi ${a.name}, `, a.contact_phone)
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      kind="outline"
                      icon="call-outline"
                      title="Call"
                      onPress={() => callPhone(a.contact_phone!)}
                    />
                  </View>
                </Row>
              </Card>
            ))}
        </Section>
      )}
    </Screen>
  );
}
