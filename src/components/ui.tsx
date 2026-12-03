import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text as RNText,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import {
  Colors,
  MaxContentWidth,
  Radius,
  Spacing,
  font,
  nameColor,
  type Palette,
} from "@/constants/theme";
import { useColors } from "@/lib/brand";

export { useColors };

export type IconName = ComponentProps<typeof Ionicons>["name"];
export type Tone =
  | "neutral"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "coral";

/** Background and foreground colour for a tone (pass the palette from useColors to get brand colours) */
export function toneColors(
  tone: Tone,
  c: Palette = Colors,
): [bg: string, fg: string] {
  return {
    neutral: [c.backgroundElement, c.textSecondary],
    accent: [c.accentSoft, c.accent],
    success: [c.successSoft, c.success],
    warning: [c.warningSoft, c.warning],
    danger: [c.dangerSoft, c.danger],
    info: [c.infoSoft, c.info],
    coral: [c.coralSoft, c.coral],
  }[tone] as [string, string];
}

export function Icon({
  name,
  size = 20,
  color = Colors.text,
  style,
}: {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return <Ionicons name={name} size={size} color={color} style={style} />;
}

/** Keeps the text field being typed in above the phone keyboard */
function useKeyboardLift() {
  const boxRef = useRef<ComponentRef<typeof View>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollYRef = useRef(0);
  const [lift, setLift] = useState(0);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(
      ios ? "keyboardWillShow" : "keyboardDidShow",
      (e) => {
        const keyboardTop = e.endCoordinates.screenY;
        boxRef.current?.measureInWindow((_x, y, _w, h) => {
          setLift(Math.max(0, y + h - keyboardTop));
          setTimeout(
            () => {
              const input = TextInput.State.currentlyFocusedInput();
              if (!input || !scrollRef.current) return;
              scrollRef.current.measureInWindow((_sx, sy, _sw, sh) => {
                input.measureInWindow((_ix, iy, _iw, ih) => {
                  const visibleBottom = Math.min(sy + sh, keyboardTop);
                  const below = iy + ih + 80 - visibleBottom;
                  if (below > 0)
                    scrollRef.current?.scrollTo({
                      y: scrollYRef.current + below,
                      animated: true,
                    });
                });
              });
            },
            ios ? 300 : 80,
          );
        });
      },
    );
    const hide = Keyboard.addListener(
      ios ? "keyboardWillHide" : "keyboardDidHide",
      () => setLift(0),
    );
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
  gap = 12,
  center,
}: PropsWithChildren<{
  footer?: ReactNode;
  hero?: ReactNode;
  gap?: number;
  center?: boolean;
}>) {
  const { boxRef, scrollRef, onScroll, lift } = useKeyboardLift();
  return (
    <View
      ref={boxRef}
      style={{
        flex: 1,
        backgroundColor: Colors.background,
        paddingBottom: lift,
      }}
    >
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: Spacing.five }}
        keyboardShouldPersistTaps="handled"
      >
        {hero}
        <View
          style={[styles.inner, { gap }, center && { alignItems: "center" }]}
        >
          {children}
        </View>
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

/** The academy's logo, or its initials when it has no logo */
export function AcademyLogo({
  url,
  name,
  size = 44,
}: {
  url?: string | null;
  name: string;
  size?: number;
}) {
  const c = useColors();
  const radius = Math.round(size * 0.28);
  if (url) {
    return (
      <Image
        source={{ uri: url }}
        contentFit="contain"
        accessibilityLabel={`${name} logo`}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: "#fff",
          borderWidth: 1,
          borderColor: c.border,
        }}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: c.accent,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <RNText
        style={[font("800"), { color: c.onAccent, fontSize: size * 0.36 }]}
      >
        {initials(name)}
      </RNText>
    </View>
  );
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

type Variant =
  | "display"
  | "title"
  | "heading"
  | "body"
  | "small"
  | "label"
  | "caption"
  | "amount";

