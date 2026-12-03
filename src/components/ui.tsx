import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Children, Fragment, isValidElement, useEffect, useRef, useState, type ComponentProps, type ComponentRef, type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Colors, MaxContentWidth, Radius, Spacing, withAlpha, type Palette } from '@/constants/theme';
import { useColors } from '@/lib/brand';

export { useColors };

export type IconName = ComponentProps<typeof Ionicons>['name'];
type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

/** Background and foreground colour for a tone (pass the palette from useColors to get brand colours) */
export function toneColors(tone: Tone, c: Palette = Colors): [bg: string, fg: string] {
  return {
    neutral: [c.backgroundSelected, c.textSecondary],
    accent: [c.accentSoft, c.accent],
    success: [c.successSoft, c.success],
    warning: [c.warningSoft, c.warning],
    danger: [c.dangerSoft, c.danger],
    info: [c.infoSoft, c.info],
  }[tone] as [string, string];
}

export function Icon({ name, size = 20, color = Colors.text, style }: { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return <Ionicons name={name} size={size} color={color} style={style} />;
}

/** Keeps the text field being typed in above the phone keyboard */
function useKeyboardLift() {
  const boxRef = useRef<ComponentRef<typeof View>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollYRef = useRef(0);
  const [lift, setLift] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      const keyboardTop = e.endCoordinates.screenY;
      boxRef.current?.measureInWindow((_x, y, _w, h) => {
        // How much of this screen the keyboard covers
        setLift(Math.max(0, y + h - keyboardTop));
        // Once the screen has shrunk, scroll the focused field into view
        setTimeout(() => {
          const input = TextInput.State.currentlyFocusedInput();
          if (!input || !scrollRef.current) return;
          scrollRef.current.measureInWindow((_sx, sy, _sw, sh) => {
            input.measureInWindow((_ix, iy, _iw, ih) => {
              const visibleBottom = Math.min(sy + sh, keyboardTop);
              // leave room for the button under the field (e.g. Send code)
              const below = iy + ih + 80 - visibleBottom;
              if (below > 0) scrollRef.current?.scrollTo({ y: scrollYRef.current + below, animated: true });
            });
          });
        }, ios ? 300 : 80);
      });
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setLift(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
  };

  return { boxRef, scrollRef, onScroll, lift };
}

/** Scrollable page. `hero` sits full-width at the top; `footer` stays pinned at the bottom. */
export function Screen({
  children,
  footer,
  hero,
  tint,
}: PropsWithChildren<{ footer?: ReactNode; hero?: ReactNode; tint?: boolean }>) {
  const c = useColors();
  const { boxRef, scrollRef, onScroll, lift } = useKeyboardLift();
  return (
    <View ref={boxRef} style={{ flex: 1, backgroundColor: tint ? c.accentTint : c.background, paddingBottom: lift }}>
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: Spacing.five }}
        keyboardShouldPersistTaps="handled">
        {hero}
        <View style={styles.inner}>{children}</View>
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

/** Light tinted header block at the top of a screen */
export function Hero({
  title,
  subtitle,
  eyebrow,
  left,
  right,
  children,
}: PropsWithChildren<{ title: string; subtitle?: string | null; eyebrow?: string; left?: ReactNode; right?: ReactNode }>) {
  const c = useColors();
  return (
    <View style={[styles.hero, { backgroundColor: c.accentTint }]}>
      <View style={styles.heroInner}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
          {left}
          <View style={{ flex: 1, gap: 2 }}>
            {eyebrow ? (
              <Text variant="caption" color={c.accent} numberOfLines={1}>
                {eyebrow}
              </Text>
            ) : null}
            <Text variant="title" numberOfLines={2}>
              {title}
            </Text>
            {subtitle ? <Text muted>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
        {children}
      </View>
    </View>
  );
}

/** The academy's logo, or its initials when it has no logo */
export function AcademyLogo({ url, name, size = 44 }: { url?: string | null; name: string; size?: number }) {
  const c = useColors();
  const radius = Math.round(size * 0.28);
  if (url) {
    return (
      <Image
        source={{ uri: url }}
        contentFit="contain"
        accessibilityLabel={`${name} logo`}
        style={{ width: size, height: size, borderRadius: radius, backgroundColor: '#fff', borderWidth: 1, borderColor: c.border }}
      />
    );
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
      <RNText style={{ color: c.onAccent, fontWeight: '800', fontSize: size * 0.36 }}>{initials || '?'}</RNText>
    </View>
  );
}

type TextProps = PropsWithChildren<{
  variant?: 'display' | 'title' | 'heading' | 'body' | 'small' | 'label' | 'caption';
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  center?: boolean;
  selectable?: boolean;
  numberOfLines?: number;
}>;

export function Text({ variant = 'body', muted, color, style, center, selectable, numberOfLines, children }: TextProps) {
  return (
    <RNText
      selectable={selectable}
      numberOfLines={numberOfLines}
      style={[
        styles[variant],
        { color: color ?? (muted ? Colors.textSecondary : variant === 'caption' ? Colors.textFaint : Colors.text) },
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
  kind?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
};

export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, style, small }: ButtonProps) {
  const c = useColors();
  const bg = { primary: c.accent, secondary: c.accentSoft, outline: c.background, ghost: 'transparent', danger: c.dangerSoft }[kind];
  const fg = { primary: c.onAccent, secondary: c.accent, outline: c.accent, ghost: c.accent, danger: c.danger }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        kind === 'outline' && { borderWidth: 1.5, borderColor: c.accent },
        kind === 'primary' && !off && { boxShadow: `0 4px 12px ${withAlpha(c.accent, 0.25)}` },
        { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon ? <Icon name={icon} size={small ? 16 : 19} color={fg} /> : null}
          <RNText style={[styles.buttonText, small && { fontSize: 14 }, { color: fg }]}>{title}</RNText>
        </View>
      )}
    </Pressable>
  );
}

