import type { PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  useColorScheme,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Colors, MaxContentWidth, Spacing } from '@/constants/theme';

export function useColors() {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

/** Scrollable page with side padding and a max width on big screens */
export function Screen({ children, footer }: PropsWithChildren<{ footer?: ReactNode }>) {
  const c = useColors();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>{children}</View>
      </ScrollView>
      {footer ? <View style={[styles.footer, { borderColor: c.border }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

type TextProps = PropsWithChildren<{
  variant?: 'title' | 'heading' | 'body' | 'small' | 'label';
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  center?: boolean;
  selectable?: boolean;
}>;

export function Text({ variant = 'body', muted, color, style, center, selectable, children }: TextProps) {
  const c = useColors();
  return (
    <RNText
      selectable={selectable}
      style={[
        styles[variant],
        { color: color ?? (muted ? c.textSecondary : c.text) },
        center && { textAlign: 'center' },
        style,
      ]}>
      {children}
    </RNText>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
};

export function Button({ title, onPress, kind = 'primary', loading, disabled, style, small }: ButtonProps) {
  const c = useColors();
  const bg = { primary: c.accent, secondary: c.accentSoft, danger: c.dangerSoft, ghost: 'transparent' }[kind];
  const fg = { primary: c.onAccent, secondary: c.accent, danger: c.danger, ghost: c.accent }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <RNText style={[styles.buttonText, small && { fontSize: 14 }, { color: fg }]}>{title}</RNText>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, error, ...input }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: Spacing.one }}>
      <Text variant="label">{label}</Text>
      <TextInput
        placeholderTextColor={c.textSecondary}
        {...input}
        style={[
          styles.input,
          { color: c.text, backgroundColor: c.backgroundElement, borderColor: error ? c.danger : c.border },
          input.style,
        ]}
      />
      {error ? (
        <Text variant="small" color={c.danger}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small" muted>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function Card({ children, onPress, style }: PropsWithChildren<{ onPress?: () => void; style?: StyleProp<ViewStyle> }>) {
  const c = useColors();
  const base = [styles.card, { backgroundColor: c.backgroundElement, borderColor: c.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent' }) {
  const c = useColors();
  const map = {
    neutral: [c.backgroundSelected, c.textSecondary],
    success: [c.successSoft, c.success],
    warning: [c.warningSoft, c.warning],
    danger: [c.dangerSoft, c.danger],
    accent: [c.accentSoft, c.accent],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <RNText style={[styles.badgeText, { color: fg }]}>{label}</RNText>
    </View>
  );
}

/** A pill that can be on or off (used for weekday and option pickers) */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: selected ? c.accent : c.border, backgroundColor: selected ? c.accentSoft : c.background },
      ]}>
      <RNText style={{ color: selected ? c.accent : c.text, fontWeight: '600' }}>{label}</RNText>
    </Pressable>
  );
}

export function ErrorBox({ message }: { message?: string | null }) {
  const c = useColors();
  if (!message) return null;
  return (
    <View style={[styles.notice, { backgroundColor: c.dangerSoft }]}>
      <Text color={c.danger}>{message}</Text>
    </View>
  );
}

export function Notice({ children, tone = 'accent' }: PropsWithChildren<{ tone?: 'accent' | 'warning' | 'success' }>) {
  const c = useColors();
  const bg = { accent: c.accentSoft, warning: c.warningSoft, success: c.successSoft }[tone];
  return <View style={[styles.notice, { backgroundColor: bg }]}>{children}</View>;
}

export function Section({ title, action, children }: PropsWithChildren<{ title: string; action?: ReactNode }>) {
  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.sectionHeader}>
        <Text variant="heading">{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Row({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Loading() {
  const c = useColors();
  return (
    <View style={[styles.loading, { backgroundColor: c.background }]}>
      <ActivityIndicator size="large" color={c.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingHorizontal: Spacing.three, paddingVertical: Spacing.four },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.four },
  footer: { padding: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 28, fontWeight: '700', lineHeight: 34 },
  heading: { fontSize: 18, fontWeight: '700', lineHeight: 24 },
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  button: { minHeight: 48, borderRadius: 12, paddingHorizontal: Spacing.three, alignItems: 'center', justifyContent: 'center' },
  buttonSmall: { minHeight: 36, borderRadius: 10, paddingHorizontal: 12 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 16 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  notice: { borderRadius: 12, padding: Spacing.three, gap: Spacing.one },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
