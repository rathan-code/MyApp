import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Redirect } from "expo-router";
import {
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
} from "react-native";

import {
  Button,
  ErrorBox,
  Field,
  Screen,
  Text,
  useColors,
} from "@/components/ui";
import { Colors, font } from "@/constants/theme";
import { formatPhone, normalizeIndianPhone } from "@/lib/format";
import { useLang, welcomeSeen } from "@/lib/i18n";
import { errorMessage, supabase } from "@/lib/supabase";

const CODE_LENGTH = 6;

/** Opened directly (signed out, nothing before it)? Start at the welcome screen instead. */
export default function SignIn() {
  if (!welcomeSeen()) return <Redirect href="/welcome" />;
  return <SignInForm />;
}

/** One login for all roles: phone number, then the code from the SMS */
function SignInForm() {
  const [, t] = useLang();
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState<string | null>(null); // set once the code is sent
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function sendCode() {
    const normalized = normalizeIndianPhone(phoneInput);
    if (!normalized) return setError(t("badPhone"));
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ phone: normalized });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setPhone(normalized);
    setWait(30);
  }

  async function verify(value = code) {
    if (!phone) return;
    if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(value))
      return setError(t("badCode"));
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({
      phone,
      token: value,
      type: "sms",
    });
    setBusy(false);
    if (error)
      setError(
        /expired|invalid/i.test(error.message)
          ? t("wrongCode")
          : errorMessage(error),
      );
    // On success the app moves on by itself
  }

  return (
    <Screen
      footer={
        phone ? (
          <Button title={t("verify")} onPress={() => verify()} loading={busy} />
        ) : (
          <Button title={t("sendCode")} onPress={sendCode} loading={busy} />
        )
      }
    >
      <View style={{ gap: 4, marginTop: 4 }}>
        <Text variant="title">{phone ? t("enterCode") : t("enterPhone")}</Text>
        <Text muted>
          {phone ? (
            <>
              {t("sentTo")}{" "}
              <Text bold>{formatPhone(phone.replace("+", ""))}</Text>
            </>
          ) : (
            t("sendCodeNote")
          )}
        </Text>
      </View>

      {!phone ? (
        <Field
          label={t("mobile")}
          prefix="+91"
          placeholder="98480 12345"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          value={phoneInput}
          onChangeText={setPhoneInput}
          onSubmitEditing={sendCode}
          maxLength={14}
          autoFocus
        />
      ) : (
        <>
          <CodeBoxes
            value={code}
            onChange={(v) => {
              setCode(v);
              if (v.length === CODE_LENGTH) verify(v);
            }}
          />
          <View
            style={{ flexDirection: "row", justifyContent: "space-between" }}
          >
            <Pressable
              onPress={() => {
                setPhone(null);
                setCode("");
                setError(null);
              }}
              hitSlop={8}
            >
              <Text variant="label" color={Colors.accent}>
                {t("changeNumber")}
              </Text>
            </Pressable>
            {wait > 0 ? (
              <Text
                variant="small"
                muted
              >{`${t("resendIn")} 0:${String(wait).padStart(2, "0")}`}</Text>
            ) : (
              <Pressable onPress={sendCode} hitSlop={8} disabled={busy}>
                <Text variant="label" color={Colors.accent}>
                  {t("resend")}
                </Text>
              </Pressable>
            )}
          </View>
        </>
      )}
      <ErrorBox message={error} />
    </Screen>
  );
}

/** Six boxes that show the code as it's typed (one hidden input underneath) */
function CodeBoxes({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const c = useColors();
  const [focused, setFocused] = useState(true);
  return (
    <Pressable
      onPress={() => input.current?.focus()}
      accessibilityLabel="Code"
      style={{ marginVertical: 6 }}
    >
      <View style={styles.boxes}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const active =
            focused &&
            (i === value.length ||
              (i === CODE_LENGTH - 1 && value.length === CODE_LENGTH));
          return (
            <View
              key={i}
              style={[
                styles.box,
                { borderColor: active || value[i] ? c.accent : c.border },
              ]}
            >
              <RNText style={[font("800"), { fontSize: 20, color: c.text }]}>
                {value[i] ?? ""}
              </RNText>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) =>
          onChange(v.replace(/\D/g, "").slice(0, CODE_LENGTH))
        }
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        autoFocus
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel="6-digit code"
        style={styles.hidden}
        caretHidden
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: "row", gap: 8, justifyContent: "center" },
  box: {
    width: 44,
    height: 52,
    borderWidth: 1.5,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  hidden: {
    position: "absolute",
    opacity: 0.011,
    width: "100%",
    height: "100%",
    color: "transparent",
  },
});