/** Round icon-only button (menu, alerts, share...) */
export function IconButton({
  icon,
  onPress,
  label,
  color = Colors.text,
  badge,
  size = 22,
  filled,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  color?: string;
  badge?: number;
  size?: number;
  filled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, filled && { backgroundColor: c.accentSoft }, pressed && { backgroundColor: c.backgroundSelected }]}>
      <Icon name={icon} size={size} color={color} />
      {badge ? (
        <View style={styles.iconBadge}>
          <RNText style={styles.iconBadgeText}>{badge > 9 ? '9+' : badge}</RNText>
        </View>
      ) : null}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  icon,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string; icon?: IconName }) {
  const [focused, setFocused] = useState(false);
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{label}</Text>
      <View
        style={[
          styles.inputWrap,
          { borderColor: error ? c.danger : focused ? c.accent : c.border, backgroundColor: focused ? c.background : c.backgroundElement },
        ]}>
        {icon ? <Icon name={icon} size={18} color={focused ? c.accent : c.textFaint} /> : null}
        <TextInput
          placeholderTextColor={c.textFaint}
          selectionColor={c.accent}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[styles.input, { color: c.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), input.style]}
        />
      </View>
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

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const [bg, fg] = toneColors(tone, useColors());
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={12} color={fg} /> : null}
      <RNText style={[styles.badgeText, { color: fg }]}>{label}</RNText>
    </View>
  );
}

/** A pill that can be on or off (weekday and option pickers) */
export function Chip({ label, selected, onPress, icon }: { label: string; selected: boolean; onPress: () => void; icon?: IconName }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { borderColor: selected ? c.accent : c.border, backgroundColor: selected ? c.accent : c.background }]}>
      {icon ? <Icon name={icon} size={15} color={selected ? c.onAccent : c.textSecondary} /> : null}
      <RNText style={{ color: selected ? c.onAccent : c.text, fontWeight: '600', fontSize: 14 }}>{label}</RNText>
    </Pressable>
  );
}

