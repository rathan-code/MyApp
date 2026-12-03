import * as Clipboard from "expo-clipboard";
import { Linking, Platform, Share } from "react-native";

/** Opens WhatsApp with a message ready to send (to one number, or pick a chat when no number) */
export async function openWhatsApp(message: string, phone?: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits;
  const url = `https://wa.me/${to}?text=${encodeURIComponent(message)}`;
  await Linking.openURL(url);
}

export async function callPhone(phone: string) {
  await Linking.openURL(`tel:+${phone.replace(/\D/g, "")}`);
}

/** Share sheet on phones; copies to the clipboard where sharing isn't available */
export async function shareText(message: string): Promise<"shared" | "copied"> {
  if (
    Platform.OS === "web" &&
    !(typeof navigator !== "undefined" && "share" in navigator)
  ) {
    await Clipboard.setStringAsync(message);
    return "copied";
  }
  try {
    await Share.share({ message });
    return "shared";
  } catch {
    await Clipboard.setStringAsync(message);
    return "copied";
  }
}

export async function copyText(text: string) {
  await Clipboard.setStringAsync(text);
}

export type UpiApp = "gpay" | "phonepe" | "paytm" | "any";

export const UPI_APPS: { value: UpiApp; label: string }[] = [
  { value: "gpay", label: "GPay" },
  { value: "phonepe", label: "PhonePe" },
  { value: "paytm", label: "Paytm" },
  { value: "any", label: "Other UPI" },
];

/** A UPI payment link. The money goes straight to the academy's UPI ID. */
export function upiLink(
  app: UpiApp,
  p: { upiId: string; payee: string; amount: number; note: string },
): string {
  const q = `pa=${encodeURIComponent(p.upiId)}&pn=${encodeURIComponent(p.payee)}&am=${p.amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(p.note.slice(0, 50))}`;
  switch (app) {
    case "gpay":
      return `tez://upi/pay?${q}`;
    case "phonepe":
      return `phonepe://pay?${q}`;
    case "paytm":
      return `paytmmp://pay?${q}`;
    default:
      return `upi://pay?${q}`;
  }
}

/** Open a UPI app; falls back to the general UPI chooser when that app isn't installed */
export async function openUpi(
  app: UpiApp,
  p: Parameters<typeof upiLink>[1],
): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    await Linking.openURL(upiLink(app, p));
    return true;
  } catch {
    try {
      await Linking.openURL(upiLink("any", p));
      return true;
    } catch {
      return false;
    }
  }
}

/** The text inside the check-in QR poster */
export function checkinQrValue(academyCode: string, code: string) {
  return `studiopass://checkin?a=${academyCode}&k=${code}`;
}

/** Public trial-booking page for an academy (the app's web version) */
export function bookingLink(academyCode: string) {
  const base =
    process.env.EXPO_PUBLIC_WEB_URL ||
    (Platform.OS === "web" && typeof window !== "undefined"
      ? window.location.origin
      : "https://studiopass.app");
  return `${base.replace(/\/$/, "")}/book/${academyCode}`;
}
