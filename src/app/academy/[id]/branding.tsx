import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import {
  AcademyLogo,
  Accordion,
  Button,
  ErrorBox,
  Field,
  MoneyHero,
  Icon,
  IconTile,
  List,
  ListItem,
  Loading,
  Row,
  Screen,
  Section,
  Text,
} from "@/components/ui";
import {
  BRAND_COLORS,
  DEFAULT_BRAND_COLOR,
  isHexColor,
} from "@/constants/theme";
import { logoUrl, useApplyBrand } from "@/lib/brand";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Academy } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

type Branding = Pick<Academy, "id" | "name" | "brand_color" | "logo_path">;

const LOGO_SIZE = 512; // pixels; plenty for the app and keeps the file small

function fromBase64(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** Owner screen: academy logo and colour, seen by everyone in the academy */
export default function BrandingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [custom, setCustom] = useState("");

  const {
    data: academy,
    loading,
    error: loadError,
    reload,
  } = useLoad(async () =>
    must(
      await supabase
        .from("academies")
        .select("id, name, brand_color, logo_path")
        .eq("id", id)
        .single<Branding>(),
    ),
  );
  // The whole screen shows the academy's colours, so changes preview straight away
  useApplyBrand(academy ?? undefined);

  async function save(
    patch: Partial<Pick<Academy, "brand_color" | "logo_path">>,
  ) {
    const { data, error } = await supabase
      .from("academies")
      .update(patch)
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (!data?.length)
      throw new Error("Only the academy owner can change this.");
    await reload();
  }

  async function run(what: string, task: () => Promise<void>) {
    setBusy(what);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const pickLogo = () =>
    run("logo", async () => {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];

      // Shrink it and keep transparency for PNG logos
      const png =
        asset.mimeType === "image/png" ||
        asset.uri.toLowerCase().endsWith(".png");
      const context = ImageManipulator.manipulate(asset.uri);
      if (asset.width > LOGO_SIZE || asset.height > LOGO_SIZE) {
        context.resize(
          asset.width >= asset.height
            ? { width: LOGO_SIZE }
            : { height: LOGO_SIZE },
        );
      }
      const image = await context.renderAsync();
      const saved = await image.saveAsync({
        format: png ? SaveFormat.PNG : SaveFormat.JPEG,
        compress: 0.85,
        base64: true,
      });
      if (!saved.base64)
        throw new Error("Could not read that image. Try another one.");

      const path = `${id}/logo-${Date.now()}.${png ? "png" : "jpg"}`;
      const { error: uploadError } = await supabase.storage
        .from("academy-logos")
        .upload(path, fromBase64(saved.base64), {
          contentType: png ? "image/png" : "image/jpeg",
        });
      if (uploadError) throw uploadError;

      const old = academy?.logo_path;
      await save({ logo_path: path });
      if (old) await supabase.storage.from("academy-logos").remove([old]); // tidy up; not critical
    });

  const removeLogo = () =>
    run("remove", async () => {
      const old = academy?.logo_path;
      await save({ logo_path: null });
      if (old) await supabase.storage.from("academy-logos").remove([old]);
    });

  const pickColor = (value: string) =>
    run(value, async () => {
      await save({
        brand_color:
          value.toUpperCase() === DEFAULT_BRAND_COLOR
            ? null
            : value.toUpperCase(),
      });
    });

  if (loading) return <Loading />;
  if (!academy)
    return (
      <Screen>
        <ErrorBox message={loadError ?? "Academy not found."} />
      </Screen>
    );

  const current = (academy.brand_color ?? DEFAULT_BRAND_COLOR).toUpperCase();
  const customValue = custom.trim().startsWith("#")
    ? custom.trim()
    : `#${custom.trim()}`;
  const isCustom = !BRAND_COLORS.some((b) => b.value === current);

  return (
    <Screen
      hero={
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <MoneyHero
            label="Preview: collected this month"
            value="₹21,600"
            of="of ₹30,000"
            progress={0.72}
            left="18 paid"
            right="7 pending"
          >
            <Row style={{ alignItems: "center", gap: 10, marginTop: 12 }}>
              <AcademyLogo
                url={logoUrl(academy.logo_path)}
                name={academy.name}
                size={40}
              />
              <Text variant="label" color="#fff">
                {academy.name}
              </Text>
            </Row>
          </MoneyHero>
        </View>
      }
    >
      <ErrorBox message={error} />

      <Section title="Logo">
        <List>
          <ListItem
            left={
              <AcademyLogo
                url={logoUrl(academy.logo_path)}
                name={academy.name}
                size={52}
              />
            }
            title={academy.logo_path ? "Your logo" : "No logo yet"}
            subtitle={
              academy.logo_path
                ? "Shown on every screen of your academy"
                : "A square image works best (PNG or JPG)"
            }
            right={
              <Button
                small
                kind={academy.logo_path ? "secondary" : "primary"}
                icon="image-outline"
                title={academy.logo_path ? "Change" : "Upload"}
                loading={busy === "logo"}
                onPress={pickLogo}
              />
            }
          />
          {academy.logo_path ? (
            <ListItem
              left={<IconTile name="trash-outline" tone="danger" />}
              title="Remove logo"
              subtitle="Your initials are shown instead"
              right={
                busy === "remove" ? <Text muted>Removing…</Text> : undefined
              }
              onPress={removeLogo}
            />
          ) : null}
        </List>
      </Section>

      <Section title="Colour">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
          {BRAND_COLORS.map((b) => {
            const on = b.value === current;
            return (
              <Pressable
                key={b.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={b.name}
                onPress={() => pickColor(b.value)}
                disabled={!!busy}
                style={{ alignItems: "center", gap: 6, width: 56 }}
              >
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: b.value,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: on ? 3 : 0,
                    borderColor: "#fff",
                    boxShadow: on ? `0 0 0 2px ${b.value}` : undefined,
                  }}
                >
                  {on ? <Icon name="checkmark" size={24} color="#fff" /> : null}
                </View>
                <Text
                  variant="small"
                  muted={!on}
                  style={on ? { fontWeight: "700" } : undefined}
                >
                  {b.value === DEFAULT_BRAND_COLOR ? "StudioPass" : b.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <List>
          <Accordion
            left={
              <IconTile
                name="color-palette-outline"
                tone={isCustom ? "accent" : "neutral"}
              />
            }
            title="Your own colour"
            subtitle={
              isCustom
                ? `Using ${current}`
                : "Enter a colour code, like #8B5CF6"
            }
            defaultOpen={isCustom}
          >
            <Field
              label="Colour code"
              placeholder="#8B5CF6"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              value={custom}
              onChangeText={setCustom}
              icon="color-fill-outline"
              hint="Very light colours are darkened a little so text stays readable."
              error={
                custom.trim() && !isHexColor(customValue)
                  ? "Use 6 characters after #, like #8B5CF6"
                  : undefined
              }
            />
            {isHexColor(customValue) && (
              <Row>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: customValue,
                  }}
                />
                <Button
                  small
                  title="Use this colour"
                  loading={busy === customValue}
                  onPress={() => pickColor(customValue)}
                />
              </Row>
            )}
          </Accordion>
        </List>
      </Section>

      <Text variant="small" muted center>
        Changes save straight away. Students and parents see them the next time
        they open the app.
      </Text>
    </Screen>
  );
}
