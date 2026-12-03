import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AlertsButton, MenuButton, MenuProvider } from '@/components/app-menu';
import { EmptyState, Loading, Screen } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { listenForPushTaps, registerForPush } from '@/lib/push';
import { isConfigured } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

// The app always uses the light blue-and-white theme
const theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.accent,
    background: Colors.background,
    card: Colors.background,
    text: Colors.text,
    border: Colors.border,
  },
};

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="dark" />
      <AuthProvider>
        <MenuProvider>
          <AppStack />
        </MenuProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function AppStack() {
  const { loading, session, profile } = useAuth();

  const signedIn = !!session;
  const ready = signedIn && !!profile;
  const userId = ready ? session.user.id : null;

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // Phone alerts: save this phone's push token for the signed-in user and open the right screen on tap
  useEffect(() => {
    if (!userId) return;
    let stop = () => {};
    registerForPush().catch(() => {});
    listenForPushTaps().then((unsubscribe) => (stop = unsubscribe));
    return () => stop();
  }, [userId]);

  if (!isConfigured) return <NotConfigured />;
  if (loading) return <Loading />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: Colors.accentTint },
        headerTintColor: Colors.accent,
        headerTitleStyle: { color: Colors.text, fontWeight: '700', fontSize: 17 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: Colors.background },
        headerBackButtonDisplayMode: 'minimal',
        headerRight: () => <AlertsButton />,
      }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !profile}>
        <Stack.Screen
          name="onboarding"
          options={{ title: 'Welcome', headerBackVisible: false, headerRight: undefined, headerStyle: { backgroundColor: Colors.background } }}
        />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="index" options={{ title: '', headerLeft: () => <MenuButton /> }} />
        <Stack.Screen name="academy/new" options={{ title: 'New academy', headerStyle: { backgroundColor: Colors.background } }} />
        <Stack.Screen name="academy/[id]/index" options={{ title: '' }} />
        <Stack.Screen name="academy/[id]/batch-new" options={{ title: 'New batch', headerStyle: { backgroundColor: Colors.background } }} />
        <Stack.Screen name="academy/[id]/location" options={{ title: 'Studio location', headerStyle: { backgroundColor: Colors.background } }} />
        <Stack.Screen name="join" options={{ title: 'Join an academy', headerStyle: { backgroundColor: Colors.background } }} />
        <Stack.Screen name="student/[id]" options={{ title: '' }} />
        <Stack.Screen name="notifications" options={{ title: 'Alerts', headerRight: undefined, headerStyle: { backgroundColor: Colors.background } }} />
      </Stack.Protected>
    </Stack>
  );
}

function NotConfigured() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return (
    <Screen>
      <EmptyState
        icon="cloud-offline-outline"
        title="Almost there"
        text="The app is not connected to its database yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY to .env.local, then restart with npx expo start."
      />
    </Screen>
  );
}