type TextProps = PropsWithChildren<{
  variant?: Variant;
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  center?: boolean;
  selectable?: boolean;
  numberOfLines?: number;
  bold?: boolean;
}>;

export function Text({
  variant = "body",
  muted,
  color,
  style,
  center,
  selectable,
  numberOfLines,
  bold,
  children,
}: TextProps) {
  return (
    <RNText
      selectable={selectable}
      numberOfLines={numberOfLines}
      style={[
        styles[variant],
        bold && font("700"),
        {
          color:
            color ??
            (muted || variant === "caption"
              ? Colors.textSecondary
              : Colors.text),
        },
        center && { textAlign: "center" },
        style,
      ]}
    >
      {children}
    </RNText>
  );
}

export type ButtonKind =
  | "primary"
  | "pay"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "whatsapp"
  | "soft";

type ButtonProps = {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
};

export function Button({
  title,
  onPress,
  kind = "primary",
  icon,
  loading,
  disabled,
  style,
  small,
}: ButtonProps) {
  const c = useColors();
  const bg = {
    primary: c.accent,
    pay: c.coral,
    secondary: c.backgroundElement,
    soft: c.accentSoft,
    outline: c.background,
    ghost: "transparent",
    danger: c.dangerSoft,
    whatsapp: c.whatsapp,
  }[kind];
  const fg = {
    primary: c.onAccent,
    pay: "#fff",
    secondary: c.text,
    soft: c.accentDark,
    outline: c.text,
    ghost: c.accent,
    danger: c.danger,
    whatsapp: "#fff",
  }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        kind === "outline" && { borderWidth: 1.5, borderColor: c.border },
        { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          {icon ? <Icon name={icon} size={small ? 15 : 18} color={fg} /> : null}
          <RNText
            numberOfLines={1}
            style={[
              styles.buttonText,
              small && { fontSize: 12.5 },
              { color: fg },
            ]}
          >
            {title}
          </RNText>
        </View>
      )}
    </Pressable>
  );
}

/** Two buttons side by side */
export function ButtonPair({ children }: PropsWithChildren) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {Children.toArray(children).map((child, i) => (
        <View key={i} style={{ flex: 1 }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** Round icon-only button */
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
      style={({ pressed }) => [
        styles.iconButton,
        filled && { backgroundColor: c.accentSoft },
        pressed && { backgroundColor: c.backgroundSelected },
      ]}
    >
      <Icon name={icon} size={size} color={color} />
      {badge ? (
        <View style={styles.iconBadge}>
          <RNText style={styles.iconBadgeText}>
            {badge > 9 ? "9+" : badge}
          </RNText>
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
  prefix,
  ...input
}: TextInputProps & {
  label: string;
  hint?: string;
  error?: string;
  icon?: IconName;
  prefix?: string;
}) {
  const [focused, setFocused] = useState(false);
  const c = useColors();
  return (
    <View style={{ gap: 5 }}>
      <Text variant="caption">{label}</Text>
      <View
        style={[
          styles.inputWrap,
          { borderColor: error ? c.danger : focused ? c.accent : c.border },
        ]}
      >
        {icon ? (
          <Icon
            name={icon}
            size={17}
            color={focused ? c.accent : c.textFaint}
          />
        ) : null}
        {prefix ? (
          <RNText style={[font("600"), { fontSize: 15, color: c.text }]}>
            {prefix}
          </RNText>
        ) : null}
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
          style={[
            styles.input,
            { color: c.text },
            Platform.OS === "web" && ({ outlineStyle: "none" } as object),
            input.style,
          ]}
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

/** Small rounded status label */
export function Badge({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  tone?: Tone;
  icon?: IconName;
}) {
  const [bg, fg] = toneColors(tone, useColors());
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={11} color={fg} /> : null}
      <RNText numberOfLines={1} style={[styles.badgeText, { color: fg }]}>
        {label}
      </RNText>
    </View>
  );
}

/** A pill that can be on or off (filters, weekdays, options) */
export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          borderColor: selected ? c.ink : c.border,
          backgroundColor: selected ? c.ink : c.background,
        },
      ]}
    >
      {icon ? (
        <Icon
          name={icon}
          size={14}
          color={selected ? "#fff" : c.textSecondary}
        />
      ) : null}
      <RNText
        style={[
          font("600"),
          { color: selected ? "#fff" : c.text, fontSize: 12.5 },
        ]}
      >
        {label}
      </RNText>
    </Pressable>
  );
}

