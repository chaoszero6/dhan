/**
 * Cloud backends. Each stores exactly one opaque file — `dhan-backup.enc` — which is already
 * end-to-end encrypted with the sync passphrase before it leaves the phone.
 */
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

import { toB64 } from '@/crypto/core';
import { secureDelete, secureGet, secureSet } from '@/db/secure';

export const BACKUP_FILE = 'dhan-backup.enc';

export interface SyncProvider {
  id: 'webdav' | 'gdrive' | 'onedrive';
  label: string;
  /** Returns null when the file does not exist yet. */
  download(): Promise<string | null>;
  upload(content: string): Promise<void>;
}

async function check(r: Response, what: string) {
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    throw new Error(`${what} failed (${r.status}) ${body.slice(0, 120)}`);
  }
  return r;
}

// ---------------- WebDAV (Nextcloud, ownCloud, Synology, Koofr, rclone…) ----------------
export interface WebDavConfig {
  url: string; // folder URL, e.g. https://cloud.example.com/remote.php/dav/files/USER/Dhan/
  user: string;
  password: string; // use an app password
}

const WEBDAV_KEY = 'sync.webdav';

export async function saveWebDav(cfg: WebDavConfig) {
  await secureSet(WEBDAV_KEY, JSON.stringify({ ...cfg, url: cfg.url.endsWith('/') ? cfg.url : `${cfg.url}/` }));
}
export async function loadWebDav(): Promise<WebDavConfig | null> {
  const v = await secureGet(WEBDAV_KEY);
  return v ? JSON.parse(v) : null;
}

export function webdav(cfg: WebDavConfig): SyncProvider {
  const base = cfg.url.endsWith('/') ? cfg.url : `${cfg.url}/`;
  const auth = `Basic ${toB64(new TextEncoder().encode(`${cfg.user}:${cfg.password}`))}`;
  const fileUrl = base + BACKUP_FILE;
  return {
    id: 'webdav',
    label: 'WebDAV',
    async download() {
      const r = await fetch(fileUrl, { headers: { Authorization: auth } });
      if (r.status === 404) return null;
      await check(r, 'Download');
      return r.text();
    },
    async upload(content) {
      // create folder if missing (405 = already exists)
      const mk = await fetch(base, { method: 'MKCOL', headers: { Authorization: auth } });
      if (!mk.ok && mk.status !== 405 && mk.status !== 301) await check(mk, 'Create folder');
      await check(await fetch(fileUrl, { method: 'PUT', headers: { Authorization: auth, 'Content-Type': 'application/octet-stream' }, body: content }), 'Upload');
    },
  };
}

/** Nextcloud/ownCloud's WebDAV folder for a server address someone typed from the browser bar. */
export function nextcloudDavUrl(serverUrl: string, user: string): string {
  const root = serverUrl.trim().replace(/\/+$/, '').replace(/\/(index\.php|apps\/files)(\/.*)?$/, '');
  return `${root}/remote.php/dav/files/${encodeURIComponent(user.trim())}/Dhan/`;
}

/**
 * Connectivity test: PROPFIND depth 0 on the folder. A plain Nextcloud address (the one in the
 * browser bar) answers 405, so retry with its WebDAV path. Returns the config to save.
 */
export async function testWebDav(cfg: WebDavConfig): Promise<WebDavConfig> {
  const auth = `Basic ${toB64(new TextEncoder().encode(`${cfg.user.trim()}:${cfg.password}`))}`;
  const probe = async (url: string) => {
    let r: Response;
    try {
      r = await fetch(url, { method: 'PROPFIND', headers: { Authorization: auth, Depth: '0' } });
    } catch {
      throw new Error('Can’t reach the server. Check the address and that it’s online.');
    }
    if (r.status === 401) throw new Error('Wrong username or app password');
    return r;
  };
  const base = cfg.url.trim().endsWith('/') ? cfg.url.trim() : `${cfg.url.trim()}/`;
  const r = await probe(base);
  if (r.ok || r.status === 404) return { ...cfg, user: cfg.user.trim(), url: base }; // 404: folder is created on first upload
  if (!base.includes('/remote.php/') && [405, 301, 302, 200].includes(r.status)) {
    const dav = nextcloudDavUrl(base, cfg.user);
    const r2 = await probe(dav);
    if (r2.ok || r2.status === 404) return { ...cfg, user: cfg.user.trim(), url: dav };
    await check(r2, 'Connect');
  }
  await check(r, 'Connect');
  return cfg;
}

// ---------------- OAuth helpers (Google Drive, OneDrive) ----------------
WebBrowser.maybeCompleteAuthSession();

interface StoredToken {
  clientId: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  issuedAt: number;
}

