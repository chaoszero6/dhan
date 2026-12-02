import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { formatINRShort } from '@/engine/format';
import { biometricUnlock, clearAppPin, setAppPin } from '@/services/appLock';
import { ensureNotificationPermission, rescheduleReminders } from '@/services/notifications';
import { captureDisabledInBuild, captureSupported } from '@/native/spendCapture';
import { useApp } from '@/store';
import { applyPayload, decryptBackup, encryptBackup } from '@/sync/engine';
import { shareBackupFile, readPickedText } from '@/sync/files';
import { haptic } from '@/ui/haptics';
import { TextField } from '@/ui/inputs';
import { ListRow, Screen, Section, Sheet, useToast } from '@/ui/layout';
import { PinPad } from '@/ui/PinPad';
import { Button, Card, Segmented, Toggle, Txt } from '@/ui/primitives';
import { space } from '@/ui/theme';

function confirm(title: string, message: string, destructive: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n\n${message}`) ?? false);
  return new Promise((res) => Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: destructive, style: 'destructive', onPress: () => res(true) }]));
}

export default function Settings() {
  const toast = useToast();
  const settings = useApp((s) => s.settings);
  const profile = useApp((s) => s.profile);
  const setSettings = useApp((s) => s.setSettings);
  const resetAll = useApp((s) => s.resetAll);
  const [pinSheet, setPinSheet] = useState<'set' | 'confirm' | null>(null);
  const [firstPin, setFirstPin] = useState('');
  const [pinErr, setPinErr] = useState<string | null>(null);
  const [backup, setBackup] = useState<'export' | 'import' | null>(null);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);

  const runBackup = async () => {
    if (pass.length < 8) return toast('Use at least 8 characters');
    setBusy(true);
    try {
      if (backup === 'export') {
        await shareBackupFile(await encryptBackup(pass));
        toast('Encrypted backup ready');
      } else {
        const text = await readPickedText();
        if (!text) return;
        const r = await applyPayload(await decryptBackup(pass, text));
        toast(`Restored: ${r.stats.added} new, ${r.stats.updated} updated`);
        r.notes.forEach((n) => toast(n));
      }
      haptic.success();
      setBackup(null);
      setPass('');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Settings" back>
      <Section title="You">
        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="🙂" title={profile.name || 'Your profile'} subtitle={`${profile.age} yrs · ${formatINRShort(profile.monthlyTakeHome)}/mo take-home · ${profile.riskProfile} investor`} onPress={() => router.push('/onboarding?resume=1')} />
          <ListRow icon="🎯" title="Goals" onPress={() => router.push('/goals')} />
          <ListRow icon="📊" title="Budgets & split" onPress={() => router.push('/spend/budgets')} />
          <ListRow icon="📈" title="Interest & return rates" subtitle="Used by every calculator" onPress={() => router.push('/settings/rates')} />
        </Card>
      </Section>

      <Section title="Appearance">
        <Card style={{ gap: space.md }}>
          <Segmented options={[{ value: 'system', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} value={settings.theme} onChange={(theme) => setSettings({ theme })} />
          <Toggle label="Short amounts" detail="₹12.3L instead of ₹12,34,567" value={settings.shortAmounts} onChange={(shortAmounts) => setSettings({ shortAmounts })} />
          <Toggle label="Reduce motion" detail="Fewer animations" value={!!settings.reduceMotion} onChange={(reduceMotion) => setSettings({ reduceMotion })} />
        </Card>
      </Section>

      <Section title="Security">
        <Card style={{ gap: space.md }}>
          <Toggle
            label="App lock"
            detail="Ask for a PIN when Dhan opens"
            value={settings.appLock}
            onChange={async (v) => {
              if (v) setPinSheet('set');
              else {
                await clearAppPin();
                await setSettings({ appLock: false, biometric: false });
              }
            }}
          />
          {settings.appLock && Platform.OS !== 'web' ? (
            <Toggle
              label="Fingerprint / face unlock"
              value={settings.biometric}
              onChange={async (v) => {
                if (v && !(await biometricUnlock('Confirm to enable'))) return toast('Biometrics not available');
                await setSettings({ biometric: v });
              }}
            />
          ) : null}
          <ListRow icon="🔐" title="Document vault" subtitle="Separate PIN · auto-locks" onPress={() => router.push('/vault')} />
        </Card>
      </Section>

      <Section title="Automation">
        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="🤖" title="Auto-track spends" subtitle={captureSupported() ? (settings.captureSms || settings.captureNotifications ? 'On · SMS & payment apps' : 'Off') : captureDisabledInBuild() ? 'Off in this version' : 'Android build only'} onPress={() => router.push('/settings/capture')} />
          <ListRow icon="📥" title="Import bank statement (CSV)" onPress={() => router.push('/spend/import')} />
        </Card>
        <Card style={{ gap: space.md, marginTop: space.sm }}>
          <Toggle
            label="Payment reminders"
            detail="SIP, EMI, chit, renewals, document expiry"
            value={settings.reminders}
            onChange={async (reminders) => {
              if (reminders && !(await ensureNotificationPermission())) return toast('Allow notifications in system settings');
              await setSettings({ reminders });
              await rescheduleReminders();
            }}
          />
          <Toggle
            label="Evening spend check-in"
            detail="9 PM nudge to review the day"
            value={settings.dailyNudge}
            onChange={async (dailyNudge) => {
              if (dailyNudge && !(await ensureNotificationPermission())) return toast('Allow notifications in system settings');
              await setSettings({ dailyNudge });
              await rescheduleReminders();
            }}
          />
        </Card>
      </Section>

      <Section title="Backup & sync">
        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="☁️" title="Cloud sync" subtitle={settings.syncProvider === 'none' ? 'Off — Nextcloud, Google Drive, OneDrive' : `${settings.syncProvider}${settings.lastSyncAt ? ` · last ${new Date(settings.lastSyncAt).toLocaleString('en-IN')}` : ''}`} onPress={() => router.push('/settings/sync')} />
          <ListRow icon="📤" title="Export encrypted backup" subtitle="A .enc file only your passphrase can open" onPress={() => setBackup('export')} />
          <ListRow icon="📥" title="Restore from backup" subtitle="Merges with what’s on this phone" onPress={() => setBackup('import')} />
        </Card>
      </Section>

      <Section title="Danger zone">
        <Button
          title="Erase all data on this phone"
          kind="ghost"
          onPress={async () => {
            if (await confirm('Erase everything?', 'All holdings, spends, goals and vault documents on this phone will be deleted. Cloud copies are not touched.', 'Erase')) {
              await resetAll();
              router.replace('/onboarding');
            }
          }}
        />
      </Section>

      <Txt variant="tiny" faint style={{ textAlign: 'center' }}>Dhan · all data stays on this phone unless you turn on sync. Guidance is educational, not SEBI-registered advice.</Txt>

      <Sheet visible={!!pinSheet} onClose={() => setPinSheet(null)}>
        <PinPad
          key={pinSheet ?? 'x'}
          title={pinSheet === 'confirm' ? 'Confirm app PIN' : 'Choose a 6-digit app PIN'}
          error={pinErr}
          onComplete={async (pin) => {
            if (pinSheet === 'set') {
              setFirstPin(pin);
              setPinErr(null);
              setPinSheet('confirm');
              return;
            }
            if (pin !== firstPin) {
              setPinErr('PINs did not match');
              setPinSheet('set');
              return;
            }
            await setAppPin(pin);
            await setSettings({ appLock: true });
            haptic.success();
            setPinSheet(null);
            toast('App lock on');
          }}
        />
      </Sheet>

      <Sheet visible={!!backup} onClose={() => setBackup(null)} title={backup === 'export' ? 'Export backup' : 'Restore backup'}>
        <View style={{ gap: space.md }}>
          <Txt dim>{backup === 'export' ? 'Choose a passphrase. You’ll need it to restore — it cannot be recovered.' : 'Enter the passphrase used when the backup was made, then pick the file.'}</Txt>
          <TextField label="Passphrase" value={pass} onChange={setPass} secure />
          <Button title={busy ? 'Working…' : backup === 'export' ? 'Encrypt & share' : 'Choose file & restore'} onPress={runBackup} disabled={busy} />
          <Txt variant="tiny" faint>Encrypted with AES-256-GCM; key derived with scrypt. Vault photos are not included.</Txt>
        </View>
      </Sheet>
    </Screen>
  );
}
