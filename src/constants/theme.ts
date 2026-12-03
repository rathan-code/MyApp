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
