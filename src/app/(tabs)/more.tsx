import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  LanguagePicker,
  SignOutRow,
  SwitchView,
} from "@/components/account/account-bits";
import { NeedAcademy } from "@/components/owner/need-academy";
import {
  AcademyLogo,
  Badge,
  Card,
  CardList,
  IconButton,
  IconTile,
  ListItem,
  Row,
  Screen,
  Section,
  Text,
  useColors,
  type IconName,
  type Tone,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { useAuth } from "@/lib/auth";
import { logoUrl } from "@/lib/brand";
import { formatPhone } from "@/lib/format";
import { copyText, shareText } from "@/lib/links";

type Item = {
  icon: IconName;
  tone?: Tone;
  title: string;
  subtitle?: string;
  href: string;
  ownerOnly?: boolean;
};

export default function More() {
  const { academy, team } = useApp();
  const { profile } = useAuth();
  const c = useColors();
  const [copied, setCopied] = useState(false);
  if (!academy) {
    return (
      <>
        <NeedAcademy />
      </>
    );
  }
  const a = `/academy/${academy.id}`;

  const groups: { title: string; items: Item[] }[] = [
    {
      title: "Students",
      items: [
        {
          icon: "person-add-outline",
          title: "Invite or add students",
          subtitle: "Code, join requests, add by hand",
          href: `${a}/invite`,
        },
        {
          icon: "qr-code-outline",
          title: "Check-in QR poster",
          subtitle: "Print it and stick it at the door",
          href: `${a}/qr`,
        },
        {
          icon: "megaphone-outline",
          title: "Notices",
          subtitle: "Holiday, event, fee news to everyone",
          href: `${a}/notices`,
        },
        {
          icon: "sparkles-outline",
          title: "Trial leads",
          subtitle: "People who booked a free trial",
          href: `${a}/leads`,
        },
        {
          icon: "musical-notes-outline",
          title: "Practice music",
          subtitle: "Song bits students can loop at home",
          href: `${a}/practice`,
        },
      ],
    },
    {
      title: "Fees and money",
      items: [
        {
          icon: "pricetags-outline",
          title: "Fee plans",
          subtitle: "Monthly, quarterly, class packs",
          href: `${a}/fee-plans`,
          ownerOnly: true,
        },
        {
          icon: "wallet-outline",
          title: "Payment setup",
          subtitle: academy.upi_id ?? "Add your UPI ID",
          href: `${a}/payments-setup`,
          ownerOnly: true,
        },
        {
          icon: "notifications-outline",
          title: "Fee reminders",
          subtitle: "When StudioPass nudges for you",
          href: `${a}/reminders`,
          ownerOnly: true,
        },
        {
          icon: "bar-chart-outline",
          title: "Reports",
          subtitle: "Collected vs pending, attendance",
          href: `${a}/reports`,
        },
      ],
    },
    {
      title: "Academy",
      items: [
        {
          icon: "list-outline",
          title: "Setup guide",
          href: `${a}/setup`,
          ownerOnly: true,
        },
        {
          icon: "business-outline",
          title: "Academy profile",
          subtitle: "Name, address, contact, check-in times",
          href: `${a}/profile`,
          ownerOnly: true,
        },
        {
          icon: "color-palette-outline",
          title: "Logo and colour",
          href: `${a}/branding`,
          ownerOnly: true,
        },
        {
          icon: "people-circle-outline",
          title: "Staff",
          subtitle: "Trainers who can mark attendance",
          href: `${a}/staff`,
          ownerOnly: true,
        },
        {
          icon: "ribbon-outline",
          title: "StudioPass plan",
          subtitle: "Free during the pilot",
          href: "/subscription",
          ownerOnly: true,
        },
      ],
    },
  ];

  return (
    <Screen>
      <Card>
        <Row style={{ alignItems: "center", gap: 12 }}>
          <AcademyLogo
            url={logoUrl(academy.logo_path)}
            name={academy.name}
            size={48}
          />
          <View style={{ flex: 1 }}>
            <Text variant="heading" numberOfLines={1}>
              {academy.name}
            </Text>
            <Text variant="small" muted>
              {academy.isOwner ? "Owner" : "Staff"}
              {profile?.phone ? ` · ${formatPhone(profile.phone)}` : ""}
            </Text>
          </View>
        </Row>
        <Row style={{ alignItems: "center", marginTop: 12, gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text variant="small" muted>
              Academy code
            </Text>
            <Text variant="title" style={{ letterSpacing: 3 }} selectable>
              {academy.code}
            </Text>
          </View>
          {copied ? (
            <Badge tone="success" label="Copied" icon="checkmark" />
          ) : null}
          <IconButton
            icon="copy-outline"
            label="Copy code"
            filled
            onPress={async () => {
              await copyText(academy.code);
              setCopied(true);
            }}
          />
          <IconButton
            icon="share-social-outline"
            label="Share code"
            filled
            onPress={async () => {
              const r = await shareText(
                `Join ${academy.name} on StudioPass. Open the app, tap “Join an academy” and enter code ${academy.code}.`,
              );
              if (r === "copied") setCopied(true);
            }}
          />
        </Row>
      </Card>

      {groups.map((g) => {
        const items = g.items.filter((i) => academy.isOwner || !i.ownerOnly);
        if (!items.length) return null;
        return (
          <Section key={g.title} title={g.title}>
            <CardList>
              {items.map((i) => (
                <ListItem
                  key={i.title}
                  left={
                    <IconTile
                      name={i.icon}
                      tone={i.tone ?? "accent"}
                      size={32}
                    />
                  }
                  title={i.title}
                  subtitle={i.subtitle}
                  chevron
                  onPress={() => router.push(i.href as never)}
                />
              ))}
            </CardList>
          </Section>
        );
      })}

      <Section title="Account">
        <CardList>
          <ListItem
            left={
              <IconTile name="notifications-outline" tone="neutral" size={32} />
            }
            title="Alerts"
            chevron
            onPress={() => router.push("/notifications")}
          />
          <ListItem
            left={
              <IconTile name="add-circle-outline" tone="neutral" size={32} />
            }
            title={team.length ? "Add another academy" : "Create academy"}
            chevron
            onPress={() => router.push("/academy/new")}
          />
        </CardList>
      </Section>
      <SwitchView />
      <LanguagePicker />
      <SignOutRow />
      <Text variant="small" center style={{ color: c.textFaint }}>
        StudioPass · pilot version
      </Text>
    </Screen>
  );
}
