import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AcademyLogo, Avatar, Badge, Icon, IconButton, Text, useColors, type IconName } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useBrand } from '@/lib/brand';
import { formatPhone } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type MenuState = { open: () => void; unread: number; refreshUnread: () => void };
const MenuContext = createContext<MenuState>({ open: () => {}, unread: 0, refreshUnread: () => {} });

export const useMenu = () => useContext(MenuContext);

const ROLE_LABEL = { owner: 'Academy owner', student: 'Student', parent: 'Parent' } as const;
const WIDTH = 300;

/** Slide-in side menu (hamburger) holding navigation and less-used actions */
export function MenuProvider({ children }: PropsWithChildren) {
  const { session, profile, signOut } = useAuth();
  const uid = session?.user.id;
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [unread, setUnread] = useState(0);
  const [slide] = useState(() => new Animated.Value(0));
  const c = useColors();
  const brand = useBrand();

  const refreshUnread = useCallback(async () => {
    if (!uid) return;
    const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
    setUnread(count ?? 0);
  }, [uid]);

  // Keep the unread count live
  useEffect(() => {
    if (!uid) return;
    const load = () =>
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null)
        .then(({ count }) => setUnread(count ?? 0));
    load();
    const channel = supabase
      .channel(`unread-${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [uid]);

  const open = useCallback(() => {
    setVisible(true);
    Animated.timing(slide, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [slide]);

  const close = useCallback(
    (then?: () => void) => {
      Animated.timing(slide, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
        setVisible(false);
        then?.();
      });
    },
    [slide],
  );

  const go = (to: () => void) => close(to);
  const role = profile?.primary_role ?? 'student';

  // The user's own role comes first; the others stay available but out of the way
  const getStarted: { key: string; icon: IconName; title: string; onPress: () => void }[] = [
    { key: 'owner', icon: 'business-outline', title: 'Create an academy', onPress: () => router.push('/academy/new') },
    { key: 'student', icon: 'enter-outline', title: 'Join an academy', onPress: () => router.push({ pathname: '/join', params: { mode: 'self' } }) },
    { key: 'parent', icon: 'person-add-outline', title: 'Add my child', onPress: () => router.push({ pathname: '/join', params: { mode: 'child' } }) },
  ];
  getStarted.sort((a, b) => (a.key === role ? -1 : b.key === role ? 1 : 0));

  return (
    <MenuContext.Provider value={{ open, unread, refreshUnread }}>
      {children}
      <Modal visible={visible} transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent>
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: slide }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Close menu" />
        </Animated.View>
        <Animated.View
          style={[
            styles.panel,
            { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 },
            { transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-WIDTH, 0] }) }] },
          ]}>
          {brand && (
            <View style={styles.brand}>
              <AcademyLogo url={brand.logoUrl} name={brand.name} size={44} />
              <Text variant="heading" numberOfLines={2} style={{ flex: 1 }}>
                {brand.name}
              </Text>
            </View>
          )}
          <View style={[styles.profile, { backgroundColor: c.accentTint }]}>
            <Avatar name={profile?.full_name ?? '?'} size={52} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="heading" numberOfLines={1}>
                {profile?.full_name}
              </Text>
              <Text variant="small" muted>
                {formatPhone(profile?.phone)}
              </Text>
              <Badge label={ROLE_LABEL[role]} tone="accent" />
            </View>
            <IconButton icon="close" label="Close menu" onPress={() => close()} />
          </View>

          <ScrollView contentContainerStyle={{ gap: 4, paddingVertical: 8 }}>
            <MenuItem icon="home-outline" title="Home" onPress={() => go(() => router.dismissTo('/'))} />
            <MenuItem
              icon="notifications-outline"
              title="Alerts"
              right={unread ? <Badge label={String(unread)} tone="danger" /> : undefined}
              onPress={() => go(() => router.push('/notifications'))}
            />
            <Text variant="caption" style={styles.group}>
              More
            </Text>
            {getStarted.map((g) => (
              <MenuItem key={g.key} icon={g.icon} title={g.title} onPress={() => go(g.onPress)} />
            ))}
          </ScrollView>

          <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: Colors.border, paddingTop: 8 }}>
            <MenuItem icon="log-out-outline" title="Sign out" danger onPress={() => go(signOut)} />
            <Text variant="small" style={{ color: Colors.textFaint, paddingHorizontal: 16, paddingTop: 8 }}>
              StudioPass · version 1.0
            </Text>
          </View>
        </Animated.View>
      </Modal>
    </MenuContext.Provider>
  );
}

function MenuItem({
  icon,
  title,
  onPress,
  right,
  danger,
}: {
  icon: IconName;
  title: string;
  onPress: () => void;
  right?: ReactNode;
  danger?: boolean;
}) {
  const c = useColors();
  const color = danger ? c.danger : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && { backgroundColor: c.accentSoft }]}>
      <Icon name={icon} size={22} color={danger ? c.danger : c.accent} />
      <Text variant="label" color={color} style={{ flex: 1, fontSize: 16 }}>
        {title}
      </Text>
      {right}
    </Pressable>
  );
}

/** Hamburger button for the header */
export function MenuButton() {
  const { open } = useMenu();
  return <IconButton icon="menu" label="Open menu" onPress={open} size={26} />;
}

/** Bell with unread count for the header */
export function AlertsButton() {
  const { unread } = useMenu();
  return <IconButton icon="notifications-outline" label="Alerts" badge={unread} onPress={() => router.push('/notifications')} />;
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(14, 26, 43, 0.35)' },
  panel: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: WIDTH,
    backgroundColor: Colors.background,
    paddingHorizontal: 12,
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
    boxShadow: '4px 0 24px rgba(14, 26, 43, 0.15)',
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    marginBottom: 8,
    borderRadius: 16,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingBottom: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 13, borderRadius: 12 },
  group: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
});