/** A row of chips that wraps */
export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Chip
          key={o.value}
          label={o.label}
          selected={o.value === value}
          onPress={() => onChange(o.value)}
        />
      ))}
    </View>
  );
}

/** A choice in a single-choice list (radio) */
export function OptionRow({
  icon,
  title,
  description,
  selected,
  onPress,
  right,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  right?: ReactNode;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.option,
        {
          borderColor: selected ? c.accent : c.border,
          backgroundColor: selected ? c.accentSoft : c.background,
        },
      ]}
    >
      {icon ? (
        <IconTile
          name={icon}
          tone={selected ? "accent" : "neutral"}
          size={36}
        />
      ) : null}
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="label">{title}</Text>
        {description ? (
          <Text variant="small" muted>
            {description}
          </Text>
        ) : null}
      </View>
      {right}
      <Icon
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={20}
        color={selected ? c.accent : c.textFaint}
      />
    </Pressable>
  );
}

/** Tabs inside a screen */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; badge?: number }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const c = useColors();
  return (
    <View style={[styles.segmented, { backgroundColor: c.backgroundElement }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <RNText
              numberOfLines={1}
              style={[
                font("700"),
                { fontSize: 12.5, color: on ? c.text : c.textSecondary },
              ]}
            >
              {o.label}
            </RNText>
            {o.badge ? (
              <View
                style={[
                  styles.iconBadge,
                  { position: "relative", top: 0, right: 0, borderWidth: 0 },
                ]}
              >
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
      <Text variant="small" color={Colors.danger}>
        {message}
      </Text>
    </Notice>
  );
}

/** Soft coloured message strip */
export function Notice({
  children,
  tone = "success",
  icon,
  action,
  right,
}: PropsWithChildren<{
  tone?: Tone;
  icon?: IconName;
  action?: ReactNode;
  right?: ReactNode;
}>) {
  const [bg, fg] = toneColors(tone, useColors());
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        {icon ? <Icon name={icon} size={19} color={fg} /> : null}
        <View style={{ flex: 1, gap: 2 }}>{children}</View>
        {right}
      </View>
      {action}
    </View>
  );
}

/** White rounded box with a hairline border. `soft` = grey fill, `tone` = coloured fill. */
export function Card({
  children,
  soft,
  tone,
  style,
  onPress,
  padded = true,
}: PropsWithChildren<{
  soft?: boolean;
  tone?: "coral" | "accent" | "success";
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
}>) {
  const c = useColors();
  const look: ViewStyle =
    tone === "coral"
      ? { backgroundColor: c.coralSoft, borderColor: c.coralBorder }
      : tone === "accent"
        ? { backgroundColor: c.accentSoft, borderColor: "transparent" }
        : tone === "success"
          ? { backgroundColor: c.successSoft, borderColor: "transparent" }
          : soft
            ? {
                backgroundColor: c.backgroundElement,
                borderColor: "transparent",
              }
            : { backgroundColor: c.background, borderColor: c.border };
  const s = [styles.card, !padded && { paddingVertical: 0 }, look, style];
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [s, pressed && { opacity: 0.85 }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={s}>{children}</View>;
}

/** Small grey heading above a block, with an optional action on the right */
export function Section({
  title,
  action,
  children,
}: PropsWithChildren<{ title: string; action?: ReactNode }>) {
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.sectionHeader}>
        <Text variant="caption" style={{ flex: 1 }}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Small text-style action */
export function LinkButton({
  title,
  onPress,
  icon,
  color,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  color?: string;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
    >
      {icon ? <Icon name={icon} size={15} color={color ?? c.accent} /> : null}
      <RNText style={[font("700"), { color: color ?? c.accent, fontSize: 13 }]}>
        {title}
      </RNText>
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

/** Rows inside a bordered card */
export function CardList({
  children,
  soft,
}: PropsWithChildren<{ soft?: boolean }>) {
  return (
    <Card soft={soft} padded={false}>
      <List>{children}</List>
    </Card>
  );
}

/** Round avatar with initials, coloured from the name */
export function Avatar({
  name,
  size = 34,
  tone,
}: {
  name: string;
  size?: number;
  tone?: Tone;
}) {
  const c = useColors();
  const [bg, fg] = tone ? toneColors(tone, c) : [nameColor(name), "#fff"];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <RNText style={[font("800"), { color: fg, fontSize: size * 0.34 }]}>
        {initials(name)}
      </RNText>
    </View>
  );
}

/** Rounded square with an icon */
export function IconTile({
  name,
  tone = "accent",
  size = 36,
}: {
  name: IconName;
  tone?: Tone;
  size?: number;
}) {
  const [bg, fg] = toneColors(tone, useColors());
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={name} size={size * 0.52} color={fg} />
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
  titleColor?: string;
};

export function ListItem({
  title,
  subtitle,
  left,
  right,
  onPress,
  chevron = false,
  titleColor,
}: ListItemProps) {
  const c = useColors();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="label" numberOfLines={1} color={titleColor}>
          {title}
        </Text>
        {typeof subtitle === "string" ? (
          <Text variant="small" muted numberOfLines={2}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {right}
      {chevron ? (
        <Icon name="chevron-forward" size={16} color={c.textFaint} />
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.listItem}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.listItem, pressed && { opacity: 0.6 }]}
    >
      {body}
    </Pressable>
  );
}

/** A row with a time or short label on the left (schedules, history) */
export function TimeRow({
  time,
  title,
  subtitle,
  right,
  onPress,
}: {
  time: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const c = useColors();
  return (
    <ListItem
      left={
        <RNText
          style={[font("800"), { fontSize: 11.5, color: c.accent, width: 64 }]}
          numberOfLines={2}
        >
          {time}
        </RNText>
      }
      title={title}
      subtitle={subtitle}
      right={right}
      onPress={onPress}
    />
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
}: PropsWithChildren<
  Omit<ListItemProps, "onPress" | "chevron"> & { defaultOpen?: boolean }
>) {
  const [open, setOpen] = useState(defaultOpen);
  const c = useColors();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [styles.listItem, pressed && { opacity: 0.7 }]}
      >
        {left}
        <View style={{ flex: 1, gap: 1 }}>
          <Text variant="label" numberOfLines={1}>
            {title}
          </Text>
          {typeof subtitle === "string" ? (
            <Text variant="small" muted numberOfLines={2}>
              {subtitle}
            </Text>
          ) : (
            subtitle
          )}
        </View>
        {right}
        <Icon
          name={open ? "chevron-up" : "chevron-down"}
          size={16}
          color={open ? c.accent : c.textSecondary}
        />
      </Pressable>
      {open ? <View style={styles.accordionBody}>{children}</View> : null}
    </View>
  );
}

/** Soft box with a small label, a big value and an optional note */
export function Stat({
  label,
  value,
  sub,
  tone,
  onPress,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: Tone;
  onPress?: () => void;
}) {
  const c = useColors();
  const fg = tone ? toneColors(tone, c)[1] : c.text;
  const body = (
    <>
      <Text variant="small" muted style={{ fontSize: 11.5 }}>
        {label}
      </Text>
      <RNText
        style={[font("800"), { fontSize: 18, color: fg }]}
        numberOfLines={1}
      >
        {value}
      </RNText>
      {sub ? (
        <Text
          variant="small"
          muted
          style={{ fontSize: 11.5 }}
          numberOfLines={1}
        >
          {sub}
        </Text>
      ) : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.stat,
          { backgroundColor: c.backgroundElement },
          pressed && { opacity: 0.7 },
        ]}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View style={[styles.stat, { backgroundColor: c.backgroundElement }]}>
      {body}
    </View>
  );
}

/** Stats in two columns */
export function StatGrid({ children }: PropsWithChildren) {
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return (
    <View style={{ gap: 8 }}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 8 }}>
          {r.map((x, j) => (
            <View key={j} style={{ flex: 1 }}>
              {x}
            </View>
          ))}
          {r.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

/** The green money card: big amount, progress and two numbers under it */
export function MoneyHero({
  label,
  value,
  of,
  progress,
  left,
  right,
  children,
}: PropsWithChildren<{
  label: string;
  value: string;
  of?: string;
  progress?: number;
  left?: string;
  right?: string;
}>) {
  const c = useColors();
  return (
    <View style={[styles.hero, { backgroundColor: c.accent }]}>
      <Text variant="small" color="rgba(255,255,255,0.85)">
        {label}
      </Text>
      <RNText
        style={[
          font("800"),
          {
            color: "#fff",
            fontSize: 26,
            marginTop: 2,
            marginBottom: progress != null ? 10 : 4,
          },
        ]}
      >
        {value}
        {of ? (
          <RNText
            style={[
              font("500"),
              { fontSize: 13, color: "rgba(255,255,255,0.85)" },
            ]}
          >{`  ${of}`}</RNText>
        ) : null}
      </RNText>
      {progress != null ? <ProgressBar value={progress} onAccent /> : null}
      {left || right ? (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginTop: 7,
          }}
        >
          <Text variant="small" color="rgba(255,255,255,0.92)">
            {left}
          </Text>
          <Text variant="small" color="rgba(255,255,255,0.92)">
            {right}
          </Text>
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function ProgressBar({
  value,
  onAccent,
  color,
  height = 8,
}: {
  value: number;
  onAccent?: boolean;
  color?: string;
  height?: number;
}) {
  const c = useColors();
  const pct =
    `${Math.round(Math.max(0, Math.min(1, value || 0)) * 100)}%` as const;
  return (
    <View
      style={{
        height,
        borderRadius: 99,
        overflow: "hidden",
        backgroundColor: onAccent ? "rgba(255,255,255,0.25)" : c.border,
      }}
    >
      <View
        style={{
          width: pct,
          height: "100%",
          borderRadius: 99,
          backgroundColor: color ?? (onAccent ? c.yellow : c.accent),
        }}
      />
    </View>
  );
}

/** A row with an on/off switch */
export function Toggle({
  title,
  subtitle,
  value,
  onChange,
  disabled,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      onPress={() => !disabled && onChange(!value)}
      style={[styles.listItem, disabled && { opacity: 0.5 }]}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="label">{title}</Text>
        {subtitle ? (
          <Text variant="small" muted>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: "#CFD8D4", true: c.accent }}
        thumbColor="#fff"
        {...(Platform.OS === "web"
          ? ({ activeThumbColor: "#fff" } as object)
          : {})}
      />
    </Pressable>
  );
}

export type StepState = "done" | "now" | "todo";

/** A numbered checklist (setup steps, payment setup) */
export function Steps({
  steps,
}: {
  steps: {
    title: string;
    subtitle?: string;
    state: StepState;
    onPress?: () => void;
  }[];
}) {
  const c = useColors();
  return (
    <View>
      {steps.map((s, i) => {
        const bg =
          s.state === "done"
            ? c.success
            : s.state === "now"
              ? c.yellow
              : c.backgroundElement;
        const fg =
          s.state === "done"
            ? "#fff"
            : s.state === "now"
              ? c.text
              : c.textSecondary;
        const row = (
          <>
            <View style={[styles.stepDot, { backgroundColor: bg }]}>
              {s.state === "done" ? (
                <Icon name="checkmark" size={13} color={fg} />
              ) : (
                <RNText style={[font("800"), { fontSize: 11, color: fg }]}>
                  {i + 1}
                </RNText>
              )}
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text variant="label">{s.title}</Text>
              {s.subtitle ? (
                <Text variant="small" muted>
                  {s.subtitle}
                </Text>
              ) : null}
            </View>
            {s.onPress && s.state !== "done" ? (
              <Icon name="chevron-forward" size={16} color={c.textFaint} />
            ) : null}
          </>
        );
        return s.onPress ? (
          <Pressable
            key={i}
            onPress={s.onPress}
            style={({ pressed }) => [styles.step, pressed && { opacity: 0.6 }]}
          >
            {row}
          </Pressable>
        ) : (
          <View key={i} style={styles.step}>
            {row}
          </View>
        );
      })}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: IconName;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <View
      style={{
        alignItems: "center",
        gap: 8,
        paddingVertical: Spacing.four,
        paddingHorizontal: Spacing.two,
      }}
    >
      <IconTile name={icon} size={56} />
      <Text variant="heading" center>
        {title}
      </Text>
      {text ? (
        <Text
          muted
          center
          variant="small"
          style={{ fontSize: 13.5, lineHeight: 19 }}
        >
          {text}
        </Text>
      ) : null}
      {action ? (
        <View style={{ alignSelf: "stretch", marginTop: 6 }}>{action}</View>
      ) : null}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

export function Row({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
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
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
    paddingTop: 14,
  },
  footer: {
    paddingHorizontal: Spacing.three,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: 8,
  },
  hero: { borderRadius: Radius.xl, padding: 16 },
  display: {
    ...font("800"),
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  title: { ...font("800"), fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  heading: { ...font("700"), fontSize: 16, lineHeight: 22 },
  body: { ...font("400"), fontSize: 15, lineHeight: 21 },
  small: { ...font("500"), fontSize: 12.5, lineHeight: 17 },
  label: { ...font("700"), fontSize: 14, lineHeight: 19 },
  caption: { ...font("700"), fontSize: 12, lineHeight: 16 },
  amount: { ...font("800"), fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  button: {
    minHeight: 46,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonSmall: {
    minHeight: 32,
    borderRadius: Radius.sm,
    paddingHorizontal: 11,
  },
  buttonText: { ...font("700"), fontSize: 14.5 },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBadge: {
    position: "absolute",
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: Colors.coral,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.background,
  },
  iconBadgeText: { ...font("800"), color: "#fff", fontSize: 10 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 12,
    backgroundColor: Colors.background,
  },
  input: { ...font("500"), flex: 1, minHeight: 44, fontSize: 15 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    alignSelf: "flex-start",
    borderRadius: Radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { ...font("700"), fontSize: 11 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
  },
  segmented: { flexDirection: "row", borderRadius: 11, padding: 3, gap: 3 },
  segment: {
    flex: 1,
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: 9,
  },
  segmentOn: {
    backgroundColor: Colors.background,
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
  },
  notice: { borderRadius: Radius.md, padding: 12, gap: 10 },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: 20,
    marginTop: 4,
    paddingHorizontal: 2,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 10,
    minHeight: 48,
  },
  accordionBody: { paddingBottom: 12, gap: 12 },
  stat: {
    borderRadius: Radius.md,
    paddingVertical: 9,
    paddingHorizontal: 11,
    gap: 1,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  step: {
    flexDirection: "row",
    gap: 11,
    paddingVertical: 9,
    alignItems: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    flexWrap: "wrap",
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.background,
  },
});
