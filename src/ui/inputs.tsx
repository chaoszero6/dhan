import { useEffect, useRef, useState } from 'react';
import { TextInput, View, type KeyboardTypeOptions, type StyleProp, type ViewStyle, type LayoutChangeEvent, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { formatINR, formatINRShort, formatNumberIN, parseAmount } from '@/engine/format';
import { Row, Txt } from './primitives';
import { radius, space, useTheme } from './theme';
import { haptic } from './haptics';

function FieldShell({ label, hint, children, focused, error }: { label?: string; hint?: string; children: React.ReactNode; focused?: boolean; error?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt variant="small" dim style={{ fontWeight: '600' }}>{label}</Txt> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.surfaceAlt, borderRadius: radius.md, borderWidth: 1.5, borderColor: error ? t.critical : focused ? t.primary : 'transparent', paddingHorizontal: space.md, minHeight: 50 }}>{children}</View>
      {error ? <Txt variant="small" color={t.criticalText}>{error}</Txt> : hint ? <Txt variant="small" faint>{hint}</Txt> : null}
    </View>
  );
}

/** ₹ amount input. Accepts shorthand: 15k, 2.5L, 1.2cr. Shows Indian grouping as you type. */
export function AmountField({ label, value, onChange, hint, placeholder = '0', autoFocus, large }: { label?: string; value: number; onChange: (v: number) => void; hint?: string; placeholder?: string; autoFocus?: boolean; large?: boolean }) {
  const t = useTheme();
  const [text, setText] = useState(value ? formatNumberIN(value) : '');
  const [focused, setFocused] = useState(false);
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      setText(value ? formatNumberIN(value) : '');
      last.current = value;
    }
  }, [value]);
  const shorthand = /[klcr]/i.test(text);
  return (
    <FieldShell label={label} focused={focused} hint={shorthand && value ? `= ${formatINR(value)}` : hint ?? (value >= 100000 ? formatINRShort(value) : undefined)}>
      <Txt style={{ fontSize: large ? 28 : 17, fontWeight: '700', marginRight: 4 }} dim>₹</Txt>
      <TextInput
        value={text}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setText(value ? formatNumberIN(value) : '');
        }}
        onChangeText={(s) => {
          const v = parseAmount(s);
          last.current = v;
          onChange(v);
          setText(/[klcr]/i.test(s) ? s : s.replace(/[^\d.]/g, '') ? formatNumberIN(Number(s.replace(/[^\d.]/g, '')) || 0, s.includes('.') ? Math.min(2, (s.split('.')[1] ?? '').length) : 0) + (s.endsWith('.') ? '.' : '') : '');
        }}
        placeholder={placeholder}
        placeholderTextColor={t.textFaint}
        keyboardType="default"
        inputMode="decimal"
        style={{ flex: 1, color: t.text, fontSize: large ? 28 : 17, fontWeight: '700', paddingVertical: 12, fontVariant: ['tabular-nums'] }}
        accessibilityLabel={label}
      />
    </FieldShell>
  );
}

export function NumberField({ label, value, onChange, suffix, hint, decimals = 2 }: { label?: string; value: number; onChange: (v: number) => void; suffix?: string; hint?: string; decimals?: number }) {
  const t = useTheme();
  const [text, setText] = useState(String(value ?? ''));
  const [focused, setFocused] = useState(false);
  const [synced, setSynced] = useState(value);
  if (!focused && value !== synced) {
    setSynced(value);
    setText(Number.isFinite(value) ? String(+value.toFixed(decimals)) : '');
  }
  return (
    <FieldShell label={label} focused={focused} hint={hint}>
      <TextInput
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeText={(s) => {
          setText(s);
          const v = parseFloat(s.replace(/[^\d.-]/g, ''));
          onChange(Number.isFinite(v) ? v : 0);
        }}
        inputMode="decimal"
        style={{ flex: 1, color: t.text, fontSize: 17, fontWeight: '600', paddingVertical: 12 }}
        accessibilityLabel={label}
      />
      {suffix ? <Txt dim style={{ fontWeight: '600' }}>{suffix}</Txt> : null}
    </FieldShell>
  );
}

export function TextField({ label, value, onChange, placeholder, hint, secure, keyboardType, multiline, autoFocus, error }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string; secure?: boolean; keyboardType?: KeyboardTypeOptions; multiline?: boolean; autoFocus?: boolean; error?: string }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <FieldShell label={label} focused={focused} hint={hint} error={error}>
      <TextInput
        value={value}
        autoFocus={autoFocus}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={t.textFaint}
        secureTextEntry={secure}
        keyboardType={keyboardType}
        multiline={multiline}
        autoCapitalize={secure ? 'none' : 'sentences'}
        style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 12, minHeight: multiline ? 80 : undefined, textAlignVertical: multiline ? 'top' : 'center' }}
        accessibilityLabel={label}
      />
    </FieldShell>
  );
}

