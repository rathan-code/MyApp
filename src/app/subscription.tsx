import {
  Badge,
  Card,
  CardList,
  Icon,
  ListItem,
  Notice,
  Row,
  Screen,
  Section,
  Text,
  useColors,
} from "@/components/ui";

const INCLUDED = [
  "Unlimited students and batches",
  "Fee tracking, UPI payments and receipts",
  "Automatic fee reminders",
  "QR check-in and attendance alerts to parents",
  "Notices, trial leads and practice music",
];

/** StudioPass's own plan for the academy (sold on the website, never in the app) */
export default function Subscription() {
  const c = useColors();
  return (
    <Screen>
      <Card tone="accent">
        <Row style={{ alignItems: "center", justifyContent: "space-between" }}>
          <Text variant="heading">Pilot plan</Text>
          <Badge tone="success" label="Active" />
        </Row>
        <Text variant="amount">₹0</Text>
        <Text variant="small" muted>
          Free while we run the pilot with a few studios. We’ll tell you well
          before anything changes.
        </Text>
      </Card>
      <Section title="What you get">
        <CardList>
          {INCLUDED.map((i) => (
            <ListItem
              key={i}
              left={<Icon name="checkmark-circle" color={c.success} />}
              title={i}
            />
          ))}
        </CardList>
      </Section>
      <Notice tone="neutral" icon="globe-outline">
        <Text variant="small" muted>
          Paid plans will be on the StudioPass website, not inside the app. Fees
          your students pay you are always yours; StudioPass takes nothing from
          them.
        </Text>
      </Notice>
    </Screen>
  );
}
