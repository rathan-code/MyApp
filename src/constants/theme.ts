/**
 * StudioPass colours and type: a light theme drawn from an academy owner's fee ledger (khata).
 * Ledger green for the app, coral for "pay / overdue", warm yellow for highlights and "due soon".
 * The app always uses the light theme. Academies can swap the green for their own brand colour.
 */

import "@/global.css";

export const Colors = {
  // Brand (ledger green). Replaced by the academy's colour when it has one.
  accent: "#0E7C66", // buttons, links, selected things
  accentDark: "#095C4C", // pressed, text on soft green
  accentSoft: "#E3F3EE", // soft green fills: selected rows, info pills
  accentTint: "#F4F7F5", // page tint, soft cards and stat boxes
  onAccent: "#FFFFFF",

  // Coral: paying and overdue
  coral: "#E85A2C",
  coralSoft: "#FDEBE4",
  coralBorder: "#F8C9B6",

  // Warm yellow: highlights, progress on green, "due soon"
  yellow: "#FFC83D",

  // Surfaces and text
  background: "#FFFFFF",
  backgroundElement: "#F4F7F5", // soft surfaces, inputs
  backgroundSelected: "#EAF0EC",
  ink: "#16211E", // selected chips, dark player
  text: "#16211E",
  textSecondary: "#5F6E69",
  textFaint: "#93A19C",
  border: "#E4EAE7",
  divider: "#E4EAE7",

  // Status
  success: "#15803D",
  successSoft: "#E2F5E8",
  warning: "#9A6700", // "due" and late
  warningSoft: "#FFF4D6",
  danger: "#D93D42",
  dangerSoft: "#FDE6E7",
  info: "#1373B9", // leave
  infoSoft: "#E3F0FA",
  whatsapp: "#1FA855",
} as const;

export type ThemeColor = keyof typeof Colors;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = { sm: 9, md: 12, lg: 14, xl: 16, pill: 999 } as const;

export const MaxContentWidth = 640;

/** Plus Jakarta Sans, one file per weight (Android needs the family name per weight) */
export const Fonts = {
  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extrabold: "PlusJakartaSans_800ExtraBold",
} as const;

/** fontFamily for a weight, so custom-font text renders bold on every platform */
export function font(weight: "400" | "500" | "600" | "700" | "800" = "400") {
  return {
    fontFamily: {
      "400": Fonts.regular,
      "500": Fonts.medium,
      "600": Fonts.semibold,
      "700": Fonts.bold,
      "800": Fonts.extrabold,
    }[weight],
  };
}

export type Palette = { [K in ThemeColor]: string };

/** Colours an academy owner can pick for their academy (the first is the StudioPass default) */
export const BRAND_COLORS = [
  { name: "Green", value: "#0E7C66" },
  { name: "Blue", value: "#1F6FEB" },
  { name: "Indigo", value: "#4F46E5" },
  { name: "Purple", value: "#7C3AED" },
  { name: "Pink", value: "#DB2777" },
  { name: "Red", value: "#DC2626" },
  { name: "Orange", value: "#EA580C" },
  { name: "Gold", value: "#B7791F" },
  { name: "Teal", value: "#0D9488" },
  { name: "Charcoal", value: "#1F2937" },
] as const;

export const DEFAULT_BRAND_COLOR = Colors.accent;

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb: number[]): string {
  return (
    "#" +
    rgb
      .map((v) =>
        Math.round(Math.max(0, Math.min(255, v)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
      .toUpperCase()
  );
}

/** Mix `hex` towards `other` by `amount` (0 = hex, 1 = other) */
export function mix(hex: string, other: string, amount: number): string {
  const a = toRgb(hex);
  const b = toRgb(other);
  return toHex(a.map((v, i) => v + (b[i]! - v) * amount));
}

/** Relative luminance (0 = black, 1 = white) */
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function isHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
}

/** rgba() string of a hex colour, for shadows */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = toRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** A soft avatar colour from a name, so each person keeps the same colour */
export function nameColor(name: string): string {
  const hue = [...name].reduce((a, ch) => a + ch.charCodeAt(0) * 7, 0) % 360;
  // hsl(h 45% 42%) -> hex
  const s = 0.45;
  const l = 0.42;
  const k = (n: number) => (n + hue / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

const palettes = new Map<string, Palette>();

/** The app palette with the accent colours taken from an academy's brand colour */
export function brandPalette(color: string | null | undefined): Palette {
  if (
    !color ||
    !isHexColor(color) ||
    color.toUpperCase() === DEFAULT_BRAND_COLOR
  )
    return Colors;
  const key = color.toUpperCase();
  let p = palettes.get(key);
  if (!p) {
    // Very light colours would be unreadable as text and buttons, so darken them
    let accent = key;
    while (luminance(accent) > 0.3) accent = mix(accent, "#000000", 0.12);
    p = {
      ...Colors,
      accent,
      accentDark: mix(accent, "#000000", 0.25),
      accentSoft: mix(accent, "#FFFFFF", 0.88),
      onAccent: "#FFFFFF",
      backgroundSelected: mix(accent, "#F1F5F4", 0.9),
    };
    palettes.set(key, p);
  }
  return p;
}
