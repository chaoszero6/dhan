import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight, useAnimatedStyle, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ASSET_CLASS_LABEL } from '@/engine/allocation';
import { getKV, setKV } from '@/db/storage';
import { draftToCommit, emptyDraft, STEPS, type OnboardingDraft } from '@/features/onboarding/model';
import * as S from '@/features/onboarding/steps';
import { biometricUnlock, clearAppPin, setAppPin } from '@/services/appLock';
import { rescheduleReminders } from '@/services/notifications';
import { live, useApp } from '@/store';
import { useAllocation, useFinancialState } from '@/store/derived';
import { Donut, Legend, Ring } from '@/ui/charts';
import { haptic } from '@/ui/haptics';
import { AnimatedAmount, Confetti } from '@/ui/motion';
import { Button, Card, Row, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

const DRAFT_KEY = 'onboardingDraft';
const REVIEW = STEPS.findIndex((s) => s.key === 'review');
const REVEAL = STEPS.findIndex((s) => s.key === 'reveal');

/** Build a draft from what's already saved (Settings → Update my profile). */
function draftFromStore(saved: OnboardingDraft | null): OnboardingDraft {
  const s = useApp.getState();
  const p = s.profile;
  const holdings = live(s.holdings);
  const emergency = holdings.find((h) => h.isEmergency && h.type === 'bank_cash' && h.name === 'Emergency savings');
  const ins = live(s.insurance);
  const term = ins.find((i) => i.kind === 'term');
  const health = ins.find((i) => i.kind === 'health');
  const now = new Date().getFullYear();
  const base = emptyDraft();
  return {
    ...base,
    name: p.name,
    age: p.age,
    cityTier: p.cityTier,
    maritalStatus: p.maritalStatus,
    kids: p.kids,
    dependentParents: p.dependentParents,
    employment: p.employment,
    jobStability: p.jobStability,
    monthlyTakeHome: p.monthlyTakeHome,
    otherMonthlyIncome: p.otherMonthlyIncome,
    spouseIncome: p.spouseIncome,
    annualGross: p.annualGross,
    taxRegime: p.taxRegime,
    fixedCosts: p.fixedCosts,
    holdings: holdings.filter((h) => h !== emergency).map(({ updatedAt: _u, deletedAt: _d, ...h }) => h),
    liabilities: live(s.liabilities).map(({ updatedAt: _u, deletedAt: _d, ...l }) => l),
    term: { has: !!term, cover: term?.cover ?? 0, premium: term?.premium ?? 0, id: term?.id },
    health: { has: !!health, cover: health?.cover ?? 0, premium: health?.premium ?? 0, family: health?.coversFamily ?? true, id: health?.id },
    emergencySavings: emergency?.currentValue ?? 0,
    emergencyHoldingId: emergency?.id,
    goals: live(s.goals).map((g) => ({ id: g.id, kind: g.kind, name: g.name, targetToday: g.targetToday, years: Math.max(1, g.targetYear - now), inflationPct: g.inflationPct })),
    riskAnswers: saved?.riskAnswers ?? base.riskAnswers,
    allocationOverride: saved?.riskAnswers?.some((a) => a !== null) ? saved.allocationOverride : p.targetAllocation,
    syncChoice: 'none',
    origIds: { holdings: holdings.filter((h) => h !== emergency).map((h) => h.id), liabilities: live(s.liabilities).map((l) => l.id), goals: live(s.goals).map((g) => g.id) },
  };
}

export default function Onboarding() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { resume, step: stepParam } = useLocalSearchParams<{ resume?: string; step?: string }>();
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const resuming = resume === '1' && settings.onboarded;
  const [d, setD] = useState<OnboardingDraft | null>(null);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [pin, setPin] = useState<string | null | undefined>(undefined);
  const [bio, setBio] = useState(settings.biometric);
  const [canBio, setCanBio] = useState(false);
  const [saving, setSaving] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  // load draft / resume point
  useEffect(() => {
    (async () => {
      const saved = await getKV<OnboardingDraft>(DRAFT_KEY);
      if (resuming) {
        setD(draftFromStore(saved));
        setStep(stepParam ? Number(stepParam) : 1);
      } else {
        setD(saved ?? emptyDraft());
        setStep(Math.min(settings.onboardingStep || 0, REVIEW));
      }
      if (Platform.OS !== 'web') {
        const LA = await import('expo-local-authentication');
        setCanBio((await LA.hasHardwareAsync()) && (await LA.isEnrolledAsync()));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // persist after every change so closing the app never loses answers
  useEffect(() => {
    if (!d) return;
    const h = setTimeout(() => setKV(DRAFT_KEY, d).catch(() => {}), 300);
    return () => clearTimeout(h);
  }, [d]);

  const set = (patch: Partial<OnboardingDraft>) => setD((cur) => (cur ? { ...cur, ...patch } : cur));

  const go = (to: number) => {
    setDir(to > step ? 1 : -1);
    setStep(to);
    haptic.tap();
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (!resuming && to < REVEAL) setSettings({ onboardingStep: to }).catch(() => {});
  };

  const commit = async () => {
    if (!d) return;
    setSaving(true);
    const s = useApp.getState();
    const plan = draftToCommit(d);
    await s.setProfile(plan.profile);
    await s.upsertMany('holdings', plan.holdings);
    await s.upsertMany('liabilities', plan.liabilities);
    await s.upsertMany('goals', plan.goals);
    for (const ins of plan.insurance) await s.upsert('insurance', ins);
    const existingBudgets = live(s.budgets);
    for (const b of plan.budgets) {
      const ex = existingBudgets.find((x) => x.category === b.category);
      await s.upsert('budgets', { ...(ex ?? {}), category: b.category, monthlyLimit: b.monthlyLimit });
    }
    for (const id of plan.remove.holdings) await s.remove('holdings', id);
    for (const id of plan.remove.liabilities) await s.remove('liabilities', id);
    for (const id of plan.remove.goals) await s.remove('goals', id);
    if (pin) await setAppPin(pin);
    if (pin === null) await clearAppPin();
    await s.setSettings({ onboarded: true, onboardingStep: 0, ...(pin !== undefined ? { appLock: !!pin, biometric: !!pin && bio } : {}) });
    rescheduleReminders().catch(() => {});
    setSaving(false);
    haptic.success();
    if (resuming) {
      router.back();
      return;
    }
    go(REVEAL);
  };

  const finish = () => {
    router.replace('/');
    if (d?.syncChoice && d.syncChoice !== 'none') setTimeout(() => router.push('/settings/sync'), 150);
  };

  if (!d) return <View style={{ flex: 1, backgroundColor: t.bg }} />;

  const key = STEPS[step].key;
  const sections = [...new Set(STEPS.slice(1, REVIEW).map((s) => s.section))];
  const progress = step / REVIEW;
  const skippable = step > 0 && step < REVIEW && !['security'].includes(key);

  const body = (() => {
    switch (key) {
      case 'welcome':
        return <S.Welcome />;
      case 'about':
        return <S.About d={d} set={set} />;
      case 'income':
        return <S.IncomeStep d={d} set={set} />;
      case 'costs':
        return <S.CostsStep d={d} set={set} />;
      case 'own':
        return <S.OwnStep d={d} set={set} />;
      case 'owe':
        return <S.OweStep d={d} set={set} />;
      case 'protect':
        return <S.ProtectStep d={d} set={set} />;
      case 'goals':
        return <S.GoalsStep d={d} set={set} />;
      case 'risk':
        return <S.RiskStep d={d} set={set} />;
      case 'security':
        return (
          <S.SecurityStep
            appLock={pin !== undefined ? !!pin : settings.appLock}
            onSetPin={setPin}
            biometric={bio}
            canBio={canBio}
            setBiometric={async (v) => {
              if (v && !(await biometricUnlock('Confirm to enable'))) return;
              setBio(v);
            }}
          />
        );
      case 'autotrack':
        return <S.AutoTrackStep />;
      case 'sync':
        return <S.SyncStep d={d} set={set} />;
      case 'review':
        return <S.ReviewStep d={d} goTo={go} />;
      case 'reveal':
        return <Reveal name={d.name} />;
    }
  })();

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* header: back · progress · skip */}
      {key !== 'welcome' && key !== 'reveal' ? (
        <View style={{ paddingTop: insets.top + 8, paddingHorizontal: space.lg, gap: 10 }}>
          <Row justify="space-between">
            <Txt onPress={() => (resuming && step <= 1 ? router.back() : go(Math.max(0, step - 1)))} style={{ fontSize: 22, padding: 6 }} accessibilityLabel="Back">
              ‹
            </Txt>
            <Txt variant="small" dim style={{ fontWeight: '700' }}>
              {STEPS[step].section}
            </Txt>
            {skippable ? (
              <Txt variant="small" color={t.primary} style={{ fontWeight: '700', padding: 6 }} onPress={() => go(resuming ? REVIEW : step + 1)}>
                {resuming ? 'Review' : 'Later'}
              </Txt>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </Row>
          <ProgressBar pct={progress} />
          <SectionTabs sections={sections} active={STEPS[step].section} />
        </View>
      ) : null}

      <ScrollView ref={scroll} contentContainerStyle={{ padding: space.lg, paddingTop: key === 'welcome' ? insets.top + space.xl : space.lg, paddingBottom: 140, maxWidth: 640, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <Animated.View key={step} entering={(dir === 1 ? SlideInRight : SlideInLeft).duration(180)} exiting={(dir === 1 ? SlideOutLeft : SlideOutRight).duration(120)}>
          {body}
        </Animated.View>
      </ScrollView>

      {/* footer */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, paddingBottom: insets.bottom + space.lg, backgroundColor: t.bg, borderTopWidth: key === 'welcome' || key === 'reveal' ? 0 : 1, borderTopColor: t.border }}>
        <View style={{ maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          {key === 'welcome' ? (
            <View style={{ gap: space.sm }}>
              <Button title="Let’s begin" onPress={() => go(1)} />
              <Button title="Restoring from your old phone?" kind="ghost" onPress={() => router.push('/backup')} />
            </View>
          ) : key === 'review' ? (
            <Button title={resuming ? 'Save changes' : 'Finish & see my snapshot'} icon="✨" onPress={commit} loading={saving} />
          ) : key === 'reveal' ? (
            <Button title="Go to my dashboard" onPress={finish} />
          ) : (
            <Button title="Continue" onPress={() => go(step + 1)} />
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** One line of section names; scrolls sideways (never wraps) and keeps the current one in view. */
function SectionTabs({ sections, active }: { sections: string[]; active: string }) {
  const t = useTheme();
  const ref = useRef<ScrollViewInstance>(null);
  const xs = useRef<Record<string, number>>({});
  useEffect(() => {
    const x = xs.current[active];
    if (x !== undefined) ref.current?.scrollTo({ x: Math.max(0, x - 24), animated: true });
  }, [active]);
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: space.lg }} style={{ flexGrow: 0 }}>
      {sections.map((sec) => (
        <Txt
          key={sec}
          variant="tiny"
          numberOfLines={1}
          onLayout={(e) => {
            xs.current[sec] = e.nativeEvent.layout.x;
            if (sec === active) ref.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 24), animated: false });
          }}
          color={sec === active ? t.primary : t.textFaint}
          style={{ fontWeight: sec === active ? '800' : '500' }}
        >
          {sec}
        </Txt>
      ))}
    </ScrollView>
  );
}

function ProgressBar({ pct }: { pct: number }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const st = useAnimatedStyle(() => ({ width: withTiming(Math.max(0.04, pct) * w, { duration: 180 }) }));
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 6, borderRadius: 3, backgroundColor: t.surfaceAlt, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: t.primary }, st]} />
    </View>
  );
}

/** Final “Your money snapshot” — computed from the freshly-saved tables. */
function Reveal({ name }: { name: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const { state, health, actions } = useFinancialState();
  const alloc = useAllocation(false);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const h = setTimeout(() => setShow(true), 100);
    return () => clearTimeout(h);
  }, []);
  const data = useMemo(() => alloc.slices.filter((s) => s.value > 0).map((s) => ({ key: s.cls, label: ASSET_CLASS_LABEL[s.cls], value: s.value, color: t.series[s.cls] })), [alloc, t]);
  const color = health.total >= 65 ? t.good : health.total >= 45 ? t.warning : t.critical;
  return (
    <View style={{ gap: space.lg, paddingTop: space.xl }}>
      <Confetti show={show} width={Math.min(width, 640)} height={700} />
      <Animated.View entering={FadeInDown.duration(180)} style={{ gap: 4 }}>
        <Txt variant="small" dim>
          {name ? `All set, ${name} 🎉` : 'All set 🎉'}
        </Txt>
        <Txt variant="h1">Your money snapshot</Txt>
      </Animated.View>
      <Animated.View entering={ZoomIn.duration(200)}>
        <Card style={{ backgroundColor: t.primary, borderColor: 'transparent' }}>
          <Txt variant="small" color="rgba(255,255,255,0.8)">
            Net worth
          </Txt>
          <AnimatedAmount value={alloc.nw.netWorth} style={{ fontSize: 38, fontWeight: '800', color: '#fff' }} />
          <Txt variant="small" color="rgba(255,255,255,0.8)">
            Assets {Math.round(alloc.nw.assets).toLocaleString('en-IN')} · Loans {Math.round(alloc.nw.liabilities).toLocaleString('en-IN')}
          </Txt>
        </Card>
      </Animated.View>
      {data.length ? (
        <Animated.View entering={FadeInDown.duration(180).delay(40)}>
          <Card style={{ alignItems: 'center', gap: space.md }}>
            <Txt variant="h3" style={{ alignSelf: 'flex-start' }}>
              Where your money is
            </Txt>
            <Donut data={data} size={190} />
            <Legend items={data.map((x) => ({ label: x.label, color: x.color, value: `${Math.round((x.value / alloc.total) * 100)}%` }))} />
          </Card>
        </Animated.View>
      ) : null}
      <Animated.View entering={FadeInDown.duration(180).delay(60)}>
        <Card>
          <Row gap={space.lg}>
            <Ring pct={health.total} size={92} color={color}>
              <Txt variant="h2">{health.total}</Txt>
            </Ring>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt variant="h3">Health score · {health.grade}</Txt>
              <Txt variant="small" dim>
                Savings rate {Math.round(state.savingsRatePct)}% · Emergency cover {state.emergencyMonths.toFixed(1)} months
              </Txt>
            </View>
          </Row>
        </Card>
      </Animated.View>
      <Animated.View entering={FadeIn.duration(150).delay(80)}>
        <Txt variant="h3" style={{ marginBottom: 8 }}>
          Your next 3 steps
        </Txt>
      </Animated.View>
      {actions.slice(0, 3).map((a, i) => (
        <Animated.View key={a.id} entering={SlideInRight.duration(180).delay(80 + i * 20)} exiting={FadeOut.duration(120)}>
          <View style={{ flexDirection: 'row', gap: 12, padding: space.md, borderRadius: radius.lg, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Txt variant="small" color={t.primary} style={{ fontWeight: '800' }}>
                {i + 1}
              </Txt>
            </View>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontWeight: '700' }}>{a.title}</Txt>
              <Txt variant="small" dim>
                {a.detail}
              </Txt>
            </View>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

