import { z } from 'zod';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  constantTimeEqual,
  hashPinWithSalt,
  INITIAL_LOCKOUT_STATE,
  isValidPin,
  type PinLockoutState,
} from '@/domain/pinLock';
import { generateUuidV4 } from '@/domain/types';

const PIN_STORAGE_KEY = 'spendly_local_pin_v1';
const PIN_LOCKOUT_KEY = 'spendly_local_pin_lockout_v1';

interface StoredPinRecord {
  salt: string;
  hash: string;
}

const LockoutSchema = z.object({
  failedAttempts: z.number().int().min(0),
  lockedUntilMs: z.number().int().min(0).nullable(),
});

async function readKey(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return window.localStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}
async function writeKey(key: string, value: string) {
  if (Platform.OS === 'web') return window.localStorage.setItem(key, value);
  return SecureStore.setItemAsync(key, value);
}
async function deleteKey(key: string) {
  if (Platform.OS === 'web') return window.localStorage.removeItem(key);
  return SecureStore.deleteItemAsync(key);
}

export async function hasStoredPin(): Promise<boolean> {
  const raw = await readKey(PIN_STORAGE_KEY);
  return raw !== null && raw.length > 0;
}

export async function savePin(pin: string): Promise<void> {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const salt = generateUuidV4();
  const hash = hashPinWithSalt(pin, salt);
  const record: StoredPinRecord = { salt, hash };
  await writeKey(PIN_STORAGE_KEY, JSON.stringify(record));
  await clearPinLockout();
}

export async function verifyStoredPin(pin: string): Promise<boolean> {
  if (!isValidPin(pin)) return false;
  const raw = await readKey(PIN_STORAGE_KEY);
  if (!raw) return false;
  try {
    const parsed = z.object({ salt: z.string(), hash: z.string() }).parse(JSON.parse(raw));
    const candidate = hashPinWithSalt(pin, parsed.salt);
    return constantTimeEqual(candidate, parsed.hash);
  } catch {
    return false;
  }
}

export async function readPinLockout(): Promise<PinLockoutState> {
  try {
    const raw = await readKey(PIN_LOCKOUT_KEY);
    if (!raw) return INITIAL_LOCKOUT_STATE;
    const parsed = LockoutSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : INITIAL_LOCKOUT_STATE;
  } catch {
    return INITIAL_LOCKOUT_STATE;
  }
}

export async function savePinLockout(state: PinLockoutState): Promise<void> {
  try {
    await writeKey(PIN_LOCKOUT_KEY, JSON.stringify(state));
  } catch {
    // Best-effort persistence
  }
}

export async function clearPinLockout(): Promise<void> {
  try {
    await deleteKey(PIN_LOCKOUT_KEY);
  } catch {
    // Best-effort cleanup
  }
}

export async function clearStoredPin(): Promise<void> {
  await deleteKey(PIN_STORAGE_KEY);
  await clearPinLockout();
}
