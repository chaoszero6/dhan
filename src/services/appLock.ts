/** App-wide lock: PIN verified via scrypt-wrapped random key (same envelope as the vault, lighter KDF) + optional biometrics. */
import * as LocalAuthentication from 'expo-local-authentication';

import { createVaultHeader, unlockVaultHeader, type VaultHeader } from '@/crypto/core';
import { secureDelete, secureGet, secureSet } from '@/db/secure';

const KEY = 'app.lock.header';
const KDF = { N: 2 ** 14, r: 8, p: 1 };

export async function setAppPin(pin: string) {
  const { header } = await createVaultHeader(pin, KDF);
  await secureSet(KEY, JSON.stringify(header));
}

export async function hasAppPin() {
  return !!(await secureGet(KEY));
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  const raw = await secureGet(KEY);
  if (!raw) return true;
  try {
    await unlockVaultHeader(JSON.parse(raw) as VaultHeader, pin);
    return true;
  } catch {
    return false;
  }
}

export async function clearAppPin() {
  await secureDelete(KEY);
}

export async function biometricUnlock(prompt = 'Unlock Dhan'): Promise<boolean> {
  try {
    if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) return false;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: prompt, disableDeviceFallback: false });
    return r.success;
  } catch {
    return false;
  }
}
