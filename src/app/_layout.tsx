import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";
import { DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

import { AlertsButton, UnreadProvider } from "@/components/alerts";
import { EmptyState, Loading, Screen } from "@/components/ui";
import { Colors, font } from "@/constants/theme";
import { AppStateProvider, useApp } from "@/lib/app-state";
import { AuthProvider, useAuth } from "@/lib/auth";
import { setBrand, useColors } from "@/lib/brand";
import { listenForPushTaps, registerForPush } from "@/lib/push";
import { isConfigured } from "@/lib/supabase";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const c = useColors();
  const theme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: c.accent,
      background: c.background,
      card: c.background,
      text: c.text,
      border: c.border,
    },
  };
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="dark" />
      <AuthProvider>
        <AppStateProvider>
          <UnreadProvider>
            <AppStack />
          </UnreadProvider>
        </AppStateProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

function AppStack() {
  const { loading: authLoading, session, profile } = useAuth();
  const app = useApp();
  const c = useColors();

  const signedIn = !!session;
  const ready = signedIn && !!profile;
  const userId = ready ? session.user.id : null;
  const loading = authLoading || (ready && app.loading);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // Signed out or setting up: always the StudioPass colours
  useEffect(() => {
    if (!authLoading && !ready) setBrand(null);
  }, [authLoading, ready]);

  // Phone alerts: save this phone's push token and open the right screen on tap
  useEffect(() => {
    if (!userId) return;
    let stop = () => {};
    registerForPush().catch(() => {});
    listenForPushTaps().then((unsubscribe) => (stop = unsubscribe));
    return () => stop();
  }, [userId]);

  if (!isConfigured) return <NotConfigured />;
  if (loading) return <Loading />;

  const plain = { headerStyle: { backgroundColor: Colors.background } };
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: c.accent,
        headerTitleStyle: {
          ...font("700"),
          color: Colors.text,
          fontSize: 16.5,
        },
        headerShadowVisible: true,
        contentStyle: { backgroundColor: Colors.background },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ title: "Log in" }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !profile}>
        <Stack.Screen
          name="onboarding"
          options={{ title: "Welcome", headerBackVisible: false }}
        />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="academy/new"
          options={{ title: "Set up your academy", ...plain }}
        />
        <Stack.Screen
          name="academy/[id]/setup"
          options={{ title: "Get started" }}
        />
        <Stack.Screen
          name="academy/[id]/batch-new"
          options={{ title: "New batch" }}
        />
        <Stack.Screen
          name="academy/[id]/branding"
          options={{ title: "Logo and colour" }}
        />
        <Stack.Screen
          name="academy/[id]/profile"
          options={{ title: "Academy profile" }}
        />
        <Stack.Screen
          name="academy/[id]/invite"
          options={{ title: "Invite students" }}
        />
        <Stack.Screen
          name="academy/[id]/fee-plans"
          options={{ title: "Fee plans" }}
        />
        <Stack.Screen
          name="academy/[id]/qr"
          options={{ title: "Check-in QR" }}
        />
        <Stack.Screen
          name="academy/[id]/reminders"
          options={{ title: "Reminders" }}
        />
        <Stack.Screen
          name="academy/[id]/reports"
          options={{ title: "Reports" }}
        />
        <Stack.Screen
          name="academy/[id]/leads"
          options={{ title: "Trial leads" }}
        />
        <Stack.Screen
          name="academy/[id]/practice"
          options={{ title: "Practice bits" }}
        />
        <Stack.Screen
          name="academy/[id]/staff"
          options={{ title: "Staff & trainers" }}
        />
        <Stack.Screen
          name="academy/[id]/payments-setup"
          options={{ title: "Payments setup" }}
        />
        <Stack.Screen
          name="academy/[id]/notices"
          options={{ title: "Notices" }}
        />
        <Stack.Screen name="batch/[id]" options={{ title: "" }} />
        <Stack.Screen
          name="student/[id]"
          options={{ title: "Student", headerRight: () => <AlertsButton /> }}
        />
        <Stack.Screen
          name="record-payment"
          options={{ title: "Record payment" }}
        />
        <Stack.Screen name="receipt/[id]" options={{ title: "Receipt" }} />
        <Stack.Screen name="checkin" options={{ title: "Check in" }} />
        <Stack.Screen name="join" options={{ title: "Join your academy" }} />
        <Stack.Screen name="subscription" options={{ title: "Your plan" }} />
        <Stack.Screen name="invite/[id]" options={{ title: "Welcome" }} />
        <Stack.Screen name="notifications" options={{ title: "Alerts" }} />
      </Stack.Protected>
      {/* Public trial-booking page: works without signing in */}
      <Stack.Screen
        name="book/[code]"
        options={{ title: "Book a free trial" }}
      />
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
