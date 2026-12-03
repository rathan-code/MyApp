import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useLocalSearchParams } from "expo-router";
import QRCodeLib from "qrcode";
import { useState } from "react";
import { Alert, Platform, View } from "react-native";
import QRCode from "react-native-qrcode-svg";

import {
  Button,
  ButtonPair,
  Card,
  CardList,
  ErrorBox,
  LinkButton,
  Loading,
  Notice,
  Screen,
  Section,
  Text,
  Toggle,
  useColors,
} from "@/components/ui";
import { checkinQrValue } from "@/lib/links";
import { markQrPrinted } from "@/lib/setup";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Academy } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

/** The check-in poster: one QR for the academy door. Students scan it in the app. */
export default function CheckinQr() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const academy = must(
      await supabase
        .from("academies")
        .select("*")
        .eq("id", id)
        .single<Academy>(),
    );
    let code = (
      await supabase
        .from("academy_checkin_codes")
        .select("code")
        .eq("academy_id", id)
        .maybeSingle()
    ).data?.code as string | undefined;
    if (!code)
      code = must(
        await supabase.rpc("reset_checkin_code", { p_academy_id: id }),
      ) as string;
    return { academy, code };
  });

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );
  const { academy, code } = data;
  const value = checkinQrValue(academy.code, code);

  async function setFlag(
    k: "qr_allow_checkout" | "qr_only_in_window",
    v: boolean,
  ) {
    setActionError(null);
    const { error } = await supabase
      .from("academies")
      .update({ [k]: v })
      .eq("id", id);
    if (error) setActionError(errorMessage(error));
    reload();
  }

  async function print() {
    setBusy("print");
    setActionError(null);
    try {
      const svg = await QRCodeLib.toString(value, {
        type: "svg",
        margin: 1,
        color: { dark: "#16211E", light: "#FFFFFF" },
      });
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        @page{size:A4;margin:0}body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;margin:0;color:#16211E;text-align:center}
        .wrap{padding:56px 48px}.brand{font-weight:800;color:${academy.brand_color ?? "#0E7C66"};font-size:20px;letter-spacing:.5px}
        h1{font-size:44px;margin:18px 0 6px}p{font-size:20px;color:#5F6E69;margin:0}
        .qr{width:420px;height:420px;margin:36px auto 18px;padding:18px;border:6px solid ${academy.brand_color ?? "#0E7C66"};border-radius:28px}
        .qr svg{width:100%;height:100%}.code{font-size:30px;font-weight:800;letter-spacing:8px;margin-top:8px}
        .steps{margin-top:36px;font-size:18px;color:#16211E;line-height:1.7}</style></head><body><div class="wrap">
        <div class="brand">${academy.name.replace(/[<>&]/g, "")}</div>
        <h1>Scan to check in</h1><p>Open StudioPass → Home → Scan to check in</p>
        <div class="qr">${svg}</div>
        <p>No camera? Type this code in the app</p><div class="code">${code}</div>
        <div class="steps">Scan when you arrive${academy.qr_allow_checkout ? " and again when you leave" : ""}.<br/>Your parents get an alert straight away.</div>
        </div></body></html>`;
      if (Platform.OS === "web") await Print.printAsync({ html });
      else {
        const { uri } = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync())
          await Sharing.shareAsync(uri, {
            mimeType: "application/pdf",
            dialogTitle: "Check-in poster",
            UTI: "com.adobe.pdf",
          });
      }
      await markQrPrinted(id);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    const go = async () => {
      setBusy("reset");
      const { error } = await supabase.rpc("reset_checkin_code", {
        p_academy_id: id,
      });
      setBusy(null);
      if (error) setActionError(errorMessage(error));
      reload();
    };
    const msg =
      "The old poster stops working straight away. Print and put up the new one.";
    if (Platform.OS === "web") {
      if (window.confirm(`Make a new QR? ${msg}`)) go();
    } else
      Alert.alert("Make a new QR?", msg, [
        { text: "Cancel", style: "cancel" },
        { text: "Make new QR", style: "destructive", onPress: go },
      ]);
  }

  return (
    <Screen
      footer={
        <ButtonPair>
          <Button
            kind="outline"
            icon="refresh"
            title="New QR"
            loading={busy === "reset"}
            onPress={reset}
          />
          <Button
            icon="print-outline"
            title="Print poster"
            loading={busy === "print"}
            onPress={print}
          />
        </ButtonPair>
      }
    >
      <ErrorBox message={error ?? actionError} />
      <Card style={{ alignItems: "center", paddingVertical: 24 }}>
        <Text variant="heading">Scan to check in</Text>
        <Text variant="small" muted style={{ marginBottom: 16 }}>
          {academy.name}
        </Text>
        <View
          style={{
            padding: 14,
            borderRadius: 22,
            borderWidth: 4,
            borderColor: c.accent,
            backgroundColor: "#fff",
          }}
        >
          <QRCode
            value={value}
            size={210}
            color="#16211E"
            backgroundColor="#FFFFFF"
          />
        </View>
        <Text variant="small" muted style={{ marginTop: 14 }}>
          No camera? Type this code
        </Text>
        <Text variant="title" style={{ letterSpacing: 6 }} selectable>
          {code}
        </Text>
      </Card>
      <Notice tone="accent" icon="bulb-outline">
        <Text variant="small">
          Print it and stick it at the entrance. Students scan it in the app
          when they arrive. Only your students can check in with it.
        </Text>
      </Notice>
      <Section title="Rules">
        <CardList>
          <Toggle
            title="Only during class time"
            subtitle={`From ${academy.checkin_open_before_min} min before start to ${academy.checkin_close_after_min} min after`}
            value={academy.qr_only_in_window}
            onChange={(v) => setFlag("qr_only_in_window", v)}
          />
          <Toggle
            title="Scan again to check out"
            subtitle="Parents see when their child leaves"
            value={academy.qr_allow_checkout}
            onChange={(v) => setFlag("qr_allow_checkout", v)}
          />
        </CardList>
      </Section>
      <View style={{ alignItems: "center" }}>
        <LinkButton
          title="Make a new QR if a photo of it is going around"
          icon="shield-checkmark-outline"
          onPress={reset}
        />
      </View>
    </Screen>
  );
}
