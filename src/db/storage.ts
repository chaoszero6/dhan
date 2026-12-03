/**
 * Native persistence: expo-sqlite document store.
 *   records(collection, id, data JSON, updatedAt)  — every syncable record
 *   kv(key, value)                                   — profile, settings, wizard draft
 * Web uses storage.web.ts (localStorage) so the UI can be previewed in a browser.
 */
import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const d = await SQLite.openDatabaseAsync('dhan.db');
      await d.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS records (
          collection TEXT NOT NULL,
          id TEXT NOT NULL,
          data TEXT NOT NULL,
          updatedAt INTEGER NOT NULL,
          PRIMARY KEY (collection, id)
        );
        CREATE INDEX IF NOT EXISTS idx_records_collection ON records(collection);
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      `);
      return d;
    })();
  }
  return dbPromise;
}

/**
 * Writes run one at a time. expo-sqlite's withTransactionAsync doesn't lock out other queries,
 * so two overlapping saves (e.g. a holding + the dashboard's net-worth snapshot) made the second
 * BEGIN fail with "cannot start a transaction within a transaction".
 */
let writeChain: Promise<unknown> = Promise.resolve();
function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = writeChain.then(job, job);
  writeChain = run.catch(() => {});
  return run;
}

export async function loadCollection<T>(collection: string): Promise<T[]> {
  const d = await db();
  const rows = await d.getAllAsync<{ data: string }>('SELECT data FROM records WHERE collection = ?', collection);
  return rows.map((r) => JSON.parse(r.data) as T);
}

export async function putRecords(collection: string, records: { id: string; updatedAt: number }[]): Promise<void> {
  if (!records.length) return;
  const d = await db();
  await serial(() =>
    d.withTransactionAsync(async () => {
      for (const r of records) {
        await d.runAsync('INSERT OR REPLACE INTO records (collection, id, data, updatedAt) VALUES (?, ?, ?, ?)', collection, r.id, JSON.stringify(r), r.updatedAt);
      }
    }),
  );
}

export async function deleteRecordsHard(collection: string, ids: string[]): Promise<void> {
  const d = await db();
  await serial(async () => {
    for (const id of ids) await d.runAsync('DELETE FROM records WHERE collection = ? AND id = ?', collection, id);
  });
}

export async function getKV<T>(key: string): Promise<T | null> {
  const d = await db();
  const row = await d.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row ? (JSON.parse(row.value) as T) : null;
}

export async function setKV(key: string, value: unknown): Promise<void> {
  const d = await db();
  await serial(() => d.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, JSON.stringify(value)));
}

export async function wipeAll(): Promise<void> {
  const d = await db();
  await serial(() => d.execAsync('DELETE FROM records; DELETE FROM kv;'));
}
