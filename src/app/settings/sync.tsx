import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useApp } from '@/store';
import { hasSyncPassphrase, setSyncPassphrase, syncNow } from '@/sync/engine';
import { connectOAuth, disconnectOAuth, isOAuthConnected, loadWebDav, redirectUriFor, saveWebDav, testWebDav } from '@/sync/providers';
import { haptic } from '@/ui/haptics';
import { TextField } from '@/ui/inputs';
import { Screen, Section, useToast } from '@/ui/layout';
import { Badge, Button, Card, ChipGroup, Row, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

type P = 'none' | 'webdav' | 'gdrive' | 'onedrive';

export default function SyncSettings() {
  const t = useTheme();
  const toast = useToast();
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const [provider, setProvider] = useState<P>(settings.syncProvider);
  const [url, setUrl] = useState('');
  const [user, setUser] = useState('');
  const [pw, setPw] = useState('');
  const [clientId, setClientId] = useState('');
  const [connected, setConnected] = useState(false);
  const [hasPass, setHasPass] = useState(false);
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [stage, setStage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setHasPass(await hasSyncPassphrase());
      const w = await loadWebDav();
      if (w) {
        setUrl(w.url);
        setUser(w.user);
        setPw(w.password);
      }
      if (provider === 'gdrive' || provider === 'onedrive') setConnected(await isOAuthConnected(provider));
      else setConnected(provider === 'webdav' && !!w);
    })();
  }, [provider]);

  const connect = async () => {
    try {
      if (provider === 'webdav') {
        if (!url.startsWith('https://') && !url.startsWith('http://')) return toast('Enter the full folder URL');
        setStage('Testing connection…');
        const ok = await testWebDav({ url, user, password: pw });
        setUrl(ok.url);
        await saveWebDav(ok);
      } else if (provider === 'gdrive' || provider === 'onedrive') {
        if (!clientId) return toast('Paste your OAuth client ID first');
        await connectOAuth(provider, clientId.trim());
      }
      await setSettings({ syncProvider: provider });
      setConnected(true);
      haptic.success();
      toast('Connected');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setStage(null);
    }
  };

  const run = async () => {
    try {
      const r = await syncNow(setStage);
      haptic.success();
      toast(`Synced · ${r.stats.added} new, ${r.stats.updated} updated`);
      r.notes.forEach((n) => toast(n));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setStage(null);
    }
  };

  return (
    <Screen title="Cloud sync" subtitle="End-to-end encrypted · optional" back>
      <Card style={{ marginBottom: space.lg, backgroundColor: t.primarySoft, borderColor: 'transparent' }}>
        <Txt>🔒 Dhan uploads one file, <Txt style={{ fontWeight: '700' }}>dhan-backup.enc</Txt>, encrypted on this phone with your sync passphrase. Your cloud provider sees only scrambled bytes.</Txt>
      </Card>

      <Section title="1 · Where to sync">
        <ChipGroup
          options={[
            { value: 'none', label: 'Off', icon: '⛔' },
            { value: 'webdav', label: 'Nextcloud / WebDAV', icon: '🗄️' },
            { value: 'gdrive', label: 'Google Drive', icon: '🟢' },
            { value: 'onedrive', label: 'OneDrive', icon: '🔷' },
          ]}
          value={provider}
          onChange={async (p) => {
            setProvider(p);
            if (p === 'none') await setSettings({ syncProvider: 'none' });
          }}
        />
        {provider === 'webdav' ? (
          <Animated.View entering={FadeIn.duration(180)} style={{ gap: space.md, marginTop: space.lg }}>
            <TextField label="Folder URL" value={url} onChange={setUrl} placeholder="https://cloud.example.com  (Nextcloud address is fine)" keyboardType="url" />
            <TextField label="Username" value={user} onChange={setUser} />
            <TextField label="App password" value={pw} onChange={setPw} secure hint="Nextcloud → Settings → Security → Create new app password" />
          </Animated.View>
        ) : provider === 'gdrive' || provider === 'onedrive' ? (
          <Animated.View entering={FadeIn.duration(180)} style={{ gap: space.md, marginTop: space.lg }}>
            <TextField label={provider === 'gdrive' ? 'Google OAuth client ID (Android)' : 'Azure application (client) ID'} value={clientId} onChange={setClientId} />
            <Txt variant="small" dim>
              {provider === 'gdrive'
                ? 'Create an Android OAuth client in Google Cloud Console with the Drive API enabled and scope drive.appdata. Data goes to a hidden app folder only Dhan can read.'
                : 'Register a public mobile app in Azure (personal accounts) with permission Files.ReadWrite.AppFolder. Data goes to Apps/Dhan.'}
              {clientId ? `\nRedirect URI: ${redirectUriFor(provider, clientId.trim())}` : ''}
            </Txt>
            {Platform.OS === 'web' ? <Txt variant="small" color={t.criticalText}>OAuth sign-in works in the installed app, not the web preview.</Txt> : null}
            {connected ? <Button small kind="ghost" title="Disconnect" onPress={async () => { await disconnectOAuth(provider); setConnected(false); await setSettings({ syncProvider: 'none' }); }} /> : null}
          </Animated.View>
        ) : null}
        {provider !== 'none' ? (
          <Row gap={8} style={{ marginTop: space.lg }}>
            <Button title={connected ? 'Reconnect' : 'Connect'} kind={connected ? 'secondary' : 'primary'} onPress={connect} loading={!!stage && !hasPass} />
            {connected ? <Badge label="Connected" tone="good" /> : null}
          </Row>
        ) : null}
      </Section>

      {provider !== 'none' ? (
        <Section title="2 · Sync passphrase">
          {hasPass ? (
            <Row gap={8}>
              <Badge label="Passphrase set" tone="good" />
              <Button small kind="ghost" title="Change" onPress={() => setHasPass(false)} />
            </Row>
          ) : (
            <View style={{ gap: space.md }}>
              <Txt variant="small" dim>Use the same passphrase on every device. If you lose it, the cloud copy can’t be opened — your phone data is unaffected.</Txt>
              <TextField label="Passphrase (8+ characters)" value={pass} onChange={setPass} secure />
              <TextField label="Repeat passphrase" value={pass2} onChange={setPass2} secure />
              <Button
                title="Save passphrase"
                onPress={async () => {
                  if (pass.length < 8) return toast('Use at least 8 characters');
                  if (pass !== pass2) return toast('Passphrases do not match');
                  await setSyncPassphrase(pass);
                  setHasPass(true);
                  setPass('');
                  setPass2('');
                  haptic.success();
                }}
              />
            </View>
          )}
        </Section>
      ) : null}

      {provider !== 'none' && connected && hasPass ? (
        <Section title="3 · Sync">
          <Button title={stage ?? 'Sync now'} icon="🔄" onPress={run} loading={!!stage} />
          <Txt variant="small" dim style={{ marginTop: 8 }}>
            {settings.lastSyncAt ? `Last synced ${new Date(settings.lastSyncAt).toLocaleString('en-IN')}. ` : ''}Dhan also syncs when you open the app. Edits on two phones merge record by record — the newest change wins.
          </Txt>
        </Section>
      ) : null}
    </Screen>
  );
}
