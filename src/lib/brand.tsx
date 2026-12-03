import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useSyncExternalStore } from "react";

import { brandPalette, type Palette } from "@/constants/theme";
import { supabase } from "@/lib/supabase";

/**
 * Academy branding. After sign-in the app takes the colour and logo of the academy the user is
 * looking at. Before sign-in (and with no academy) it uses the StudioPass blue.
 */
export type Brand = {
  name: string;
  color: string | null;
  logoUrl: string | null;
};

/** The academy fields a screen needs to apply its brand */
export type BrandSource = {
  name: string;
  brand_color: string | null;
  logo_path: string | null;
};

const KEY = "studiopass.brand";
let current: Brand | null = null;
let changes = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getBrand = () => current;

export function logoUrl(path: string | null | undefined): string | null {
  return path
    ? supabase.storage.from("academy-logos").getPublicUrl(path).data.publicUrl
    : null;
}

export function toBrand(a: BrandSource | null): Brand | null {
  return a
    ? { name: a.name, color: a.brand_color, logoUrl: logoUrl(a.logo_path) }
    : null;
}

export function setBrand(brand: Brand | null) {
  changes++;
  if (JSON.stringify(brand) === JSON.stringify(current)) return;
  current = brand;
  listeners.forEach((l) => l());
  // Remembered so the app opens in the right colours next time
  (brand
    ? AsyncStorage.setItem(KEY, JSON.stringify(brand))
    : AsyncStorage.removeItem(KEY)
  ).catch(() => {});
}

/** Put back the brand from the last time the app was open (signed-in users only) */
export async function restoreBrand() {
  const before = changes;
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!saved || changes !== before) return; // a screen already chose a brand
  try {
    current = JSON.parse(saved) as Brand;
    listeners.forEach((l) => l());
  } catch {
    // ignore a damaged value
  }
}

export function useBrand(): Brand | null {
  return useSyncExternalStore(subscribe, getBrand, getBrand);
}

/** App colours for the current brand */
export function useColors(): Palette {
  return brandPalette(useBrand()?.color);
}

/**
 * Use this academy's brand while the screen is in front.
 * `undefined` = still loading (keep the current brand), `null` = StudioPass default.
 */
export function useApplyBrand(source: BrandSource | null | undefined) {
  const key =
    source === undefined ? undefined : JSON.stringify(toBrand(source));
  useFocusEffect(
    useCallback(() => {
      if (key !== undefined) setBrand(JSON.parse(key) as Brand | null);
    }, [key]),
  );
}
