import { router } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";

import { IconButton } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

type Unread = { unread: number; refreshUnread: () => void };
const UnreadContext = createContext<Unread>({
  unread: 0,
  refreshUnread: () => {},
});

export const useUnread = () => useContext(UnreadContext);

/** Keeps the unread alerts count live for the bell in the header */
export function UnreadProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(() => {
    if (!uid) return;
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)
      .then(({ count }) => setUnread(count ?? 0));
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    refreshUnread();
    const channel = supabase
      .channel(`unread-${uid}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${uid}`,
        },
        () => refreshUnread(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [uid, refreshUnread]);

  return (
    <UnreadContext.Provider value={{ unread, refreshUnread }}>
      {children}
    </UnreadContext.Provider>
  );
}

/** Bell with unread count for the header */
export function AlertsButton() {
  const { unread } = useUnread();
  return (
    <IconButton
      icon="notifications-outline"
      label={unread ? `Alerts, ${unread} new` : "Alerts"}
      badge={unread}
      onPress={() => router.push("/notifications")}
    />
  );
}
