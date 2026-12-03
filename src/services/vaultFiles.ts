/** Encrypted attachment blobs live in the app's private document dir: vault/<id>.bin (nonce ‖ ciphertext). */
import { Directory, File, Paths } from 'expo-file-system';

function dir() {
  const d = new Directory(Paths.document, 'vault');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

export async function writeBlob(id: string, sealed: Uint8Array) {
  const f = new File(dir(), `${id}.bin`);
  if (!f.exists) f.create({ overwrite: true });
  await f.write(sealed);
}

export async function readBlob(id: string): Promise<Uint8Array | null> {
  const f = new File(dir(), `${id}.bin`);
  return f.exists ? f.bytes() : null;
}

export async function deleteBlob(id: string) {
  const f = new File(dir(), `${id}.bin`);
  if (f.exists) f.delete();
}

/** Ids of every stored attachment blob (for phone-to-phone backups). */
export async function listBlobIds(): Promise<string[]> {
  return dir()
    .list()
    .filter((e): e is File => e instanceof File && e.name.endsWith('.bin'))
    .map((f) => f.name.slice(0, -4));
}

/** Read a picked image as raw bytes. */
export async function readPickedBytes(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}
