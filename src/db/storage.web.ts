/** Web preview persistence (localStorage). Same API as storage.ts. */
const P = 'dhan:';

function read<T>(k: string): T | null {
  try {
    const v = globalThis.localStorage?.getItem(P + k);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function write(k: string, v: unknown) {
  globalThis.localStorage?.setItem(P + k, JSON.stringify(v));
}

export async function loadCollection<T>(collection: string): Promise<T[]> {
  return Object.values(read<Record<string, T>>(`c:${collection}`) ?? {});
}

export async function putRecords(collection: string, records: { id: string; updatedAt: number }[]): Promise<void> {
  const cur = read<Record<string, unknown>>(`c:${collection}`) ?? {};
  for (const r of records) cur[r.id] = r;
  write(`c:${collection}`, cur);
}

export async function deleteRecordsHard(collection: string, ids: string[]): Promise<void> {
  const cur = read<Record<string, unknown>>(`c:${collection}`) ?? {};
  for (const id of ids) delete cur[id];
  write(`c:${collection}`, cur);
}

export async function getKV<T>(key: string): Promise<T | null> {
  return read<T>(`kv:${key}`);
}

export async function setKV(key: string, value: unknown): Promise<void> {
  write(`kv:${key}`, value);
}

export async function wipeAll(): Promise<void> {
  const ls = globalThis.localStorage;
  if (!ls) return;
  Object.keys(ls)
    .filter((k) => k.startsWith(P))
    .forEach((k) => ls.removeItem(k));
}
