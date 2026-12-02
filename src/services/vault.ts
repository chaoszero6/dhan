/**
 * Document vault session.
 *  - Header (salt + PIN-wrapped DEK) in the keystore; DEK only in memory while unlocked.
 *  - Optional biometric unlock: DEK copy stored in SecureStore behind requireAuthentication.
 *  - Auto-locks after IDLE_MS or when the app goes to background.
 *  - 5 wrong PINs → exponential lockout.
 */
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { createVaultHeader, fromB64, open, openString, rewrapVaultHeader, seal, sealString, toB64, unlockVaultHeader, type VaultHeader } from '@/crypto/core';
import { secureDelete, secureGet, secureGetWithAuth, secureSet } from '@/db/secure';
import { uid } from '@/store';
import { deleteBlob, readBlob, readPickedBytes, writeBlob } from './vaultFiles';

const HEADER = 'vault.header';
const BIO = 'vault.dek.bio';
const FAILS = 'vault.fails';
const IDLE_MS = 3 * 60 * 1000;

let dek: Uint8Array | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(unlocked: boolean) => void>();

function notify() {
  listeners.forEach((l) => l(!!dek));
}

export function onVaultChange(fn: (unlocked: boolean) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function touch() {
  if (timer) clearTimeout(timer);
  if (dek) timer = setTimeout(lockVault, IDLE_MS);
}

export function lockVault() {
  if (dek) dek.fill(0);
  dek = null;
  if (timer) clearTimeout(timer);
  notify();
}

export function isUnlocked() {
  return !!dek;
}

export async function hasVault(): Promise<boolean> {
  return !!(await secureGet(HEADER));
}

export async function setupVault(pin: string) {
  const { header, dek: key } = await createVaultHeader(pin);
  await secureSet(HEADER, JSON.stringify(header));
  dek = key;
  touch();
  notify();
}

async function getFails(): Promise<{ count: number; until: number }> {
  const v = await secureGet(FAILS);
  return v ? JSON.parse(v) : { count: 0, until: 0 };
}

export async function lockoutRemaining(): Promise<number> {
  const f = await getFails();
  return Math.max(0, f.until - Date.now());
}

export async function unlockWithPin(pin: string, onProgress?: (p: number) => void): Promise<boolean> {
  const wait = await lockoutRemaining();
  if (wait > 0) throw new Error(`Too many attempts. Try again in ${Math.ceil(wait / 1000)}s`);
  const raw = await secureGet(HEADER);
  if (!raw) throw new Error('Vault not set up');
  try {
    dek = await unlockVaultHeader(JSON.parse(raw) as VaultHeader, pin, onProgress);
    await secureSet(FAILS, JSON.stringify({ count: 0, until: 0 }));
    touch();
    notify();
    return true;
  } catch {
    const f = await getFails();
    const count = f.count + 1;
    const until = count >= 5 ? Date.now() + 30000 * Math.pow(2, count - 5) : 0;
    await secureSet(FAILS, JSON.stringify({ count, until }));
    return false;
  }
}

export async function biometricAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
}

export async function biometricEnabled(): Promise<boolean> {
  return !!(await secureGet(`${BIO}.on`));
}

export async function enableBiometric(): Promise<void> {
  if (!dek) throw new Error('Unlock first');
  await secureSet(BIO, toB64(dek), { requireAuth: true, prompt: 'Enable fingerprint unlock for vault' });
  await secureSet(`${BIO}.on`, '1');
}

export async function disableBiometric(): Promise<void> {
  await secureDelete(BIO);
  await secureDelete(`${BIO}.on`);
}

export async function unlockWithBiometric(): Promise<boolean> {
  try {
    const v = await secureGetWithAuth(BIO, 'Unlock your document vault');
    if (!v) return false;
    dek = fromB64(v);
    touch();
    notify();
    return true;
  } catch {
    return false;
  }
}

export async function changePin(newPin: string) {
  if (!dek) throw new Error('Unlock first');
  const raw = await secureGet(HEADER);
  if (!raw) throw new Error('Vault not set up');
  await secureSet(HEADER, JSON.stringify(await rewrapVaultHeader(JSON.parse(raw), dek, newPin)));
}

export interface VaultPayload {
  fields: Record<string, string>;
  attachments: { id: string; name: string; mime: string }[];
  notes?: string;
}

export function encryptPayload(p: VaultPayload): string {
  if (!dek) throw new Error('Vault locked');
  touch();
  return sealString(dek, JSON.stringify(p));
}

export function decryptPayload(b64: string): VaultPayload {
  if (!dek) throw new Error('Vault locked');
  touch();
  return JSON.parse(openString(dek, b64));
}

export async function addAttachment(uri: string, name: string, mime: string) {
  if (!dek) throw new Error('Vault locked');
  const bytes = await readPickedBytes(uri);
  const id = uid();
  await writeBlob(id, seal(dek, bytes));
  touch();
  return { id, name, mime };
}

export async function readAttachmentDataUri(id: string, mime: string): Promise<string | null> {
  if (!dek) throw new Error('Vault locked');
  const sealed = await readBlob(id);
  if (!sealed) return null;
  touch();
  return `data:${mime};base64,${toB64(open(dek, sealed))}`;
}

export async function removeAttachment(id: string) {
  await deleteBlob(id);
}
