import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";

import type { StepState } from "@/components/ui";
import { formatRupees } from "./format";
import { ordinal } from "./fees";
import type { Academy, Batch, FeePlan } from "./types";

const qrKey = (id: string) => `studiopass.qrPrinted.${id}`;

export async function markQrPrinted(academyId: string) {
  await AsyncStorage.setItem(qrKey(academyId), "1").catch(() => {});
}

export async function qrPrinted(academyId: string): Promise<boolean> {
  return (
    (await AsyncStorage.getItem(qrKey(academyId)).catch(() => null)) === "1"
  );
}

export type SetupStep = {
  title: string;
  subtitle: string;
  state: StepState;
  onPress: () => void;
};

/** The new-owner checklist (setup guide) */
export function setupSteps(
  a: Pick<Academy, "id" | "upi_id" | "gateway_status" | "default_due_day">,
  batches: Batch[],
  plans: FeePlan[],
  studentCount: number,
  printed: boolean,
): SetupStep[] {
  const feesSet =
    plans.length > 0 ||
    (batches.length > 0 && batches.every((b) => b.monthly_fee > 0));
  const firstFee = plans[0]
    ? `${plans[0].name} · ${formatRupees(plans[0].amount)}`
    : batches.find((b) => b.monthly_fee > 0)
      ? `Monthly ${formatRupees(batches.find((b) => b.monthly_fee > 0)!.monthly_fee)}, due on the ${ordinal(a.default_due_day)}`
      : "Monthly, quarterly, class packs";
  const steps = [
    {
      title: "Create batches",
      subtitle: batches.length
        ? `${batches.length} ${batches.length === 1 ? "batch" : "batches"} added`
        : "Your class groups with days and times",
      done: batches.length > 0,
      onPress: () => router.push(`/academy/${a.id}/batch-new`),
    },
    {
      title: "Set fee plans",
      subtitle: firstFee,
      done: feesSet,
      onPress: () => router.push(`/academy/${a.id}/fee-plans`),
    },
    {
      title: "Add your UPI ID",
      subtitle: a.upi_id ? a.upi_id : "Students can pay you straight away",
      done: !!a.upi_id,
      onPress: () => router.push(`/academy/${a.id}/payments-setup`),
    },
    {
      title: "Add students",
      subtitle: studentCount
        ? `${studentCount} added · invite more or add by hand`
        : "Share your code, or add them yourself",
      done: studentCount > 0,
      onPress: () => router.push(`/academy/${a.id}/invite`),
    },
    {
      title: "Print the check-in QR",
      subtitle: "Stick it near the entrance",
      done: printed,
      onPress: () => router.push(`/academy/${a.id}/qr`),
    },
    {
      title: "Turn on online payments",
      subtitle:
        a.gateway_status === "live"
          ? "Pay links are on"
          : "Optional · card and netbanking (later)",
      done: a.gateway_status === "live",
      onPress: () => router.push(`/academy/${a.id}/payments-setup`),
    },
  ];
  const firstOpen = steps.findIndex((s) => !s.done);
  return steps.map((s, i) => ({
    title: s.title,
    subtitle: s.subtitle,
    onPress: s.onPress,
    state: s.done ? "done" : i === firstOpen ? "now" : "todo",
  }));
}
