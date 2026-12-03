import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import Animated, { FadeIn } from 'react-native-reanimated';

import { SUPPORTED_PACKAGES } from '@/engine/spendParse/parse';
import { captureDisabledInBuild, captureSources, captureSupported, type AcceleratorInfo } from '@/native/spendCapture';
import { BackfillPanel, useCapturePermissions } from '@/features/captureUi';
import { useApp } from '@/store';
import { TextField } from '@/ui/inputs';
import { EmptyState, Screen, Section, useToast } from '@/ui/layout';
import { Badge, Card, Row, Toggle, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

const ENGINE_LABEL: Record<AcceleratorInfo['classifier'], string> = { npu: 'NPU', gpu: 'GPU', cpu: 'CPU', unavailable: 'not loaded' };
const VENDOR: Record<string, string> = { qualcomm: 'Qualcomm Hexagon', mediatek: 'MediaTek APU', google: 'Google Tensor', unknown: '' };

export default function CaptureSettings() {
  const t = useTheme();
  const toast = useToast();
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const { native, sms, notif } = useCapturePermissions();
  const sources = captureSources();
  const [info, setInfo] = useState<AcceleratorInfo | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    native?.getAcceleratorInfo().then(setInfo).catch(() => setInfo(null));
  }, [native]);

  useEffect(() => {
    native?.setCaptureEnabled(settings.captureSms && sms, settings.captureNotifications && notif, SUPPORTED_PACKAGES).catch(() => {});
  }, [native, settings.captureSms, settings.captureNotifications, sms, notif]);

  if (!captureSupported() || !native)
    return (
      <Screen title="Auto-track spends" back>
        <EmptyState
          icon="🤖"
          title={captureDisabledInBuild() ? 'Off in this version' : 'Needs the Android app'}
          detail={captureDisabledInBuild() ? 'This APK is built without SMS and notification reading, so Google Play Protect lets it install. Add spends with the + button or import a bank statement CSV.' : 'Automatic tracking reads bank SMS and payment-app notifications on Android. On this device, add spends manually or import a bank statement CSV.'}
          action={{ label: 'Import CSV', onPress: () => router.push('/spend/import') }}
        />
      </Screen>
    );

  return (
    <Screen title="Auto-track spends" subtitle="On-device only — messages never leave your phone" back>
      <Section title="Sources">
        <Card style={{ gap: space.lg }}>
          {sources.sms ? (
          <Toggle
            label="Bank SMS"
            detail={sms ? 'Debit/credit alerts from bank sender IDs. OTPs and promos are ignored.' : 'Needs SMS permission'}
            value={settings.captureSms && sms}
            onChange={async (v) => {
              if (v && !sms && !(await native.requestSmsPermission())) return toast('SMS permission denied');
              await setSettings({ captureSms: v });
            }}
          />
          ) : null}
          {sources.notifications ? (
          <Toggle
            label="Payment app notifications"
            detail={notif ? 'GPay, PhonePe, Paytm, CRED, bank apps' : 'Opens Android settings → Notification access → Dhan'}
            value={settings.captureNotifications && notif}
            onChange={async (v) => {
              if (v && !notif) {
                await native.openNotificationAccessSettings();
                await setSettings({ captureNotifications: true });
                return;
              }
              await setSettings({ captureNotifications: v });
            }}
          />
          ) : null}
          <Toggle label="Auto-confirm confident matches" detail="Otherwise new spends wait in Review" value={settings.autoConfirmHighConfidence} onChange={(autoConfirmHighConfidence) => setSettings({ autoConfirmHighConfidence })} />
        </Card>
      </Section>

      {sms && sources.sms ? (
        <Section title="Past messages">
          <Txt variant="small" dim style={{ marginBottom: space.md }}>Build your spending history instantly from SMS already on the phone.</Txt>
          <BackfillPanel />
        </Section>
      ) : null}

      <Section title="On-device AI">
        <Card style={{ gap: 10 }}>
          {info ? (
            <Animated.View entering={FadeIn.duration(180)} style={{ gap: 10 }}>
              <Row justify="space-between">
                <Txt>Category classifier</Txt>
                <Badge label={`LiteRT · ${ENGINE_LABEL[info.classifier]}${info.npuVendor && info.classifier === 'npu' ? ` (${VENDOR[info.npuVendor] ?? info.npuVendor})` : ''}`} tone={info.classifier === 'npu' ? 'good' : info.classifier === 'unavailable' ? 'warning' : undefined} />
              </Row>
              <Row justify="space-between">
                <Txt>Gemini Nano</Txt>
                <Badge label={info.geminiNano} tone={info.geminiNano === 'available' ? 'good' : undefined} />
              </Row>
              <Row justify="space-between">
                <Txt>Gemma 3 270M (LiteRT-LM)</Txt>
                <Badge label={info.gemma.replace('_', ' ')} tone={info.gemma === 'ready' ? 'good' : undefined} />
              </Row>
              {info.soc ? <Txt variant="tiny" faint>Chip: {info.soc}</Txt> : null}
            </Animated.View>
          ) : (
            <Txt dim>Checking hardware…</Txt>
          )}
          <Toggle
            label="Smart parsing"
            detail="Use an on-device LLM for messages the rules can’t read. Uses Gemini Nano if your phone has it, otherwise a one-time ~300 MB Gemma download on Wi-Fi."
            value={settings.smartParsing}
            onChange={async (v) => {
              if (v && info && info.geminiNano !== 'available' && info.gemma === 'not_downloaded') {
                setDownloading(true);
                if (!settings.gemmaUrl) return toast('Add the Gemma model URL first');
                const ok = await native.downloadGemma(settings.gemmaUrl).catch(() => false);
                setDownloading(false);
                if (!ok) return toast('Download failed — try on Wi-Fi');
                setInfo(await native.getAcceleratorInfo());
              }
              await setSettings({ smartParsing: v });
            }}
          />
          {info && info.geminiNano !== 'available' && info.gemma !== 'ready' ? (
            <TextField label="Gemma model URL (.litertlm)" value={settings.gemmaUrl ?? ''} onChange={(gemmaUrl) => setSettings({ gemmaUrl })} placeholder="https://…/gemma-3-270m-it.litertlm" hint="Only needed when Gemini Nano isn’t available. Downloaded once, on Wi-Fi." keyboardType="url" />
          ) : null}
          {downloading ? <Txt variant="small" color={t.primary}>Downloading model…</Txt> : null}
          <Txt variant="tiny" faint>Your own corrections always win: when you change a category, Dhan remembers it for that merchant.</Txt>
        </Card>
      </Section>
    </Screen>
  );
}