/** A choice in a single-choice list (radio) */
export function OptionRow({
  icon,
  title,
  description,
  selected,
  onPress,
}: {
  icon: IconName;
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.option, { borderColor: selected ? c.accent : c.border, backgroundColor: selected ? c.accentTint : c.background }]}>
      <IconTile name={icon} tone={selected ? 'accent' : 'neutral'} />
      <View style={{ flex: 1 }}>
        <Text variant="label" style={{ fontSize: 16 }}>
          {title}
        </Text>
        {description ? (
          <Text variant="small" muted>
            {description}
          </Text>
        ) : null}
      </View>
      <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? c.accent : c.textFaint} />
    </Pressable>
  );
}

/** Tabs inside a screen */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  compact,
}: {
  options: { value: T; label: string; badge?: number }[];
  value: T;
  onChange: (v: T) => void;
  /** Small inline toggle instead of full-width tabs */
  compact?: boolean;
}) {
  const c = useColors();
  return (
    <View style={[styles.segmented, { backgroundColor: c.backgroundSelected }, compact && { alignSelf: 'flex-start', padding: 3, borderRadius: 10 }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[
              styles.segment,
              compact && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 7 },
              on && styles.segmentOn,
            ]}>
            <RNText style={{ fontWeight: '700', fontSize: 14, color: on ? c.accent : c.textSecondary }}>{o.label}</RNText>
            {o.badge ? (
              <View style={[styles.iconBadge, { position: 'relative', top: 0, right: 0 }]}>
                <RNText style={styles.iconBadgeText}>{o.badge}</RNText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function ErrorBox({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <Notice tone="danger" icon="alert-circle">
      <Text color={Colors.danger}>{message}</Text>
    </Notice>
  );
}

/** Soft coloured message strip with an icon */
export function Notice({
  children,
  tone = 'accent',
  icon,
  action,
}: PropsWithChildren<{ tone?: Tone; icon?: IconName; action?: ReactNode }>) {
  const [bg, fg] = toneColors(tone, useColors());
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        {icon ? <Icon name={icon} size={20} color={fg} style={{ marginTop: 1 }} /> : null}
        <View style={{ flex: 1, gap: 4 }}>{children}</View>
      </View>
      {action}
    </View>
  );
}

/** Titled block of content (no box around it) */
export function Section({ title, action, children }: PropsWithChildren<{ title: string; action?: ReactNode }>) {
  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.sectionHeader}>
        <Text variant="caption">{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Small text-style action for section headers */
export function LinkButton({ title, onPress, icon }: { title: string; onPress: () => void; icon?: IconName }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {icon ? <Icon name={icon} size={16} color={c.accent} /> : null}
      <RNText style={{ color: c.accent, fontWeight: '700', fontSize: 14 }}>{title}</RNText>
    </Pressable>
  );
}

/** Rows separated by thin lines */
export function List({ children }: PropsWithChildren) {
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View>
      {items.map((child, i) => (
        <Fragment key={child.key ?? i}>
          {i > 0 && <View style={styles.divider} />}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export function Avatar({ name, size = 40, tone = 'accent' }: { name: string; size?: number; tone?: Tone }) {
  const [bg, fg] = toneColors(tone, useColors());
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <RNText style={{ color: fg, fontWeight: '800', fontSize: size * 0.38 }}>{initials || '?'}</RNText>
    </View>
  );
}

/** Rounded square with an icon, used at the start of rows */
export function IconTile({ name, tone = 'accent', size = 40 }: { name: IconName; tone?: Tone; size?: number }) {
  const [bg, fg] = toneColors(tone, useColors());
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.5} color={fg} />
    </View>
  );
}

type ListItemProps = {
  title: string;
  subtitle?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
};

export function ListItem({ title, subtitle, left, right, onPress, chevron = !!onPress }: ListItemProps) {
  const c = useColors();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label" style={{ fontSize: 15.5 }} numberOfLines={1}>
          {title}
        </Text>
        {typeof subtitle === 'string' ? (
          <Text variant="small" muted numberOfLines={2}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {right}
      {chevron ? <Icon name="chevron-forward" size={18} color={c.textFaint} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.listItem}>{body}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: c.backgroundElement }]}>
      {body}
    </Pressable>
  );
}

/** A row that opens to show more */
export function Accordion({
  title,
  subtitle,
  left,
  right,
  defaultOpen = false,
  children,
}: PropsWithChildren<Omit<ListItemProps, 'onPress' | 'chevron'> & { defaultOpen?: boolean }>) {
  const [open, setOpen] = useState(defaultOpen);
  const c = useColors();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: c.backgroundElement }]}>
        {left}
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" style={{ fontSize: 15.5 }} numberOfLines={1}>
            {title}
          </Text>
          {typeof subtitle === 'string' ? (
            <Text variant="small" muted numberOfLines={2}>
              {subtitle}
            </Text>
          ) : (
            subtitle
          )}
        </View>
        {right}
        <View style={[styles.chevronWrap, { backgroundColor: open ? c.accentSoft : c.backgroundElement }]}>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={open ? c.accent : c.textSecondary} />
        </View>
      </Pressable>
      {open ? <View style={styles.accordionBody}>{children}</View> : null}
    </View>
  );
}

