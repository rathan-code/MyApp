import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Platform, Pressable, View } from "react-native";

import {
  AcademyLogo,
  Badge,
  Button,
  Card,
  CardList,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  Icon,
  IconButton,
  ListItem,
  Loading,
  Notice,
  Row,
  Screen,
  Section,
  Text,
  useColors,
} from "@/components/ui";
import { useApp, type Membership } from "@/lib/app-state";
import { logoUrl } from "@/lib/brand";
import { METHOD_LABEL, duePill, shortDate } from "@/lib/fees";
import { formatRupees } from "@/lib/format";
import { UPI_APPS, copyText, openUpi, type UpiApp } from "@/lib/links";
import { loadStudentData, openDues } from "@/lib/student-data";
import { errorMessage, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

export default function Pay() {
  const { mode, memberships, children, activeStudent } = useApp();
  const members = mode === "parent" ? children : memberships;
  const c = useColors();
  const { data, loading, error, reload } = useLoad(() =>
    loadStudentData(members),
  );

  // Fees are paid to one academy at a time (its own UPI ID)
  const academies = useMemo(() => {
    const map = new Map<string, NonNullable<Membership["academy"]>>();
    members.forEach(
      (m) =>
        m.academy &&
        m.status === "approved" &&
        map.set(m.academy.id, m.academy),
    );
    return [...map.values()];
  }, [members]);
  const [academyId, setAcademyId] = useState<string | null>(null);
  const academy =
    academies.find((a) => a.id === academyId) ??
    academies.find((a) => a.id === activeStudent?.academy?.id) ??
    academies[0] ??
    null;

  const dues = openDues(data).filter(
    (d) =>
      members.find((m) => m.id === d.due.student_id)?.academy?.id ===
      academy?.id,
  );
  const payable = dues.filter((d) => d.pendingCheck < d.balance);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [app, setApp] = useState<UpiApp>("gpay");
  const [stageOf, setStageOf] = useState<{
    academy: string | null;
    stage: "pick" | "confirm";
  }>({ academy: null, stage: "pick" });
  const stage =
    stageOf.academy === (academy?.id ?? null) ? stageOf.stage : "pick";
  const setStage = (s: "pick" | "confirm") =>
    setStageOf({ academy: academy?.id ?? null, stage: s });
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!members.length) {
    return (
      <Screen>
        <EmptyState
          icon="card-outline"
          title="No fees yet"
          text={
            mode === "parent"
              ? "Add your child to an academy to see and pay their fees."
              : "Join an academy to see and pay your fees."
          }
        />
      </Screen>
    );
  }
  if (loading) return <Loading />;

  const chosen = payable.filter((d) => picked[d.due.id] ?? true);
  const total = chosen.reduce((n, d) => n + d.balance - d.pendingCheck, 0);
  const nameOf = (studentId: string) =>
    members.find((m) => m.id === studentId)?.full_name.split(" ")[0] ?? "";
  const many = new Set(dues.map((d) => d.due.student_id)).size > 1;
  const note =
    chosen.length === 1
      ? `${chosen[0]!.due.title} ${nameOf(chosen[0]!.due.student_id)}`
      : `${chosen.length} fees ${chosen
          .map((d) => nameOf(d.due.student_id))
          .filter((v, i, a) => a.indexOf(v) === i)
          .join(" ")}`;

  async function pay() {
    if (!academy?.upi_id) return;
    setActionError(null);
    const opened = await openUpi(app, {
      upiId: academy.upi_id,
      payee: academy.payee_name || academy.name,
      amount: total,
      note,
    });
    if (!opened && Platform.OS !== "web")
      setActionError(
        "Couldn’t open a UPI app. Copy the UPI ID and pay from any UPI app.",
      );
    setStage("confirm");
  }

  async function claim() {
    setBusy(true);
    setActionError(null);
    const { error } = await supabase.rpc("claim_upi_payment", {
      p_due_ids: chosen.map((d) => d.due.id),
      p_ref: ref.trim() || undefined,
    });
    setBusy(false);
    if (error) return setActionError(errorMessage(error));
    setStage("pick");
    setRef("");
    reload();
  }

  const history = (data?.payments ?? [])
    .filter((p) => p.academy_id === academy?.id)
    .slice(0, 20);

  return (
    <Screen>
      <ErrorBox message={error ?? actionError} />
      {academies.length > 1 && (
        <Row style={{ flexWrap: "wrap", gap: 6 }}>
          {academies.map((a) => (
            <Pressable
              key={a.id}
              onPress={() => setAcademyId(a.id)}
              style={{
                flexDirection: "row",
                gap: 6,
                alignItems: "center",
                padding: 6,
                paddingRight: 10,
                borderRadius: 12,
                borderWidth: 1.5,
                borderColor: a.id === academy?.id ? c.accent : c.border,
                backgroundColor:
                  a.id === academy?.id ? c.accentSoft : c.background,
              }}
            >
              <AcademyLogo url={logoUrl(a.logo_path)} name={a.name} size={22} />
              <Text variant="label" style={{ fontSize: 13 }}>
                {a.name}
              </Text>
            </Pressable>
          ))}
        </Row>
      )}

      {dues.length === 0 ? (
        <Card tone="success">
          <Row style={{ alignItems: "center", gap: 10 }}>
            <Icon name="checkmark-circle" color={c.success} size={24} />
            <View style={{ flex: 1 }}>
              <Text variant="label">All fees paid</Text>
              <Text variant="small" muted>
                {`Nothing due at ${academy?.name ?? "your academy"} right now.`}
              </Text>
            </View>
          </Row>
        </Card>
      ) : (
        <>
          <Section
            title={many ? "Fees to pay (tap to include)" : "Fees to pay"}
          >
            <CardList>
              {dues.map((d) => {
                const checking = d.pendingCheck >= d.balance;
                const on = !checking && (picked[d.due.id] ?? true);
                const pill = duePill(d);
                return (
                  <ListItem
                    key={d.due.id}
                    left={
                      <Icon
                        name={
                          checking
                            ? "time-outline"
                            : on
                              ? "checkbox"
                              : "square-outline"
                        }
                        size={22}
                        color={checking ? c.info : on ? c.accent : c.textFaint}
                      />
                    }
                    title={
                      many
                        ? `${nameOf(d.due.student_id)} · ${d.due.title}`
                        : d.due.title
                    }
                    subtitle={
                      <Row style={{ gap: 6, marginTop: 2 }}>
                        <Badge {...pill} />
                        {d.lateFee > 0 && (
                          <Badge
                            tone="danger"
                            label={`incl. ${formatRupees(d.lateFee)} late fee`}
                          />
                        )}
                      </Row>
                    }
                    right={
                      <Text variant="label">{formatRupees(d.balance)}</Text>
                    }
                    onPress={
                      checking
                        ? undefined
                        : () => setPicked((p) => ({ ...p, [d.due.id]: !on }))
                    }
                  />
                );
              })}
            </CardList>
          </Section>

          {payable.length > 0 &&
            (academy?.upi_id ? (
              stage === "pick" ? (
                <Card tone="coral">
                  <Text variant="small" muted>
                    Total
                  </Text>
                  <Text variant="amount">{formatRupees(total)}</Text>
                  <Text variant="small" muted style={{ marginBottom: 10 }}>
                    {`Goes straight to ${academy.payee_name || academy.name} by UPI`}
                  </Text>
                  <Chips options={UPI_APPS} value={app} onChange={setApp} />
                  <Button
                    kind="pay"
                    title={
                      total > 0
                        ? `Pay ${formatRupees(total)} with ${UPI_APPS.find((u) => u.value === app)!.label}`
                        : "Pick a fee to pay"
                    }
                    disabled={total <= 0}
                    onPress={pay}
                    style={{ marginTop: 12 }}
                  />
                  <Row style={{ alignItems: "center", marginTop: 10, gap: 6 }}>
                    <Text variant="small" muted style={{ flex: 1 }} selectable>
                      {`UPI ID: ${academy.upi_id}`}
                    </Text>
                    <IconButton
                      icon={copied ? "checkmark" : "copy-outline"}
                      label="Copy UPI ID"
                      size={18}
                      onPress={async () => {
                        await copyText(academy.upi_id!);
                        setCopied(true);
                      }}
                    />
                  </Row>
                  {Platform.OS === "web" && (
                    <Text variant="small" muted>
                      On a computer: pay this UPI ID from your phone, then tap
                      below.
                    </Text>
                  )}
                  {Platform.OS === "web" && (
                    <Button
                      kind="outline"
                      small
                      title="I’ve paid"
                      onPress={() => setStage("confirm")}
                      style={{ marginTop: 8 }}
                    />
                  )}
                </Card>
              ) : (
                <Card>
                  <Text variant="heading">Did the payment go through?</Text>
                  <Text variant="small" muted style={{ marginBottom: 10 }}>
                    {`Tell ${academy.name} you paid ${formatRupees(total)}. They confirm when they see it, then you get a receipt.`}
                  </Text>
                  <Field
                    label="UPI reference (optional)"
                    hint="The 12-digit UTR number from your UPI app helps them find it"
                    value={ref}
                    onChangeText={setRef}
                    keyboardType="number-pad"
                    maxLength={30}
                  />
                  <Row style={{ gap: 8, marginTop: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Button
                        kind="outline"
                        title="Not yet"
                        onPress={() => setStage("pick")}
                      />
                    </View>
                    <View style={{ flex: 1.4 }}>
                      <Button
                        title="Yes, I’ve paid"
                        loading={busy}
                        onPress={claim}
                      />
                    </View>
                  </Row>
                </Card>
              )
            ) : (
              <Notice tone="warning" icon="cash-outline">
                <Text variant="label">Pay at the academy</Text>
                <Text variant="small" muted>
                  {`${academy?.name ?? "Your academy"} hasn’t added a UPI ID yet. Pay by cash or ask them how to pay; they’ll record it and you’ll get a receipt.`}
                </Text>
              </Notice>
            ))}
          <Notice tone="neutral" icon="card-outline">
            <Text variant="small" muted>
              Card, netbanking and AutoPay are coming later.
            </Text>
          </Notice>
        </>
      )}

      {history.length > 0 && (
        <Section title="Payment history">
          <CardList>
            {history.map((p) => (
              <ListItem
                key={p.id}
                left={
                  <Icon
                    name={
                      p.status === "confirmed"
                        ? "receipt-outline"
                        : p.status === "pending"
                          ? "time-outline"
                          : "close-circle-outline"
                    }
                    size={20}
                    color={p.status === "rejected" ? c.danger : c.textSecondary}
                  />
                }
                title={`${formatRupees(p.amount)} · ${METHOD_LABEL[p.method]}`}
                subtitle={`${shortDate(p.paid_on)}${many ? ` · ${nameOf(p.student_id)}` : ""}${p.receipt_no ? ` · ${p.receipt_no}` : ""}`}
                right={
                  p.status === "confirmed" ? (
                    <Badge tone="success" label="Receipt" />
                  ) : p.status === "pending" ? (
                    <Badge tone="info" label="Checking" />
                  ) : (
                    <Badge tone="danger" label="Not received" />
                  )
                }
                onPress={
                  p.status === "confirmed"
                    ? () => router.push(`/receipt/${p.id}`)
                    : undefined
                }
              />
            ))}
          </CardList>
        </Section>
      )}
    </Screen>
  );
}
