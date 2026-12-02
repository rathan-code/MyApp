/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#111114',
    background: '#ffffff',
    backgroundElement: '#F3F2F7',
    backgroundSelected: '#E6E3F0',
    textSecondary: '#60646C',
    border: '#E2E0EA',
    accent: '#6D28D9',
    accentSoft: '#EDE7FB',
    onAccent: '#ffffff',
    danger: '#C62828',
    dangerSoft: '#FDECEC',
    success: '#1B7F3B',
    successSoft: '#E5F4E9',
    warning: '#A35C00',
    warningSoft: '#FDF1DF',
  },
  dark: {
    text: '#F4F4F6',
    background: '#0E0E11',
    backgroundElement: '#1C1B22',
    backgroundSelected: '#2A2833',
    textSecondary: '#A9ABB3',
    border: '#2E2C38',
    accent: '#A78BFA',
    accentSoft: '#2A2342',
    onAccent: '#14101F',
    danger: '#F28B82',
    dangerSoft: '#3A1E1E',
    success: '#7BD49A',
    successSoft: '#18301F',
    warning: '#F3B562',
    warningSoft: '#372A16',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
