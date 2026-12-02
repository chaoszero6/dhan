/**
 * Envelope encryption used by the vault and encrypted backups.
 *  - KEK = scrypt(passphrase, salt, N=2^15, r=8, p=1) → 32 bytes
 *  - DEK = random 32 bytes, wrapped with AES-256-GCM under KEK
 *  - Data = AES-256-GCM(DEK, nonce 12B) — GCM tag detects tampering / wrong key
 * Pure JS (@noble) so it behaves the same in Hermes, web and jest.
 * Randomness comes from globalThis.crypto.getRandomValues (polyfilled by expo-crypto in src/crypto/polyfill.ts).
 */
import { gcm } from '@noble/ciphers/aes.js';
import { bytesToUtf8, concatBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';

export interface KdfParams {
  N: number;
  r: number;
  p: number;
}

export const DEFAULT_KDF: KdfParams = { N: 2 ** 15, r: 8, p: 1 };

export function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (!c?.getRandomValues) throw new Error('Secure random source unavailable');
  c.getRandomValues(out);
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toB64(bytes: Uint8Array): string {
  let s = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  const rem = bytes.length - i;
  if (rem === 1) {
    const n = bytes[i] << 16;
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + '==';
  } else if (rem === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + '=';
  }
  return s;
}

export function fromB64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const len = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(len);
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]);
    const b = B64.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? B64.indexOf(clean[i + 2]) : 0;
    const d = i + 3 < clean.length ? B64.indexOf(clean[i + 3]) : 0;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < len) out[o++] = (n >> 16) & 255;
    if (o < len) out[o++] = (n >> 8) & 255;
    if (o < len) out[o++] = n & 255;
  }
  return out;
}

export async function deriveKey(passphrase: string, salt: Uint8Array, params: KdfParams = DEFAULT_KDF, onProgress?: (p: number) => void): Promise<Uint8Array> {
  return scryptAsync(utf8ToBytes(passphrase.normalize('NFKC')), salt, { ...params, dkLen: 32, onProgress, asyncTick: 20 });
}

export function seal(key: Uint8Array, plaintext: Uint8Array, aad?: Uint8Array): Uint8Array {
  const nonce = randomBytes(12);
  const ct = gcm(key, nonce, aad).encrypt(plaintext);
  return concatBytes(nonce, ct);
}

export function open(key: Uint8Array, sealed: Uint8Array, aad?: Uint8Array): Uint8Array {
  if (sealed.length < 12 + 16) throw new Error('Ciphertext too short');
  const nonce = sealed.subarray(0, 12);
  return gcm(key, nonce, aad).decrypt(sealed.subarray(12));
}

export function sealString(key: Uint8Array, text: string): string {
  return toB64(seal(key, utf8ToBytes(text)));
}

export function openString(key: Uint8Array, b64: string): string {
  return bytesToUtf8(open(key, fromB64(b64)));
}

/** Stored (non-secret) vault header. */
export interface VaultHeader {
  v: 1;
  kdf: KdfParams;
  salt: string;
  wrappedDek: string;
  createdAt: number;
}

export async function createVaultHeader(pin: string, params: KdfParams = DEFAULT_KDF): Promise<{ header: VaultHeader; dek: Uint8Array }> {
  const salt = randomBytes(16);
  const kek = await deriveKey(pin, salt, params);
  const dek = randomBytes(32);
  const wrapped = seal(kek, dek, utf8ToBytes('dhan-vault-v1'));
  return { header: { v: 1, kdf: params, salt: toB64(salt), wrappedDek: toB64(wrapped), createdAt: Date.now() }, dek };
}

/** Throws on wrong PIN (GCM authentication failure). */
export async function unlockVaultHeader(header: VaultHeader, pin: string, onProgress?: (p: number) => void): Promise<Uint8Array> {
  const kek = await deriveKey(pin, fromB64(header.salt), header.kdf, onProgress);
  return open(kek, fromB64(header.wrappedDek), utf8ToBytes('dhan-vault-v1'));
}

export async function rewrapVaultHeader(header: VaultHeader, dek: Uint8Array, newPin: string): Promise<VaultHeader> {
  const salt = randomBytes(16);
  const kek = await deriveKey(newPin, salt, header.kdf);
  return { ...header, salt: toB64(salt), wrappedDek: toB64(seal(kek, dek, utf8ToBytes('dhan-vault-v1'))) };
}

/** Self-contained encrypted blob for backups/sync — passphrase-based, no stored keys needed. */
export interface EncryptedBlob {
  app: 'dhan';
  v: 1;
  kdf: KdfParams;
  salt: string;
  data: string;
}

export async function encryptWithPassphrase(passphrase: string, plaintext: string, params: KdfParams = DEFAULT_KDF): Promise<EncryptedBlob> {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt, params);
  return { app: 'dhan', v: 1, kdf: params, salt: toB64(salt), data: toB64(seal(key, utf8ToBytes(plaintext), utf8ToBytes('dhan-backup-v1'))) };
}

export async function decryptWithPassphrase(passphrase: string, blob: EncryptedBlob): Promise<string> {
  if (blob.app !== 'dhan' || blob.v !== 1) throw new Error('Not a Dhan backup');
  const key = await deriveKey(passphrase, fromB64(blob.salt), blob.kdf);
  return bytesToUtf8(open(key, fromB64(blob.data), utf8ToBytes('dhan-backup-v1')));
}

/** Mask "1234 5678 9012" → "XXXX XXXX 9012" keeping separators. */
export function maskId(value: string, visible = 4): string {
  const digits = value.replace(/[^A-Za-z0-9]/g, '');
  if (digits.length <= visible) return value;
  let seen = 0;
  const keepFrom = digits.length - visible;
  return value.replace(/[A-Za-z0-9]/g, (ch) => (seen++ < keepFrom ? 'X' : ch));
}
