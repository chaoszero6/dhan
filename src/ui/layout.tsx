import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Extrapolation, FadeIn, FadeOut, SlideInDown, SlideOutDown, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Pressy, Row, Txt } from './primitives';
import { radius, space, useTheme } from './theme';
import { haptic } from './haptics';

/** Scrollable screen with a large title that collapses into a compact header on scroll. */
export function Screen({ title, subtitle, children, back, right, scroll = true, contentStyle, bottomPad = 120 }: { title?: string; subtitle?: string; children: ReactNode; back?: boolean; right?: ReactNode; scroll?: boolean; contentStyle?: StyleProp<ViewStyle>; bottomPad?: number }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const compact = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [30, 70], [0, 1], Extrapolation.CLAMP) }));
  const large = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, 50], [1, 0], Extrapolation.CLAMP), transform: [{ translateY: interpolate(y.value, [-80, 0, 60], [20, 0, -10], Extrapolation.CLAMP) }] }));
  const headerBg = useAnimatedStyle(() => ({ borderBottomColor: y.value > 60 ? t.border : 'transparent', backgroundColor: t.bg }));
  const maxW = 720;
  const header = (
    <Animated.View style={[{ paddingTop: insets.top, borderBottomWidth: StyleSheet.hairlineWidth, zIndex: 10 }, headerBg]}>
      <Row style={{ height: 48, paddingHorizontal: space.md }} justify="space-between">
        <Row style={{ flex: 1 }}>
          {back ? (
            <Pressy onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Back" accessibilityRole="button">
              <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceAlt }}>
                <Txt variant="h2">‹</Txt>
              </View>
            </Pressy>
          ) : null}
          <Animated.View style={[compact, { flex: 1, paddingHorizontal: 8 }]}>
            <Txt variant="h3" numberOfLines={1}>{title}</Txt>
          </Animated.View>
        </Row>
        {right}
      </Row>
    </Animated.View>
  );
  const titleBlock = title ? (
    <Animated.View style={[large, { marginBottom: space.lg }]}>
      <Txt variant="h1" accessibilityRole="header">{title}</Txt>
      {subtitle ? <Txt dim style={{ marginTop: 4 }}>{subtitle}</Txt> : null}
    </Animated.View>
  ) : null;
  if (!scroll)
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        {header}
        <View style={[{ flex: 1, padding: space.lg, width: '100%', maxWidth: maxW, alignSelf: 'center' }, contentStyle]}>
          {titleBlock}
          {children}
        </View>
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {header}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={[{ padding: space.lg, paddingBottom: bottomPad + insets.bottom, width: '100%', maxWidth: maxW, alignSelf: 'center' }, contentStyle]}>
          {titleBlock}
          {children}
        </Animated.ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function Section({ title, action, children, style }: { title?: string; action?: { label: string; onPress: () => void }; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ marginBottom: space.xl }, style]}>
      {title ? (
        <Row justify="space-between" style={{ marginBottom: space.md }}>
          <Txt variant="h2">{title}</Txt>
          {action ? (
            <Txt onPress={action.onPress} color={t.primary} style={{ fontWeight: '700', padding: 4 }} accessibilityRole="button">
              {action.label}
            </Txt>
          ) : null}
        </Row>
      ) : null}
      {children}
    </View>
  );
}

/** Spring bottom sheet. */
export function Sheet({ visible, onClose, title, children, footer }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; footer?: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {visible ? (
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}>
            <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
          </Animated.View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <Animated.View entering={SlideInDown.springify().damping(20).stiffness(180)} exiting={SlideOutDown.duration(220)} style={{ backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: height * 0.9, paddingBottom: insets.bottom + space.md, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
              <View style={{ alignItems: 'center', paddingTop: 10 }}>
                <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: t.surfacePressed }} />
              </View>
              {title ? (
                <Row justify="space-between" style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
                  <Txt variant="h2">{title}</Txt>
                  <Txt onPress={onClose} dim style={{ fontSize: 22, padding: 6 }} accessibilityLabel="Close" accessibilityRole="button">✕</Txt>
                </Row>
              ) : null}
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md }}>{children}</ScrollView>
              {footer ? <View style={{ paddingHorizontal: space.lg }}>{footer}</View> : null}
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      ) : null}
    </Modal>
  );
}

