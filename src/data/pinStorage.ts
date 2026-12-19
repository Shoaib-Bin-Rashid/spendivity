import {z} from 'zod';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { constantTimeEqual, hashPinWithSalt, isValidPin } from '@/domain/pinLock';
import { generateUuidV4 } from '@/domain/types';

const PIN_STORAGE_KEY = 'spendly_local_pin_v1';

interface StoredPinRecord {
  salt: string;
  hash: string;
}

async function readRaw():Promise<string|null>{
  if(Platform.OS==='web')return window.localStorage.getItem(PIN_STORAGE_KEY);
  return SecureStore.getItemAsync(PIN_STORAGE_KEY);
}
async function writeRaw(value:string){
  if(Platform.OS==='web')return window.localStorage.setItem(PIN_STORAGE_KEY,value);
  return SecureStore.setItemAsync(PIN_STORAGE_KEY,value);
}
async function deleteRaw(){
  if(Platform.OS==='web')return window.localStorage.removeItem(PIN_STORAGE_KEY);
  return SecureStore.deleteItemAsync(PIN_STORAGE_KEY);
}
export async function hasStoredPin(): Promise<boolean> {
  const raw = await readRaw();
  return raw !== null && raw.length > 0;
}

export async function savePin(pin: string): Promise<void> {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const salt = generateUuidV4();
  const hash = hashPinWithSalt(pin, salt);
  const record: StoredPinRecord = { salt, hash };
  await writeRaw(JSON.stringify(record));
}

export async function verifyStoredPin(pin: string): Promise<boolean> {
  if (!isValidPin(pin)) return false;
  const raw = await readRaw();
  if (!raw) return false;
  try {
    const parsed=z.object({salt:z.string(),hash:z.string()}).parse(JSON.parse(raw));
    if (typeof parsed.salt !== 'string' || typeof parsed.hash !== 'string') {
      return false;
    }
    const candidate = hashPinWithSalt(pin, parsed.salt);
    return constantTimeEqual(candidate, parsed.hash);
  } catch {
    return false;
  }
}

export async function clearStoredPin(): Promise<void> {
  await deleteRaw();
}
