import "react-native-url-polyfill/auto";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured =
  SUPABASE_URL.startsWith("http") && SUPABASE_ANON_KEY.length > 0;

/**
 * Custom expo-secure-store adapter so Supabase Auth JWTs are NEVER stored in
 * plain AsyncStorage. Values exceeding SecureStore's 2048-byte limit on
 * Android/iOS are safely chunked across multiple keys.
 */
const CHUNK_SIZE = 1800;

async function secureGetItem(key: string): Promise<string | null> {
  const countRaw = await SecureStore.getItemAsync(`${key}__chunks`);
  if (!countRaw) {
    return SecureStore.getItemAsync(key);
  }
  const count = Number.parseInt(countRaw, 10);
  if (Number.isNaN(count) || count <= 0) {
    return null;
  }
  let combined = "";
  for (let i = 0; i < count; i++) {
    const chunk = await SecureStore.getItemAsync(`${key}__chunk_${i}`);
    if (chunk === null) {
      return null;
    }
    combined += chunk;
  }
  return combined;
}

async function secureSetItem(key: string, value: string): Promise<void> {
  // Clean up any previous chunked representation first.
  await secureRemoveItem(key);

  if (value.length <= CHUNK_SIZE) {
    await SecureStore.setItemAsync(key, value);
    return;
  }

  const chunkCount = Math.ceil(value.length / CHUNK_SIZE);
  for (let i = 0; i < chunkCount; i++) {
    const slice = value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    await SecureStore.setItemAsync(`${key}__chunk_${i}`, slice);
  }
  await SecureStore.setItemAsync(`${key}__chunks`, String(chunkCount));
}

async function secureRemoveItem(key: string): Promise<void> {
  const countRaw = await SecureStore.getItemAsync(`${key}__chunks`);
  if (countRaw) {
    const count = Number.parseInt(countRaw, 10);
    if (!Number.isNaN(count) && count > 0) {
      for (let i = 0; i < count; i++) {
        await SecureStore.deleteItemAsync(`${key}__chunk_${i}`);
      }
    }
    await SecureStore.deleteItemAsync(`${key}__chunks`);
  }
  await SecureStore.deleteItemAsync(key);
}

const ExpoSecureStoreAdapter = {
  getItem: secureGetItem,
  setItem: secureSetItem,
  removeItem: secureRemoveItem,
};

/**
 * expo-secure-store has no web implementation. Use window.localStorage only
 * when running in a web browser, while keeping SecureStore strictly on iOS/Android.
 */
const WebStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(key);
  },
};

export const supabase = createClient(
  SUPABASE_URL || "https://placeholder.supabase.co",
  SUPABASE_ANON_KEY || "placeholder-anon-key",
  {
    auth: {
      storage: Platform.OS === "web" ? WebStorageAdapter : ExpoSecureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);
