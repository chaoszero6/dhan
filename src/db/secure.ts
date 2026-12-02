/** Small secrets (vault header, wrapped keys, sync credentials) in the platform keystore. */
import * as SecureStore from 'expo-secure-store';

export async function secureGet(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key);
}

export async function secureSet(key: string, value: string, opts?: { requireAuth?: boolean; prompt?: string }): Promise<void> {
  await SecureStore.setItemAsync(key, value, opts?.requireAuth ? { requireAuthentication: true, authenticationPrompt: opts.prompt ?? 'Unlock' } : undefined);
}

export async function secureGetWithAuth(key: string, prompt: string): Promise<string | null> {
  return SecureStore.getItemAsync(key, { requireAuthentication: true, authenticationPrompt: prompt });
}

export async function secureDelete(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}
