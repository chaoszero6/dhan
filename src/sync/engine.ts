/**
 * Backup format + sync: snapshot → JSON → AES-GCM (scrypt passphrase) → provider.
 * Sync = download, decrypt, merge per record (last-write-wins, tombstones), upload.
 */
import { decryptWithPassphrase, encryptWithPassphrase, fromB64, toB64, type EncryptedBlob } from '@/crypto/core';
import { getKV, setKV } from '@/db/storage';
import { secureDelete, secureGet, secureSet } from '@/db/secure';
import type { AppSettings, BaseRecord } from '@/engine/types';
import { listBlobIds, readBlob, writeBlob } from '@/services/vaultFiles';
import { COLLECTIONS, useApp } from '@/store';
import { compact, mergeAll, type Collections, type MergeStats } from './merge';
import { gdrive, loadWebDav, onedrive, webdav, type SyncProvider } from './providers';

export interface BackupPayload {
  app: 'dhan';
  v: 1;
  exportedAt: number;
  collections: Collections;
  profile: unknown;
  profileAt: number;
  rates: unknown;
  vaultHeader?: string | null;
  /** Preferences that make sense on any phone (file backups only). */
  settings?: Partial<AppSettings>;
  /** Vault photo blobs, already sealed with the vault key, base64 (file backups only). */
  attachments?: Record<string, string>;
}

/** Settings carried to a new phone. Lock, sync and capture choices are per device and set up again. */
const PORTABLE_SETTINGS = ['theme', 'shortAmounts', 'reminders', 'dailyNudge', 'reduceMotion', 'autoConfirmHighConfidence', 'smartParsing', 'gemmaUrl'] as const;

const PASS = 'sync.passphrase';

export async function setSyncPassphrase(p: string) {
  await secureSet(PASS, p);
}
export async function hasSyncPassphrase() {
  return !!(await secureGet(PASS));
}
export async function clearSyncPassphrase() {
  await secureDelete(PASS);
}

export async function buildPayload(opts: { full?: boolean } = {}): Promise<BackupPayload> {
  const s = useApp.getState();
  const collections: Collections = {};
  for (const c of COLLECTIONS) collections[c] = compact(s[c] as BaseRecord[]);
  return {
    app: 'dhan',
    v: 1,
    exportedAt: Date.now(),
    collections,
    profile: s.profile,
    profileAt: (await getKV<number>('profileAt')) ?? 0,
    rates: s.rates,
    vaultHeader: await secureGet('vault.header'),
    ...(opts.full ? { settings: Object.fromEntries(PORTABLE_SETTINGS.map((k) => [k, s.settings[k]])) as Partial<AppSettings>, attachments: await collectAttachments() } : {}),
  };
}

async function collectAttachments(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of await listBlobIds()) {
    const b = await readBlob(id);
    if (b) out[id] = toB64(b);
  }
  return out;
}

/** `full`: a phone-move file — adds portable settings and vault photos. Cloud sync leaves them out. */
export async function encryptBackup(passphrase: string, onProgress?: (p: number) => void, full = false): Promise<string> {
  onProgress?.(0.1);
  const blob = await encryptWithPassphrase(passphrase, JSON.stringify(await buildPayload({ full })));
  onProgress?.(1);
  return JSON.stringify(blob);
}

export async function decryptBackup(passphrase: string, text: string): Promise<BackupPayload> {
  let blob: EncryptedBlob;
  try {
    blob = JSON.parse(text);
  } catch {
    throw new Error('Not a Dhan backup file');
  }
  let plain: string;
  try {
    plain = await decryptWithPassphrase(passphrase, blob);
  } catch {
    throw new Error('Wrong passphrase, or the file was modified');
  }
  const p = JSON.parse(plain) as BackupPayload;
  if (p.app !== 'dhan') throw new Error('Not a Dhan backup file');
  return p;
}

/** Merge a decrypted payload into local state. Returns stats + notes. */
export async function applyPayload(remote: BackupPayload): Promise<{ stats: MergeStats; notes: string[] }> {
  const s = useApp.getState();
  const notes: string[] = [];
  const local: Collections = {};
  for (const c of COLLECTIONS) local[c] = s[c] as BaseRecord[];

  // Vault: items are encrypted with a per-vault key. Adopt the remote vault if we have none; skip if they differ.
  const localHeader = await secureGet('vault.header');
  const remoteCols = { ...remote.collections };
  let sameVault = !!remote.vaultHeader && remote.vaultHeader === localHeader;
  if (remote.vaultHeader && !localHeader) {
    await secureSet('vault.header', remote.vaultHeader);
    sameVault = true;
    notes.push('Document vault restored — unlock it with the vault PIN from your old phone.');
  } else if (remote.vaultHeader && localHeader && remote.vaultHeader !== localHeader) {
    delete remoteCols.vaultItems;
    notes.push('Vault documents were not merged: this phone already has a different vault.');
  }
  // Photos are sealed with the vault key, so they only open next to the same vault.
  if (sameVault && remote.attachments) {
    for (const [id, b64] of Object.entries(remote.attachments)) await writeBlob(id, fromB64(b64));
  }
  if (remote.settings) {
    const portable = Object.fromEntries(Object.entries(remote.settings).filter(([k, v]) => (PORTABLE_SETTINGS as readonly string[]).includes(k) && v !== undefined));
    if (Object.keys(portable).length) await s.setSettings(portable as Partial<AppSettings>);
  }

  const { merged, stats } = mergeAll(local, remoteCols);
  await s.replaceAll(merged as never);

  const localProfileAt = (await getKV<number>('profileAt')) ?? 0;
  if (remote.profileAt > localProfileAt && remote.profile) {
    await s.setProfile(remote.profile as never);
    await setKV('profileAt', remote.profileAt);
  }
  return { stats, notes };
}

export async function currentProvider(): Promise<SyncProvider | null> {
  const p = useApp.getState().settings.syncProvider;
  if (p === 'webdav') {
    const cfg = await loadWebDav();
    return cfg ? webdav(cfg) : null;
  }
  if (p === 'gdrive') return gdrive();
  if (p === 'onedrive') return onedrive();
  return null;
}

let running: Promise<unknown> | null = null;

export async function syncNow(onStage?: (s: string) => void): Promise<{ stats: MergeStats; notes: string[] }> {
  if (running) throw new Error('Sync already running');
  const job = (async () => {
    const provider = await currentProvider();
    if (!provider) throw new Error('No sync provider set up');
    const pass = await secureGet(PASS);
    if (!pass) throw new Error('Set a sync passphrase first');
    onStage?.('Downloading…');
    const remoteText = await provider.download();
    let result = { stats: { added: 0, updated: 0, deleted: 0 } as MergeStats, notes: [] as string[] };
    if (remoteText) {
      onStage?.('Decrypting & merging…');
      result = await applyPayload(await decryptBackup(pass, remoteText));
    }
    onStage?.('Encrypting & uploading…');
    await provider.upload(await encryptBackup(pass));
    await useApp.getState().setSettings({ lastSyncAt: Date.now() });
    return result;
  })();
  running = job;
  try {
    return await job;
  } finally {
    running = null;
  }
}
