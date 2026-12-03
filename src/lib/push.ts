import Constants, { ExecutionEnvironment } from "expo-constants";
import { router } from "expo-router";
import { Platform } from "react-native";

import { supabase } from "./supabase";
import type { AppNotification } from "./types";

/**
 * Push needs a development or store build: Expo Go on Android can't receive remote push (SDK 53+),
 * and web isn't supported. In those cases alerts still show in the in-app inbox.
 */
export const pushSupported =
  Platform.OS !== "web" &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

let currentToken: string | null = null;

function projectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId
  );
}

/** Asks permission, gets this phone's Expo push token and saves it for the signed-in user */
export async function registerForPush(): Promise<string | null> {
  const id = projectId();
  if (!pushSupported || !id) return null;
  // Loaded lazily so Expo Go never touches the push module
  const Notifications = await import("expo-notifications");
  const Device = await import("expo-device");
  if (!Device.isDevice) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Alerts",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted")
    status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return null;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId: id }))
    .data;
  currentToken = token;
  await supabase.rpc("register_push_token", {
    p_token: token,
    p_platform: Platform.OS,
  });
  return token;
}

/** Stop sending pushes to this phone (on sign out) */
export async function unregisterPush() {
  if (!currentToken) return;
  await supabase.rpc("unregister_push_token", { p_token: currentToken });
  currentToken = null;
}

/** Show pushes while the app is open, and open the right screen when one is tapped */
export async function listenForPushTaps(): Promise<() => void> {
  if (!pushSupported) return () => {};
  const Notifications = await import("expo-notifications");
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  const sub = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      openNotification(
        response.notification.request.content.data as AppNotification["data"],
      );
    },
  );
  return () => sub.remove();
}

/** Go to the screen an alert is about */
export function openNotification(
  data: AppNotification["data"] | null | undefined,
) {
  const t = data?.type;
  if (!data || !t) return router.push("/notifications");
  if (t === "join_request" && data.academy_id)
    return router.push(`/academy/${data.academy_id}/invite`);
  if (t === "payment_check") return router.push("/fees");
  if (t === "lead" && data.academy_id)
    return router.push(`/academy/${data.academy_id}/leads`);
  if (t === "fee") return router.push("/pay");
  if (t === "payment" && data.payment_id)
    return router.push(`/receipt/${data.payment_id}`);
  if (t === "notice" || t === "note") return router.push("/messages");
  if (t === "practice") return router.push("/practice");
  if (data.student_id) return router.push(`/student/${data.student_id}`);
  router.push("/notifications");
}
