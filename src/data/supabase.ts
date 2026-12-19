import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export const isSupabaseConfigured =
  SUPABASE_URL.startsWith('https://') &&
  !SUPABASE_URL.includes('YOUR_PROJECT_REF') &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY');

const SECURE_CHUNK_SIZE = 1800; // Safely under Android/iOS 2048-byte SecureStore limit

function chunkCountKey(key: string): string {
  return `${key}.__chunks`;
}

function chunkItemKey(key: string, idx: number): string {
  return `${key}.__c${idx}`;
}

/**
 * Chunked hardware-backed storage adapter for Supabase Auth sessions.
 * Splits large JWT sessions across <= 1800-byte SecureStore entries so
 * Android Keystore / iOS Keychain never truncate or reject large sessions.
 */
const secureStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      try {
        return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
      } catch {
        return null;
      }
    }
    try {
      const countRaw = await SecureStore.getItemAsync(chunkCountKey(key));
      if (!countRaw) {
        return await SecureStore.getItemAsync(key);
      }
      const count = Number.parseInt(countRaw, 10);
      if (!Number.isFinite(count) || count <= 0) {
        return null;
      }
      const parts: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const part = await SecureStore.getItemAsync(chunkItemKey(key, i));
        if (part === null) return null;
        parts.push(part);
      }
      return parts.join('');
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(key, value);
        }
      } catch {
        // Ignore web storage quota errors
      }
      return;
    }
    try {
      const prevCountRaw = await SecureStore.getItemAsync(chunkCountKey(key));
      const prevCount = prevCountRaw ? Number.parseInt(prevCountRaw, 10) : 0;

      const chunks: string[] = [];
      for (let i = 0; i < value.length; i += SECURE_CHUNK_SIZE) {
        chunks.push(value.slice(i, i + SECURE_CHUNK_SIZE));
      }
      if (chunks.length === 0) {
        chunks.push('');
      }

      for (let i = 0; i < chunks.length; i += 1) {
        await SecureStore.setItemAsync(chunkItemKey(key, i), chunks[i] ?? '');
      }
      await SecureStore.setItemAsync(chunkCountKey(key), String(chunks.length));

      // Clean up any leftover chunks from a previously larger session
      for (let i = chunks.length; i < prevCount; i += 1) {
        await SecureStore.deleteItemAsync(chunkItemKey(key, i));
      }
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Never crash auth flow on keychain transient errors
    }
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(key);
        }
      } catch {
        // Ignore
      }
      return;
    }
    try {
      const countRaw = await SecureStore.getItemAsync(chunkCountKey(key));
      const count = countRaw ? Number.parseInt(countRaw, 10) : 0;
      for (let i = 0; i < count; i += 1) {
        await SecureStore.deleteItemAsync(chunkItemKey(key, i));
      }
      await SecureStore.deleteItemAsync(chunkCountKey(key));
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Ignore
    }
  },
};

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!clientInstance) {
    clientInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: secureStorageAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
        flowType: 'pkce',
      },
    });
  }
  return clientInstance;
}
