/**
 * StudioPass colours: a light theme in blue and white (the app always uses the light theme).
 */

import '@/global.css';

export const Colors = {
  // Brand blues
  accent: '#1F6FEB', // primary blue: buttons, links, selected things
  accentDark: '#1554C0', // pressed / headings on blue
  accentSoft: '#E7F0FE', // light blue fills: selected rows, secondary buttons
  accentTint: '#F3F8FF', // page tint behind hero headers
  onAccent: '#FFFFFF',

  // Surfaces and text
  background: '#FFFFFF',
  backgroundElement: '#F6F9FD', // inputs, subtle fills
  backgroundSelected: '#EAF1FB',
  text: '#0E1A2B',
  textSecondary: '#5B6B80',
  textFaint: '#94A3B8',
  border: '#E4EBF5',
  divider: '#EEF2F8',

  // Status
  success: '#15803D',
  successSoft: '#E6F6EC',
  warning: '#B45309',
  warningSoft: '#FEF4E2',
  danger: '#DC2626',
  dangerSoft: '#FDECEC',
  info: '#0E7490', // leave
  infoSoft: '#E2F4F8',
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

export const Radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const MaxContentWidth = 720;

export type Palette = { [K in ThemeColor]: string };

/** Colours an academy owner can pick for their academy (the first is the StudioPass default) */
export const BRAND_COLORS = [
  { name: 'Blue', value: '#1F6FEB' },
  { name: 'Indigo', value: '#4F46E5' },
  { name: 'Purple', value: '#7C3AED' },
  { name: 'Pink', value: '#DB2777' },
  { name: 'Red', value: '#DC2626' },
  { name: 'Orange', value: '#EA580C' },
  { name: 'Gold', value: '#B7791F' },
  { name: 'Green', value: '#16A34A' },
  { name: 'Teal', value: '#0D9488' },
  { name: 'Charcoal', value: '#1F2937' },
] as const;

export const DEFAULT_BRAND_COLOR = Colors.accent;

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb: number[]): string {
  return '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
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

const palettes = new Map<string, Palette>();

/** The app palette with the accent colours taken from an academy's brand colour */
export function brandPalette(color: string | null | undefined): Palette {
  if (!color || !isHexColor(color) || color.toUpperCase() === DEFAULT_BRAND_COLOR) return Colors;
  const key = color.toUpperCase();
  let p = palettes.get(key);
  if (!p) {
    // Very light colours would be unreadable as text and buttons, so darken them
    let accent = key;
    while (luminance(accent) > 0.36) accent = mix(accent, '#000000', 0.12);
    p = {
      ...Colors,
      accent,
      accentDark: mix(accent, '#000000', 0.22),
      accentSoft: mix(accent, '#FFFFFF', 0.88),
      accentTint: mix(accent, '#FFFFFF', 0.95),
      onAccent: '#FFFFFF',
      backgroundSelected: mix(accent, '#F1F5F9', 0.9),
      backgroundElement: mix(accent, '#FFFFFF', 0.97),
    };
    palettes.set(key, p);
  }
  return p;
}
