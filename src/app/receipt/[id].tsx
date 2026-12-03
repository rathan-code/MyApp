import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";

import {
  AcademyLogo,
  Badge,
  Button,
  ButtonPair,
  Card,
  Divider,
  ErrorBox,
  Loading,
  Row,
  Screen,
  Text,
  useColors,
} from "@/components/ui";
import { logoUrl } from "@/lib/brand";
import { METHOD_LABEL } from "@/lib/fees";
import { formatPhone, formatRupees } from "@/lib/format";
import { formatDate } from "@/lib/attendance";
import { openWhatsApp } from "@/lib/links";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Academy, Payment } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

type Data = {
  p: Payment;
  student: { full_name: string; batch: { name: string } | null } | null;
  due: { title: string } | null;
  academy: Pick<
    Academy,
    "name" | "address" | "logo_path" | "contact_phone" | "payee_name"
  >;
};

const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!,
  );

function receiptHtml(d: Data) {
  const row = (k: string, v: string) =>
    `<tr><td style="color:#5F6E69;padding:6px 0">${esc(k)}</td><td style="text-align:right;font-weight:600">${esc(v)}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#16211E;padding:32px;max-width:520px;margin:auto}
  h1{font-size:20px;margin:0}.muted{color:#5F6E69;font-size:13px}.amt{font-size:32px;font-weight:800;color:#0E7C66;margin:18px 0 4px}
  table{width:100%;border-collapse:collapse;font-size:14px;margin-top:12px}hr{border:none;border-top:1px solid #E4EAE7;margin:16px 0}
  </style></head><body>
  <h1>${esc(d.academy.name)}</h1>
  ${d.academy.address ? `<div class="muted">${esc(d.academy.address)}</div>` : ""}
  ${d.academy.contact_phone ? `<div class="muted">${esc(formatPhone(d.academy.contact_phone))}</div>` : ""}
  <hr/><div class="muted">Fee receipt ${esc(d.p.receipt_no ?? "")}</div>
  <div class="amt">${esc(formatRupees(d.p.amount))}</div><div class="muted">received with thanks</div>
  <table>
  ${row("Student", d.student?.full_name ?? "")}
  ${d.student?.batch ? row("Batch", d.student.batch.name) : ""}
  ${row("For", d.due?.title ?? d.p.note ?? "Fees")}
  ${row("Paid on", formatDate(d.p.paid_on))}
  ${row("Paid by", METHOD_LABEL[d.p.method] + (d.p.ref ? ` · Ref ${d.p.ref}` : ""))}
  </table><hr/><div class="muted">Made with StudioPass</div></body></html>`;
}

export default function Receipt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error } = useLoad(async (): Promise<Data> => {
    const p = must(
      await supabase
        .from("payments")
        .select("*")
        .eq("id", id)
        .single<Payment>(),
    );
    const [student, due, academy] = await Promise.all([
      supabase
        .from("students")
        .select("full_name, batch:batches(name)")
        .eq("id", p.student_id)
        .maybeSingle(),
      p.due_id
        ? supabase.from("dues").select("title").eq("id", p.due_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase
        .from("academies")
        .select("name, address, logo_path, contact_phone, payee_name")
        .eq("id", p.academy_id)
        .single(),
    ]);
    return {
      p,
      student: student.data as Data["student"],
      due: due.data as Data["due"],
      academy: must(academy) as Data["academy"],
    };
  });

  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );
  const { p, student, academy } = data;

  async function pdf() {
    setBusy(true);
    setActionError(null);
    try {
      const html = receiptHtml(data!);
      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync())
          await Sharing.shareAsync(uri, {
            mimeType: "application/pdf",
            dialogTitle: "Fee receipt",
            UTI: "com.adobe.pdf",
          });
      }
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const text = `${academy.name}\nFee receipt ${p.receipt_no ?? ""}\n${formatRupees(p.amount)} received from ${student?.full_name ?? ""} on ${formatDate(p.paid_on)} (${METHOD_LABEL[p.method]}) for ${data.due?.title ?? p.note ?? "fees"}. Thank you!`;

  return (
    <Screen
      footer={
        p.status === "confirmed" ? (
          <ButtonPair>
            <Button
              kind="whatsapp"
              icon="logo-whatsapp"
              title="WhatsApp"
              onPress={() => openWhatsApp(text)}
            />
            <Button
              icon="download-outline"
              title={Platform.OS === "web" ? "Print / PDF" : "Save PDF"}
              loading={busy}
              onPress={pdf}
            />
          </ButtonPair>
        ) : undefined
      }
    >
      <ErrorBox message={error ?? actionError} />
      <Card>
        <Row style={{ alignItems: "center", gap: 12 }}>
          <AcademyLogo
            url={logoUrl(academy.logo_path)}
            name={academy.name}
            size={44}
          />
          <View style={{ flex: 1 }}>
            <Text variant="heading">{academy.name}</Text>
            {academy.address ? (
              <Text variant="small" muted numberOfLines={2}>
                {academy.address}
              </Text>
            ) : null}
          </View>
        </Row>
        <Divider style={{ marginVertical: 14 }} />
        <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="small" muted>
            {p.receipt_no ? `Receipt ${p.receipt_no}` : "Payment"}
          </Text>
          {p.status === "confirmed" ? (
            <Badge tone="success" icon="checkmark" label="Paid" />
          ) : p.status === "pending" ? (
            <Badge tone="info" label="Being checked" />
          ) : (
            <Badge tone="danger" label="Not received" />
          )}
        </Row>
        <Text variant="display" color={c.accent} style={{ marginTop: 6 }}>
          {formatRupees(p.amount)}
        </Text>
        <View style={{ gap: 8, marginTop: 12 }}>
          {[
            ["Student", student?.full_name ?? ""],
            ["Batch", student?.batch?.name ?? "–"],
            ["For", data.due?.title ?? p.note ?? "Fees"],
            ["Paid on", formatDate(p.paid_on)],
            [
              "Paid by",
              `${METHOD_LABEL[p.method]}${p.ref ? ` · Ref ${p.ref}` : ""}`,
            ],
          ].map(([k, v]) => (
            <Row key={k} style={{ justifyContent: "space-between" }}>
              <Text variant="small" muted>
                {k}
              </Text>
              <Text
                variant="label"
                style={{ flexShrink: 1, textAlign: "right" }}
              >
                {v}
              </Text>
            </Row>
          ))}
        </View>
      </Card>
      {p.status === "pending" && (
        <Text variant="small" muted center>
          The academy confirms UPI payments once they see the money. The receipt
          is ready after that.
        </Text>
      )}
    </Screen>
  );
}
