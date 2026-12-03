/**
 * Backup & restore — the "I'm changing phones" flow.
 * Old phone: everything (data, vault, vault photos, preferences) → one passphrase-encrypted file.
 * New phone: reachable from the first onboarding screen, before any setup.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { getKV, setKV } from '@/db/storage';
import { useApp } from '@/store';
import { applyPayload, decryptBackup, encryptBackup } from '@/sync/engine';
import { readPickedText, shareBackupFile } from '@/sync/files';
import { haptic } from '@/ui/haptics';
import { TextField } from '@/ui/inputs';
import { Screen, Section, useToast } from '@/ui/layout';
import { Button, Card, Row, Toggle, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

const LAST_BACKUP = 'lastBackupAt';

function Step({ n, text }: { n: number; text: string }) {
  const t = useTheme();
  return (
    <Row align="flex-start" gap={10}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Txt variant="tiny" style={{ fontWeight: '800' }}>
          {n}
        </Txt>
      </View>
      <Txt variant="small" style={{ flex: 1 }}>
        {text}
      </Txt>
    </Row>
  );
}

export default function BackupScreen() {
  const toast = useToast();
  const onboarded = useApp((s) => s.settings.onboarded);
  const setSettings = useApp((s) => s.setSettings);
  const counts = useApp((s) => s.holdings.length + s.liabilities.length + s.expenses.length + s.goals.length + s.vaultItems.length);

  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [photos, setPhotos] = useState(true);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [restorePass, setRestorePass] = useState('');
  const [lastAt, setLastAt] = useState<number | null>(null);
  const [lastLoaded, setLastLoaded] = useState(false);
  if (!lastLoaded) {
    setLastLoaded(true);
    getKV<number>(LAST_BACKUP).then(setLastAt).catch(() => {});
  }

  const create = async () => {
    if (pass.length < 8) return toast('Use a passphrase of at least 8 characters');
    if (pass !== pass2) return toast('Passphrases don’t match');
    setBusy('export');
    try {
      const file = await encryptBackup(pass, undefined, photos);
      const date = new Date().toISOString().slice(0, 10);
      await shareBackupFile(file, `dhan-backup-${date}.enc`);
      const now = Date.now();
      await setKV(LAST_BACKUP, now);
      setLastAt(now);
      haptic.success();
      toast(`Backup ready (${(file.length / 1024 / 1024).toFixed(1)} MB)`);
    } catch (e) {
      toast(`Backup failed: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    if (!restorePass) return toast('Enter the backup passphrase first');
    setBusy('import');
    try {
      const text = await readPickedText();
      if (!text) return;
      const r = await applyPayload(await decryptBackup(restorePass, text));
      haptic.success();
      toast(`Restored ${r.stats.added + r.stats.updated} items`);
      r.notes.forEach((n) => toast(n));
      setRestorePass('');
      if (!onboarded) {
        // New phone: skip the setup wizard — everything came from the backup.
        await setSettings({ onboarded: true, onboardingStep: 0 });
        router.replace('/');
      }
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Backup & restore" subtitle="Move everything to a new phone" back>
      <Card style={{ gap: space.sm }}>
        <Txt variant="h3">Changing phones?</Txt>
        <Step n={1} text="On your old phone: create a backup below, then save it to Google Drive or Files, or send it to the new phone with Quick Share." />
        <Step n={2} text="On the new phone: install Dhan and tap “Restoring from your old phone?” on the first screen." />
        <Step n={3} text="Pick the backup file and enter the same passphrase. You’re done — no setup needed." />
      </Card>

      {onboarded ? (
        <Section title="Create backup" style={{ marginTop: space.xl }}>
          <Card style={{ gap: space.md }}>
            <Txt variant="small" dim>
              {counts} records, your profile, the document vault and your preferences go into one encrypted file. Only this passphrase can open it, and it can’t be recovered if you forget it.
            </Txt>
            <TextField label="Passphrase (8+ characters)" value={pass} onChange={setPass} secure />
            <TextField label="Repeat passphrase" value={pass2} onChange={setPass2} secure />
            <Toggle label="Include vault photos" detail="Scans of Aadhaar, PAN and other documents. Makes the file bigger." value={photos} onChange={setPhotos} />
            <Button title="Create backup file" icon="📤" onPress={create} loading={busy === 'export'} disabled={!!busy} />
            {lastAt ? (
              <Txt variant="tiny" faint>
                Last backup: {new Date(lastAt).toLocaleString('en-IN')}
              </Txt>
            ) : null}
          </Card>
        </Section>
      ) : null}

      <Section title={onboarded ? 'Restore from a backup' : 'Restore from your old phone'} style={{ marginTop: space.xl }}>
        <Card style={{ gap: space.md }}>
          <Txt variant="small" dim>
            {onboarded ? 'Records are merged with what’s on this phone; the newer copy of each one wins.' : 'Everything from your old phone comes back: wealth, loans, spends, goals, vault and settings.'}
          </Txt>
          <TextField label="Backup passphrase" value={restorePass} onChange={setRestorePass} secure />
          <Button title="Choose backup file & restore" icon="📥" kind={onboarded ? 'secondary' : 'primary'} onPress={restore} loading={busy === 'import'} disabled={!!busy} />
        </Card>
      </Section>

      <Txt variant="tiny" faint style={{ marginTop: space.lg }}>
        Encrypted on this phone with AES-256-GCM (key from your passphrase via scrypt). Not copied: app lock PIN and fingerprint, cloud sync login and auto-tracking permissions — set those up again in Settings on the new phone.
      </Txt>
    </Screen>
  );
}
