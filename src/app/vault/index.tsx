import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';

import { VAULT_TEMPLATES } from '@/features/vaultTemplates';
import { biometricAvailable, biometricEnabled, enableBiometric, hasVault, isUnlocked, lockVault, lockoutRemaining, onVaultChange, setupVault, unlockWithBiometric, unlockWithPin } from '@/services/vault';
import { useLive } from '@/store';
import { haptic } from '@/ui/haptics';
import { EmptyState, Screen, Sheet } from '@/ui/layout';
import { PinPad } from '@/ui/PinPad';
import { Badge, Button, Card, Pressy, Row, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

type Phase = 'loading' | 'setup' | 'confirm' | 'locked' | 'open';

export default function VaultHome() {
  const t = useTheme();
  const items = useLive('vaultItems');
  const [phase, setPhase] = useState<Phase>('loading');
  const [first, setFirst] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState(false);
  const [bioOffer, setBioOffer] = useState(false);
  const [picker, setPicker] = useState(false);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    (async () => {
      const exists = await hasVault();
      setBio((await biometricAvailable()) && (await biometricEnabled()));
      setPhase(!exists ? 'setup' : isUnlocked() ? 'open' : 'locked');
    })();
    return onVaultChange((u) => setPhase((p) => (p === 'setup' || p === 'confirm' ? p : u ? 'open' : 'locked')));
  }, []);

  useEffect(() => {
    if (phase === 'locked' && bio) unlockWithBiometric();
  }, [phase, bio]);

  if (phase === 'setup' || phase === 'confirm')
    return (
      <Screen back scroll={false}>
        <Animated.View entering={FadeIn.duration(180)} style={{ flex: 1, justifyContent: 'center' }}>
          <PinPad
            key={phase}
            title={phase === 'setup' ? 'Create a vault PIN' : 'Confirm your PIN'}
            subtitle={phase === 'setup' ? 'Your documents are encrypted on this phone with this PIN. If you forget it, the vault cannot be recovered.' : 'Enter the same 6 digits again'}
            error={error}
            busy={busy}
            onComplete={async (pin) => {
              if (phase === 'setup') {
                setFirst(pin);
                setError(null);
                setPhase('confirm');
                return;
              }
              if (pin !== first) {
                setError('PINs did not match — start again');
                setPhase('setup');
                return;
              }
              setBusy(true);
              await setupVault(pin);
              setBusy(false);
              haptic.success();
              if (await biometricAvailable()) setBioOffer(true);
              setPhase('open');
            }}
          />
        </Animated.View>
      </Screen>
    );

  if (phase === 'locked' || phase === 'loading')
    return (
      <Screen back scroll={false}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Animated.View entering={ZoomIn.duration(180)} style={{ alignItems: 'center', marginBottom: 16 }}>
            <Txt style={{ fontSize: 40 }}>🔐</Txt>
          </Animated.View>
          <PinPad
            title="Unlock vault"
            busy={busy}
            error={error}
            extraKey={bio ? { label: '👆', onPress: () => unlockWithBiometric() } : undefined}
            onComplete={async (pin) => {
              setBusy(true);
              setError(null);
              try {
                const ok = await unlockWithPin(pin);
                if (!ok) {
                  const wait = await lockoutRemaining();
                  setError(wait > 0 ? `Too many attempts — wait ${Math.ceil(wait / 1000)}s` : 'Wrong PIN');
                } else haptic.success();
              } catch (e) {
                setError((e as Error).message);
              }
              setBusy(false);
            }}
          />
        </View>
      </Screen>
    );

  return (
    <Screen
      title="Document vault"
      subtitle="Encrypted with AES-256 on this phone"
      back
      right={
        <Pressy onPress={() => { lockVault(); haptic.tap(); }} accessibilityLabel="Lock vault">
          <View style={{ paddingHorizontal: 12, height: 36, borderRadius: 18, backgroundColor: t.surfaceAlt, justifyContent: 'center' }}>
            <Txt variant="small" style={{ fontWeight: '700' }}>🔒 Lock</Txt>
          </View>
        </Pressy>
      }
    >
      {bioOffer ? (
        <Card style={{ marginBottom: space.lg, backgroundColor: t.primarySoft }}>
          <Txt variant="h3">Unlock with fingerprint?</Txt>
          <Row gap={8} style={{ marginTop: 10 }}>
            <Button small title="Enable" onPress={async () => { try { await enableBiometric(); setBio(true); } catch {} setBioOffer(false); }} />
            <Button small kind="ghost" title="Not now" onPress={() => setBioOffer(false)} />
          </Row>
        </Card>
      ) : null}
      {items.length === 0 ? (
        <EmptyState icon="🗂️" title="Keep important IDs safe" detail="Aadhaar, PAN, passport, policies, bank details, property papers — with photos. Numbers stay masked until you tap." action={{ label: 'Add a document', onPress: () => setPicker(true) }} />
      ) : (
        <>
          {items.map((it, i) => {
            const tpl = VAULT_TEMPLATES.find((x) => x.key === it.template);
            const expSoon = it.expiry && new Date(it.expiry).getTime() - now < 90 * 864e5;
            return (
              <Animated.View key={it.id} entering={FadeInDown.delay(i * 40)}>
                <Pressy onPress={() => router.push(`/vault/${it.id}`)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.md, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, marginBottom: space.sm }}>
                    <Txt style={{ fontSize: 26 }}>{tpl?.icon ?? '📁'}</Txt>
                    <View style={{ flex: 1 }}>
                      <Txt variant="h3">{it.title}</Txt>
                      <Txt variant="tiny" faint>{tpl?.label}{it.expiry ? ` · expires ${it.expiry}` : ''}</Txt>
                    </View>
                    {expSoon ? <Badge label="Renew soon" tone="warning" /> : null}
                  </View>
                </Pressy>
              </Animated.View>
            );
          })}
          <Button title="Add document" kind="secondary" style={{ marginTop: space.md }} onPress={() => setPicker(true)} />
        </>
      )}
      <Sheet visible={picker} onClose={() => setPicker(false)} title="What are you adding?">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {VAULT_TEMPLATES.map((tpl) => (
            <Pressy key={tpl.key} onPress={() => { setPicker(false); router.push(`/vault/new?template=${tpl.key}`); }}>
              <View style={{ width: 100, height: 86, borderRadius: radius.lg, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                <Txt style={{ fontSize: 24 }}>{tpl.icon}</Txt>
                <Txt variant="tiny" style={{ textAlign: 'center' }}>{tpl.label}</Txt>
              </View>
            </Pressy>
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
