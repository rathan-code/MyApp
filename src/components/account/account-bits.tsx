import { router } from "expo-router";
import { useState } from "react";

import {
  CardList,
  IconTile,
  ListItem,
  OptionRow,
  Section,
  Segmented,
  Text,
  useColors,
} from "@/components/ui";
import { MODE_LABEL, useApp, type Mode } from "@/lib/app-state";
import { useAuth } from "@/lib/auth";
import { LANGS, setLang, useLang, type Lang } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

const MODE_TEXT: Record<Mode, string> = {
  owner: "Fees, attendance and students of your academy",
  student: "Your classes, fees and practice",
  parent: "Your children’s classes and fees",
};

/** Switch between owner, student and parent views (when you have more than one) */
export function SwitchView() {
  const { modes, mode, setMode } = useApp();
  if (modes.length < 2) return null;
  return (
    <Section title="Switch view">
      {modes.map((m) => (
        <OptionRow
          key={m}
          icon={
            m === "owner"
              ? "business-outline"
              : m === "parent"
                ? "people-outline"
                : "person-outline"
          }
          title={m === "owner" ? "Academy (owner)" : MODE_LABEL[m]}
          description={MODE_TEXT[m]}
          selected={m === mode}
          onPress={() => {
            setMode(m);
            router.replace("/");
          }}
        />
      ))}
    </Section>
  );
}

/** App language (saved on the profile too) */
export function LanguagePicker() {
  const [lang] = useLang();
  const { session } = useAuth();
  return (
    <Section title="Language">
      <Segmented
        options={LANGS}
        value={lang}
        onChange={(l: Lang) => {
          setLang(l);
          if (session)
            supabase
              .from("profiles")
              .update({ language: l })
              .eq("id", session.user.id)
              .then(() => {});
        }}
      />
      <Text variant="small" muted>
        Telugu and Hindi cover the first screens for now. More is coming.
      </Text>
    </Section>
  );
}

export function SignOutRow() {
  const { signOut } = useAuth();
  const c = useColors();
  const [busy, setBusy] = useState(false);
  return (
    <CardList>
      <ListItem
        left={<IconTile name="log-out-outline" tone="danger" size={32} />}
        title={busy ? "Signing out…" : "Sign out"}
        titleColor={c.danger}
        onPress={async () => {
          setBusy(true);
          await signOut();
        }}
      />
    </CardList>
  );
}
