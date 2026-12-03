import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { Loading, Screen, Text, useColors } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { listenForPushTaps, registerForPush } from '@/lib/push';
import { isConfigured } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <AppStack />
      </AuthProvider>
    </ThemeProvider>
  );
}

function AppStack() {
  const { loading, session, profile } = useAuth();
  const c = useColors();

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
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.background },
        headerBackButtonDisplayMode: 'minimal',
      }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !profile}>
        <Stack.Screen name="onboarding" options={{ title: 'Your profile', headerBackVisible: false }} />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="index" options={{ title: 'StudioPass' }} />
        <Stack.Screen name="academy/new" options={{ title: 'New academy' }} />
        <Stack.Screen name="academy/[id]/index" options={{ title: 'Academy' }} />
        <Stack.Screen name="academy/[id]/batch-new" options={{ title: 'New batch' }} />
        <Stack.Screen name="academy/[id]/location" options={{ title: 'Studio location' }} />
        <Stack.Screen name="notifications" options={{ title: 'Alerts' }} />
        <Stack.Screen name="join" options={{ title: 'Join an academy' }} />
        <Stack.Screen name="student/[id]" options={{ title: 'Membership' }} />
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
      <Text variant="title">Almost there</Text>
      <Text>
        The app is not connected to its database yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY to
        the .env.local file, then restart with npx expo start.
      </Text>
    </Screen>
  );
}
