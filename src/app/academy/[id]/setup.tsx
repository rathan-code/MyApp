import { router, useLocalSearchParams } from "expo-router";

import {
  Button,
  Card,
  ErrorBox,
  Loading,
  ProgressBar,
  Screen,
  Steps,
  Text,
} from "@/components/ui";
import { loadAcademyCore } from "@/lib/academy-data";
import { qrPrinted, setupSteps } from "@/lib/setup";
import { useLoad } from "@/lib/use-load";

/** The new-owner checklist */
export default function Setup() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error } = useLoad(async () => {
    const [core, printed] = await Promise.all([
      loadAcademyCore(id),
      qrPrinted(id),
    ]);
    return { ...core, printed };
  });
  if (loading) return <Loading />;
  if (!data)
    return (
      <Screen>
        <ErrorBox message={error} />
      </Screen>
    );

  const steps = setupSteps(
    data.academy,
    data.batches,
    data.plans,
    data.students.filter((s) => s.status === "approved").length,
    data.printed,
  );
  const done = steps.filter((s) => s.state === "done").length;

  return (
    <Screen
      footer={
        <Button
          kind="outline"
          title="Go to dashboard"
          onPress={() => router.dismissTo("/")}
        />
      }
    >
      <Card soft>
        <Text variant="heading">{`Welcome, ${data.academy.name}`}</Text>
        <Text variant="small" muted style={{ marginBottom: 10 }}>
          {`A few steps and you’re collecting fees and taking attendance. ${done} of ${steps.length} done.`}
        </Text>
        <ProgressBar value={done / steps.length} />
      </Card>
      <Card>
        <Steps steps={steps} />
      </Card>
      <Text variant="small" muted center>
        {`Your academy code is ${data.academy.code}. Students and parents use it to join.`}
      </Text>
    </Screen>
  );
}