export function EmptyState({ icon, title, detail, action }: { icon: string; title: string; detail: string; action?: { label: string; onPress: () => void } }) {
  return (
    <Animated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.sm }}>
      <Txt style={{ fontSize: 48 }}>{icon}</Txt>
      <Txt variant="h3" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt dim style={{ textAlign: 'center', maxWidth: 300 }}>{detail}</Txt>
      {action ? <Button title={action.label} onPress={action.onPress} style={{ marginTop: space.md }} /> : null}
    </Animated.View>
  );
}

export function ListRow({ icon, title, subtitle, right, onPress, color }: { icon?: ReactNode; title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; color?: string }) {
  const t = useTheme();
  const body = (
    <Row style={{ paddingVertical: 12, minHeight: 56 }} gap={12}>
      {icon ? typeof icon === 'string' ? <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color ?? t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}><Txt style={{ fontSize: 18 }}>{icon}</Txt></View> : icon : null}
      <View style={{ flex: 1 }}>
        <Txt variant="h3" numberOfLines={1}>{title}</Txt>
        {subtitle ? <Txt variant="small" dim numberOfLines={2}>{subtitle}</Txt> : null}
      </View>
      {right}
    </Row>
  );
  return onPress ? <Pressy onPress={onPress} accessibilityRole="button">{body}</Pressy> : body;
}

export function StatTile({ label, value, sub, tone, style }: { label: string; value: ReactNode; sub?: string; tone?: 'good' | 'warning' | 'critical'; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const icon = tone === 'good' ? '✓ ' : tone === 'warning' ? '! ' : tone === 'critical' ? '⚠ ' : '';
  const subColor = tone === 'good' ? t.goodText : tone === 'critical' ? t.criticalText : t.textDim;
  return (
    <View style={[{ flex: 1, backgroundColor: t.surface, borderRadius: radius.lg, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: t.border, minWidth: 140 }, style]}>
      <Txt variant="small" dim>{label}</Txt>
      {typeof value === 'string' ? <Txt variant="h2" style={{ marginTop: 4, fontVariant: ['tabular-nums'] }}>{value}</Txt> : <View style={{ marginTop: 4 }}>{value}</View>}
      {sub ? <Txt variant="small" color={subColor} style={{ marginTop: 2 }}>{icon}{sub}</Txt> : null}
    </View>
  );
}

// ---------- Toasts ----------
interface ToastMsg {
  id: number;
  text: string;
  action?: { label: string; onPress: () => void };
}
const ToastCtx = createContext<(text: string, action?: ToastMsg['action']) => void>(() => {});

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastHost({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((text: string, action?: ToastMsg['action']) => {
    if (timer.current) clearTimeout(timer.current);
    setMsg({ id: Date.now(), text, action });
    timer.current = setTimeout(() => setMsg(null), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg ? <Toast key={msg.id} msg={msg} onDone={() => setMsg(null)} /> : null}
    </ToastCtx.Provider>
  );
}

function Toast({ msg, onDone }: { msg: ToastMsg; onDone: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={SlideInDown.springify().damping(18)} exiting={FadeOut} style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 96, alignItems: 'center' }} pointerEvents="box-none">
      <Row style={{ backgroundColor: t.text, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 16, maxWidth: 520, width: '100%' }} justify="space-between">
        <Txt color={t.bg} style={{ flex: 1, fontWeight: '600' }}>{msg.text}</Txt>
        {msg.action ? (
          <Txt
            color={t.scheme === 'light' ? '#A5A0FF' : t.primarySoft}
            style={{ fontWeight: '800', marginLeft: 12 }}
            onPress={() => {
              haptic.tap();
              msg.action?.onPress();
              onDone();
            }}
          >
            {msg.action.label}
          </Txt>
        ) : null}
      </Row>
    </Animated.View>
  );
}

/** Fades content in when `show` flips true; used for result blocks. */
export function Reveal({ show, children }: { show: boolean; children: ReactNode }) {
  const o = useSharedValue(show ? 1 : 0);
  useEffect(() => {
    o.set(withTiming(show ? 1 : 0, { duration: 300 }));
  }, [show, o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: (1 - o.value) * 10 }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