/** Big number with a label, for summary rows */
export function Stat({ value, label, tone = 'accent' }: { value: string | number; label: string; tone?: Tone }) {
  const [, fg] = toneColors(tone, useColors());
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <RNText style={{ fontSize: 22, fontWeight: '800', color: tone === 'neutral' ? Colors.text : fg }}>{value}</RNText>
      <Text variant="small" muted>
        {label}
      </Text>
    </View>
  );
}

export function ProgressBar({ value, tone = 'accent' }: { value: number; tone?: Tone }) {
  const c = useColors();
  const [, fg] = toneColors(tone, c);
  return (
    <View style={[styles.progressTrack, { backgroundColor: c.backgroundSelected }]}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, height: '100%', backgroundColor: fg, borderRadius: 99 }} />
    </View>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: Spacing.five, paddingHorizontal: Spacing.three }}>
      <IconTile name={icon} size={64} />
      <Text variant="heading" center>
        {title}
      </Text>
      {text ? (
        <Text muted center>
          {text}
        </Text>
      ) : null}
      {action ? <View style={{ alignSelf: 'stretch', marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, { marginLeft: 0 }, style]} />;
}

export function Row({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Loading() {
  const c = useColors();
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={c.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.four,
    paddingHorizontal: Spacing.three + 4,
    paddingTop: Spacing.four,
  },
  footer: {
    padding: Spacing.three,
    paddingBottom: Spacing.three + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  hero: { borderBottomWidth: 1, borderColor: Colors.border },
  heroInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three + 4,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
    gap: Spacing.three,
  },
  display: { fontSize: 30, fontWeight: '800', lineHeight: 36, letterSpacing: -0.5 },
  title: { fontSize: 24, fontWeight: '800', lineHeight: 30, letterSpacing: -0.3 },
  heading: { fontSize: 18, fontWeight: '700', lineHeight: 24 },
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '700', lineHeight: 16, letterSpacing: 0.8, textTransform: 'uppercase' },
  button: { minHeight: 50, borderRadius: Radius.md, paddingHorizontal: Spacing.three, alignItems: 'center', justifyContent: 'center' },
  buttonSmall: { minHeight: 36, borderRadius: 10, paddingHorizontal: 14 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  iconBadge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  iconBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderWidth: 1.5, borderRadius: Radius.md, paddingHorizontal: 14 },
  input: { flex: 1, minHeight: 48, fontSize: 16 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, borderWidth: 1.5 },
  segmented: { flexDirection: 'row', borderRadius: Radius.md, padding: 4, gap: 4 },
  segment: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, borderRadius: 9 },
  segmentOn: { backgroundColor: Colors.background, boxShadow: '0 1px 4px rgba(14, 26, 43, 0.12)' },
  notice: { borderRadius: Radius.md, padding: 14, gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, minHeight: 24 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderRadius: Radius.sm },
  chevronWrap: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  accordionBody: { paddingBottom: Spacing.three, gap: Spacing.three },
  progressTrack: { height: 6, borderRadius: 99, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background },
});
