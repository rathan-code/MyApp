import { Tabs } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AlertsButton } from "@/components/alerts";
import {
  AcademyLogo,
  Icon,
  Text,
  useColors,
  type IconName,
} from "@/components/ui";
import { Colors, font } from "@/constants/theme";
import { useApp, type Mode } from "@/lib/app-state";
import { logoUrl } from "@/lib/brand";

/** Which tabs each view has, in order (from the design) */
const TABS: Record<Mode, string[]> = {
  owner: ["index", "members", "fees", "attendance", "more"],
  student: ["index", "pay", "attendance", "practice", "me"],
  parent: ["index", "pay", "attendance", "messages", "me"],
};

const META: Record<
  string,
  { title: string; icon: IconName; iconOn: IconName }
> = {
  index: { title: "Home", icon: "home-outline", iconOn: "home" },
  members: { title: "Members", icon: "people-outline", iconOn: "people" },
  fees: { title: "Fees", icon: "card-outline", iconOn: "card" },
  pay: { title: "Pay", icon: "card-outline", iconOn: "card" },
  attendance: {
    title: "Attendance",
    icon: "calendar-outline",
    iconOn: "calendar",
  },
  more: {
    title: "More",
    icon: "ellipsis-horizontal",
    iconOn: "ellipsis-horizontal",
  },
  practice: {
    title: "Practice",
    icon: "musical-notes-outline",
    iconOn: "musical-notes",
  },
  messages: { title: "Messages", icon: "chatbox-outline", iconOn: "chatbox" },
  me: { title: "Me", icon: "person-outline", iconOn: "person" },
};

export default function TabsLayout() {
  const { mode } = useApp();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const visible = TABS[mode];

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: Colors.background },
        headerTitleAlign: "left",
        headerTitleStyle: {
          ...font("700"),
          fontSize: 16.5,
          color: Colors.text,
        },
        headerRight: () => (
          <View style={{ paddingRight: 8 }}>
            <AlertsButton />
          </View>
        ),
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: "#93A19C",
        tabBarLabelStyle: { ...font("600"), fontSize: 10.5 },
        tabBarStyle: {
          height: 60 + insets.bottom,
          paddingTop: 6,
          borderTopColor: Colors.border,
          backgroundColor: Colors.background,
        },
        sceneStyle: { backgroundColor: Colors.background },
      }}
    >
      {Object.keys(META).map((name) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: META[name]!.title,
            href: visible.includes(name) ? undefined : null,
            tabBarIcon: ({ color, focused }) => (
              <Icon
                name={focused ? META[name]!.iconOn : META[name]!.icon}
                size={21}
                color={color as string}
              />
            ),
            ...(name === "index" && mode === "owner"
              ? { headerTitle: () => <AcademySwitcher /> }
              : {}),
          }}
        />
      ))}
    </Tabs>
  );
}

/** Owner header: the academy name; tap to switch when you run more than one */
export function AcademySwitcher() {
  const { team, academy, setAcademyId } = useApp();
  const [open, setOpen] = useState(false);
  const c = useColors();
  if (!academy) return <Text variant="heading">StudioPass</Text>;
  const many = team.length > 1;
  return (
    <>
      <Pressable
        accessibilityRole={many ? "button" : undefined}
        accessibilityLabel={
          many ? `${academy.name}, switch academy` : academy.name
        }
        disabled={!many}
        onPress={() => setOpen(true)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          maxWidth: 260,
        }}
      >
        <AcademyLogo
          url={logoUrl(academy.logo_path)}
          name={academy.name}
          size={28}
        />
        <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
          {academy.name}
        </Text>
        {many ? (
          <Icon name="chevron-down" size={16} color={c.textSecondary} />
        ) : null}
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          style={styles.scrim}
          onPress={() => setOpen(false)}
          accessibilityLabel="Close"
        >
          <View style={styles.sheet}>
            <Text variant="caption" style={{ marginBottom: 6 }}>
              Switch academy
            </Text>
            {team.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => {
                  setAcademyId(a.id);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.option,
                  pressed && { backgroundColor: c.backgroundElement },
                ]}
              >
                <AcademyLogo
                  url={logoUrl(a.logo_path)}
                  name={a.name}
                  size={32}
                />
                <View style={{ flex: 1 }}>
                  <Text variant="label">{a.name}</Text>
                  <Text variant="small" muted>
                    {a.isOwner ? "Owner" : "Staff"}
                  </Text>
                </View>
                {a.id === academy.id ? (
                  <Icon name="checkmark-circle" color={c.accent} />
                ) : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: "rgba(20, 33, 29, 0.35)",
    justifyContent: "flex-start",
    paddingTop: 80,
    paddingHorizontal: 16,
  },
  sheet: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    maxWidth: 420,
    width: "100%",
    alignSelf: "center",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
});
