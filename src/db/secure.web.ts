/** Web preview only: sessionStorage stand-in for the keystore (not secure — native builds use expo-secure-store). */
export async function secureGet(key: string): Promise<string | null> {
  return globalThis.sessionStorage?.getItem(`dhan-secure:${key}`) ?? globalThis.localStorage?.getItem(`dhan-secure:${key}`) ?? null;
}
export async function secureSet(key: string, value: string): Promise<void> {
  globalThis.localStorage?.setItem(`dhan-secure:${key}`, value);
}
export async function secureGetWithAuth(key: string): Promise<string | null> {
  return secureGet(key);
}
export async function secureDelete(key: string): Promise<void> {
  globalThis.localStorage?.removeItem(`dhan-secure:${key}`);
}
