import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { View } from "react-native";

import {
  Button,
  ErrorBox,
  Field,
  OptionRow,
  Screen,
  Text,
  type IconName,
} from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ROLE_KEY, useLang, type StringKey } from "@/lib/i18n";
import { errorMessage, supabase } from "@/lib/supabase";
import type { AppRole } from "@/lib/types";

const ROLES: {
  value: AppRole;
  icon: IconName;
  title: StringKey;
  description: StringKey;
}[] = [
  { value: "owner", icon: "business", title: "iRun", description: "ownerDesc" },
  {
    value: "student",
    icon: "body",
    title: "iStudent",
    description: "studentDesc",
  },
  {
    value: "parent",
    icon: "people",
    title: "iParent",
    description: "parentDesc",
  },
];

export default function Onboarding() {
  const { session, refreshProfile, signOut } = useAuth();
  const [lang, t] = useLang();
  const [name, setName] = useState("");
  const [role, setRole] = useState<AppRole | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The role picked on the welcome screen
  useEffect(() => {
    AsyncStorage.getItem(ROLE_KEY)
      .then((r) => {
        if (r === "owner" || r === "student" || r === "parent")
          setRole((cur) => cur ?? r);
      })
      .catch(() => {});
  }, []);

  async function save() {
    if (name.trim().length < 2) return setError(t("enterName"));
    if (!role) return setError(t("pickRole"));
    setBusy(true);
    setError(null);
    const { error } = await supabase
      .from("profiles")
      .insert({
        id: session!.user.id,
        full_name: name.trim(),
        primary_role: role,
        language: lang,
      });
    if (error) {
      setBusy(false);
      return setError(errorMessage(error));
    }
    await refreshProfile();
  }

  return (
    <Screen
      footer={<Button title={t("continue")} onPress={save} loading={busy} />}
    >
      <Text variant="title">{t("setupTitle")}</Text>
      <Field
        label={t("yourName")}
        placeholder="Kiran Kumar"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        autoFocus
      />
      <View style={{ gap: 8 }}>
        <Text variant="caption">{t("howUse")}</Text>
        {ROLES.map((r) => (
          <OptionRow
            key={r.value}
            icon={r.icon}
            title={t(r.title)}
            description={t(r.description)}
            selected={role === r.value}
            onPress={() => setRole(r.value)}
          />
        ))}
      </View>
      <ErrorBox message={error} />
      <Button title={t("otherNumber")} kind="ghost" onPress={signOut} />
    </Screen>
  );
}
