/** Web preview: sealed attachments in localStorage (base64). */
import { fromB64, toB64 } from '@/crypto/core';

const K = (id: string) => `dhan-vault-blob:${id}`;

export async function writeBlob(id: string, sealed: Uint8Array) {
  globalThis.localStorage?.setItem(K(id), toB64(sealed));
}
export async function readBlob(id: string): Promise<Uint8Array | null> {
  const v = globalThis.localStorage?.getItem(K(id));
  return v ? fromB64(v) : null;
}
export async function deleteBlob(id: string) {
  globalThis.localStorage?.removeItem(K(id));
}
export async function readPickedBytes(uri: string): Promise<Uint8Array> {
  const r = await fetch(uri);
  return new Uint8Array(await r.arrayBuffer());
}