const DISCOVERY = {
  gdrive: { authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth', tokenEndpoint: 'https://oauth2.googleapis.com/token', revocationEndpoint: 'https://oauth2.googleapis.com/revoke' },
  onedrive: { authorizationEndpoint: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize', tokenEndpoint: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token' },
} as const;

const SCOPES = {
  gdrive: ['https://www.googleapis.com/auth/drive.appdata'],
  onedrive: ['Files.ReadWrite.AppFolder', 'offline_access'],
};

/** Google Android clients must use the reversed client ID as the redirect scheme; OneDrive uses dhan://auth. */
export function redirectUriFor(kind: 'gdrive' | 'onedrive', clientId: string) {
  if (kind === 'gdrive') {
    const rev = clientId.replace('.apps.googleusercontent.com', '');
    return AuthSession.makeRedirectUri({ native: `com.googleusercontent.apps.${rev}:/oauthredirect` });
  }
  return AuthSession.makeRedirectUri({ scheme: 'dhan', path: 'auth' });
}

export async function connectOAuth(kind: 'gdrive' | 'onedrive', clientId: string): Promise<void> {
  const redirectUri = redirectUriFor(kind, clientId);
  const discovery = DISCOVERY[kind];
  const req = new AuthSession.AuthRequest({
    clientId,
    redirectUri,
    scopes: SCOPES[kind],
    usePKCE: true,
    responseType: AuthSession.ResponseType.Code,
    extraParams: kind === 'gdrive' ? { access_type: 'offline', prompt: 'consent' } : {},
  });
  const res = await req.promptAsync(discovery);
  if (res.type !== 'success') throw new Error(res.type === 'error' ? res.error?.message ?? 'Sign-in failed' : 'Sign-in cancelled');
  const tok = await AuthSession.exchangeCodeAsync({ clientId, code: res.params.code, redirectUri, extraParams: { code_verifier: req.codeVerifier ?? '' } }, discovery);
  const stored: StoredToken = { clientId, accessToken: tok.accessToken, refreshToken: tok.refreshToken, expiresIn: tok.expiresIn, issuedAt: tok.issuedAt };
  await secureSet(`sync.${kind}`, JSON.stringify(stored));
}

export async function disconnectOAuth(kind: 'gdrive' | 'onedrive') {
  await secureDelete(`sync.${kind}`);
}

export async function isOAuthConnected(kind: 'gdrive' | 'onedrive') {
  return !!(await secureGet(`sync.${kind}`));
}

async function accessToken(kind: 'gdrive' | 'onedrive'): Promise<string> {
  const raw = await secureGet(`sync.${kind}`);
  if (!raw) throw new Error('Not connected');
  const t = JSON.parse(raw) as StoredToken;
  if (AuthSession.TokenResponse.isTokenFresh(t, 120)) return t.accessToken;
  if (!t.refreshToken) throw new Error('Session expired — reconnect in Settings → Sync');
  const fresh = await AuthSession.refreshAsync({ clientId: t.clientId, refreshToken: t.refreshToken }, DISCOVERY[kind]);
  const next: StoredToken = { ...t, accessToken: fresh.accessToken, refreshToken: fresh.refreshToken ?? t.refreshToken, expiresIn: fresh.expiresIn, issuedAt: fresh.issuedAt };
  await secureSet(`sync.${kind}`, JSON.stringify(next));
  return next.accessToken;
}

// ---------------- Google Drive (hidden appDataFolder) ----------------
export function gdrive(): SyncProvider {
  const API = 'https://www.googleapis.com';
  const findId = async (token: string): Promise<string | null> => {
    const q = encodeURIComponent(`name='${BACKUP_FILE}' and trashed=false`);
    const r = await check(await fetch(`${API}/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)`, { headers: { Authorization: `Bearer ${token}` } }), 'List');
    const j = (await r.json()) as { files: { id: string }[] };
    return j.files[0]?.id ?? null;
  };
  return {
    id: 'gdrive',
    label: 'Google Drive',
    async download() {
      const token = await accessToken('gdrive');
      const id = await findId(token);
      if (!id) return null;
      return (await check(await fetch(`${API}/drive/v3/files/${id}?alt=media`, { headers: { Authorization: `Bearer ${token}` } }), 'Download')).text();
    },
    async upload(content) {
      const token = await accessToken('gdrive');
      const id = await findId(token);
      if (id) {
        await check(await fetch(`${API}/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' }, body: content }), 'Upload');
        return;
      }
      const boundary = `dhan${Date.now()}`;
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: BACKUP_FILE, parents: ['appDataFolder'] })}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n${content}\r\n--${boundary}--`;
      await check(await fetch(`${API}/upload/drive/v3/files?uploadType=multipart`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` }, body }), 'Upload');
    },
  };
}

// ---------------- OneDrive (app folder: Apps/Dhan) ----------------
export function onedrive(): SyncProvider {
  const url = `https://graph.microsoft.com/v1.0/me/drive/special/approot:/${BACKUP_FILE}:/content`;
  return {
    id: 'onedrive',
    label: 'OneDrive',
    async download() {
      const token = await accessToken('onedrive');
      const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (r.status === 404) return null;
      return (await check(r, 'Download')).text();
    },
    async upload(content) {
      const token = await accessToken('onedrive');
      await check(await fetch(url, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' }, body: content }), 'Upload');
    },
  };
}