/** Responder-based slider (works on native + web) with spring thumb and live value. */
export function Slider({ label, value, min, max, step = 1, onChange, format, style }: { label?: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const width = useRef(0);
  const startLoc = useRef(0);
  const startPage = useRef(0);
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
  const scale = useSharedValue(1);
  const lastStep = useRef(value);
  const setFromX = (x: number) => {
    const f = Math.max(0, Math.min(1, x / (width.current || 1)));
    let v = min + f * (max - min);
    v = Math.round(v / step) * step;
    v = Math.max(min, Math.min(max, +v.toFixed(6)));
    if (v !== lastStep.current) {
      lastStep.current = v;
      onChange(v);
    }
  };
  const thumbSt = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const onLayout = (e: LayoutChangeEvent) => {
    width.current = e.nativeEvent.layout.width;
  };
  // locationX is relative to the touched child, so track deltas from the grant point instead
  const grant = (e: GestureResponderEvent) => {
    startLoc.current = e.nativeEvent.locationX;
    startPage.current = e.nativeEvent.pageX;
    setFromX(startLoc.current);
  };
  const handle = (e: GestureResponderEvent) => {
    setFromX(startLoc.current + (e.nativeEvent.pageX - startPage.current));
  };
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? (
        <Row justify="space-between">
          <Txt variant="small" dim style={{ fontWeight: '600' }}>{label}</Txt>
          <Txt variant="h3" style={{ fontVariant: ['tabular-nums'] }}>{format ? format(value) : String(value)}</Txt>
        </Row>
      ) : null}
      <View
        onLayout={onLayout}
        style={{ height: 36, justifyContent: 'center' }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          scale.set(withTiming(1.25, { duration: 100 }));
          haptic.tap();
          grant(e);
        }}
        onResponderMove={handle}
        onResponderRelease={() => scale.set(withTiming(1, { duration: 100 }))}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: format ? format(value) : undefined }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(ev) => onChange(Math.max(min, Math.min(max, value + (ev.nativeEvent.actionName === 'increment' ? step : -step))))}
      >
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: t.surfaceAlt }}>
          <View style={{ height: 6, borderRadius: 3, width: `${frac * 100}%`, backgroundColor: t.primary }} />
        </View>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: `${frac * 100}%`, marginLeft: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', borderWidth: 3, borderColor: t.primary, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, elevation: 3 }, thumbSt]} />
      </View>
    </View>
  );
}

/** Amount + slider combo used across calculators: drag for speed, type for precision. */
export function AmountSlider({ label, value, onChange, min, max, step }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number }) {
  return (
    <View style={{ gap: 4 }}>
      <AmountField label={label} value={value} onChange={onChange} />
      <Slider value={Math.min(max, Math.max(min, value))} min={min} max={max} step={step} onChange={onChange} />
    </View>
  );
}

export function PctSlider({ label, value, onChange, min = 0, max = 30, step = 0.1, suffix = '%' }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  return <Slider label={label} value={value} min={min} max={max} step={step} onChange={onChange} format={(v) => `${+v.toFixed(2)}${suffix}`} />;
}

export function Stepper({ label, value, onChange, min = 0, max = 99 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  const t = useTheme();
  const btn = (txt: string, d: number) => (
    <View>
      <Txt
        onPress={() => {
          haptic.tap();
          onChange(Math.max(min, Math.min(max, value + d)));
        }}
        accessibilityRole="button"
        accessibilityLabel={`${txt === '+' ? 'Increase' : 'Decrease'} ${label}`}
        style={{ width: 40, height: 40, lineHeight: 40, textAlign: 'center', borderRadius: 20, backgroundColor: t.surfaceAlt, fontSize: 20, fontWeight: '700', overflow: 'hidden' }}
      >
        {txt}
      </Txt>
    </View>
  );
  return (
    <Row justify="space-between" style={{ paddingVertical: 6 }}>
      <Txt variant="h3" style={{ flex: 1 }}>{label}</Txt>
      <Row gap={14}>
        {btn('−', -1)}
        <Txt variant="h2" style={{ minWidth: 28, textAlign: 'center' }}>{value}</Txt>
        {btn('+', 1)}
      </Row>
    </Row>
  );
}
