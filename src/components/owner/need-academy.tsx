import { router } from "expo-router";

import { Button, EmptyState, Screen } from "@/components/ui";

/** Shown on owner tabs before an academy exists */
export function NeedAcademy() {
  return (
    <Screen>
      <EmptyState
        icon="business-outline"
        title="Set up your academy first"
        text="Create your academy to get a join code, then add batches and fees."
        action={
          <Button
            title="Create academy"
            icon="add"
            onPress={() => router.push("/academy/new")}
          />
        }
      />
    </Screen>
  );
}

/** Fee state of one student this month */
export type FeeState = "paid" | "pending" | "overdue" | "none";
