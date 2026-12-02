/**
 * Chart kit (react-native-svg + Reanimated). Follows the dataviz rules:
 * thin marks, 2px surface gaps, 2px lines, recessive grid, tap = hover tooltip, legend/table supplied by callers.
 */
import { useEffect, useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { formatINRShort } from '@/engine/format';
import { Row, Txt } from './primitives';
import { useTheme } from './theme';
import { haptic } from './haptics';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

export interface DonutDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

function DonutSeg({ progress, r, c, start, len, color, width, dim }: { progress: SharedValue<number>; r: number; c: number; start: number; len: number; color: string; width: number; dim: boolean }) {
  const ap = useAnimatedProps(() => {
    const shown = Math.max(0, Math.min(len, progress.value * c - start));
    return { strokeDasharray: [shown, c] as unknown as string, strokeDashoffset: -start };
  });
  return <AnimatedCircle cx={0} cy={0} r={r} stroke={color} strokeWidth={width} fill="none" animatedProps={ap} opacity={dim ? 0.3 : 1} strokeLinecap="butt" />;
}

/** Animated donut. Tap a segment (or legend row via `selected`) to focus it. */
export function Donut({ data, size = 200, thickness = 22, selected, onSelect, center }: { data: DonutDatum[]; size?: number; thickness?: number; selected?: string | null; onSelect?: (key: string | null) => void; center?: React.ReactNode }) {
  const t = useTheme();
  const reduce = useReducedMotion();
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = data.length > 1 ? 2 : 0; // 2px surface gap between segments
  const progress = useSharedValue(reduce ? 1 : 0);
  const sig = data.map((d) => `${d.key}:${Math.round(d.value)}`).join('|');
  useEffect(() => {
    if (reduce) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [sig, progress, reduce]);
  const fulls = data.map((d) => (total > 0 ? (d.value / total) * c : 0));
  const segs = data.map((d, i) => ({ ...d, start: fulls.slice(0, i).reduce((a, b) => a + b, 0), len: Math.max(0, fulls[i] - gap) }));
  const onPress = (e: { nativeEvent: { locationX: number; locationY: number } }) => {
    if (!onSelect) return;
    const x = e.nativeEvent.locationX - size / 2;
    const y = e.nativeEvent.locationY - size / 2;
    const dist = Math.sqrt(x * x + y * y);
    if (dist < r - thickness || dist > r + thickness) return onSelect(null);
    let ang = Math.atan2(y, x) + Math.PI / 2;
    if (ang < 0) ang += 2 * Math.PI;
    const pos = (ang / (2 * Math.PI)) * c;
    const hit = segs.find((s) => pos >= s.start && pos <= s.start + s.len + gap);
    haptic.tap();
    onSelect(hit && hit.key !== selected ? hit.key : null);
  };
  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }} onStartShouldSetResponder={() => !!onSelect} onResponderRelease={onPress} accessible accessibilityLabel={`Allocation: ${data.map((d) => `${d.label} ${total ? Math.round((d.value / total) * 100) : 0}%`).join(', ')}`}>
      <Svg width={size} height={size}>
        <G x={size / 2} y={size / 2} rotation={-90}>
          <Circle cx={0} cy={0} r={r} stroke={t.surfaceAlt} strokeWidth={thickness} fill="none" />
          {segs.map((s) => (
            <DonutSeg key={s.key} progress={progress} r={r} c={c} start={s.start} len={s.len} color={s.color} width={selected === s.key ? thickness + 6 : thickness} dim={!!selected && selected !== s.key} />
          ))}
        </G>
      </Svg>
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', padding: thickness + 8 }}>
        {center}
      </View>
    </View>
  );
}

/** Progress ring (meter). Track is a lighter step of the same hue. */
export function Ring({ pct, size = 88, thickness = 9, color, children }: { pct: number; size?: number; thickness?: number; color: string; children?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(reduce ? pct : 0);
  useEffect(() => {
    p.set(reduce ? pct : withDelay(150, withTiming(Math.max(0, Math.min(100, pct)), { duration: 1000, easing: Easing.out(Easing.cubic) })));
  }, [pct, p, reduce]);
  const ap = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value / 100) }));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <G x={size / 2} y={size / 2} rotation={-90}>
          <Circle r={r} stroke={color} strokeOpacity={0.18} strokeWidth={thickness} fill="none" />
          <AnimatedCircle r={r} stroke={color} strokeWidth={thickness} fill="none" strokeDasharray={`${c} ${c}`} strokeLinecap="round" animatedProps={ap} />
        </G>
      </Svg>
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

export interface LineSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
  /** fill a 10% wash under this series */
  area?: boolean;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return m * p;
}

/** Multi-line chart with draw-in animation and tap/drag crosshair tooltip. */
export function LineChart({ series, labels, height = 200, formatY = formatINRShort, formatX }: { series: LineSeries[]; labels: (string | number)[]; height?: number; formatY?: (v: number) => string; formatX?: (l: string | number, i: number) => string }) {
  const t = useTheme();
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const padL = 48;
  const padB = 22;
  const padT = 10;
  const n = Math.max(...series.map((s) => s.values.length), 1);
  const maxV = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const plotW = Math.max(1, w - padL - 8);
  const plotH = height - padB - padT;
  const x = (i: number) => padL + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const y = (v: number) => padT + plotH - (v / maxV) * plotH;
  const paths = useMemo(
    () =>
      series.map((s) => {
        let d = '';
        let len = 0;
        s.values.forEach((v, i) => {
          d += `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
          if (i > 0) len += Math.hypot(x(i) - x(i - 1), y(v) - y(s.values[i - 1]));
        });
        const area = `${d}L${x(s.values.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
        return { d, len: len + 10, area };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, w, maxV, height],
  );
  const draw = useSharedValue(reduce ? 1 : 0);
  const sig = series.map((s) => s.values.map((v) => Math.round(v)).join(',')).join('|') + w;
  useEffect(() => {
    if (reduce || !w) return;
    draw.set(0);
    draw.set(withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [sig, draw, reduce, w]);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxV);
  const pick = (lx: number) => {
    const i = Math.round(((lx - padL) / plotW) * (n - 1));
    const c = Math.max(0, Math.min(n - 1, i));
    if (c !== sel) haptic.tap();
    setSel(c);
  };
  const xLabelEvery = Math.max(1, Math.ceil(n / 6));
  return (
    <View>
      <View
        style={{ height }}
        onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
        onResponderRelease={() => setTimeout(() => setSel(null), 1800)}
        accessible
        accessibilityLabel={`${series.map((s) => `${s.label} ends at ${formatY(s.values[s.values.length - 1] ?? 0)}`).join('; ')}`}
      >
        {w > 0 ? (
          <Svg width={w} height={height}>
            <Defs>
              {series.map((s) => (
                <LinearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={s.color} stopOpacity={0.14} />
                  <Stop offset="1" stopColor={s.color} stopOpacity={0.02} />
                </LinearGradient>
              ))}
            </Defs>
            {ticks.map((v, i) => (
              <Line key={i} x1={padL} x2={w - 8} y1={y(v)} y2={y(v)} stroke={i === 0 ? t.axis : t.grid} strokeWidth={1} />
            ))}
            {series.map((s, si) => (s.area ? <Path key={`a${si}`} d={paths[si].area} fill={`url(#g-${s.key})`} /> : null))}
            {series.map((s, si) => (
              <AnimatedLine key={s.key} d={paths[si].d} len={paths[si].len} color={s.color} progress={draw} />
            ))}
            {sel !== null ? (
              <>
                <Line x1={x(sel)} x2={x(sel)} y1={padT} y2={padT + plotH} stroke={t.axis} strokeWidth={1} />
                {series.map((s) => (s.values[sel] !== undefined ? <Circle key={s.key} cx={x(sel)} cy={y(s.values[sel])} r={5} fill={s.color} stroke={t.surface} strokeWidth={2} /> : null))}
              </>
            ) : (
              series.map((s) => (s.values.length ? <Circle key={s.key} cx={x(s.values.length - 1)} cy={y(s.values[s.values.length - 1])} r={4} fill={s.color} stroke={t.surface} strokeWidth={2} /> : null))
            )}
          </Svg>
        ) : null}
        {/* y ticks */}
        {w > 0
          ? ticks.map((v, i) => (
              <Txt key={i} variant="tiny" faint style={{ position: 'absolute', left: 0, width: padL - 6, textAlign: 'right', top: y(v) - 7, fontVariant: ['tabular-nums'] }}>
                {formatY(v)}
              </Txt>
            ))
          : null}
        {w > 0
          ? labels.map((l, i) =>
              i % xLabelEvery === 0 || i === labels.length - 1 ? (
                <Txt key={i} variant="tiny" faint style={{ position: 'absolute', top: height - 16, left: x(i) - 20, width: 40, textAlign: 'center' }}>
                  {formatX ? formatX(l, i) : String(l)}
                </Txt>
              ) : null,
            )
          : null}
        {sel !== null && w > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: Math.min(Math.max(padL, x(sel) - 80), w - 170), width: 160, backgroundColor: t.surface, borderRadius: 10, padding: 8, borderWidth: 1, borderColor: t.border, shadowColor: t.shadow, shadowOpacity: 1, shadowRadius: 10, elevation: 4 }}>
            <Txt variant="tiny" dim>{formatX ? formatX(labels[sel], sel) : String(labels[sel] ?? sel)}</Txt>
            {series.map((s) => (
              <Row key={s.key} gap={6}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color }} />
                <Txt variant="small" style={{ flex: 1 }} numberOfLines={1}>{s.label}</Txt>
                <Txt variant="small" style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{formatY(s.values[sel] ?? 0)}</Txt>
              </Row>
            ))}
          </View>
        ) : null}
      </View>
      {series.length > 1 ? <Legend items={series.map((s) => ({ label: s.label, color: s.color }))} /> : null}
    </View>
  );
}

function AnimatedLine({ d, len, color, progress }: { d: string; len: number; color: string; progress: SharedValue<number> }) {
  const ap = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - progress.value) }));
  return <AnimatedPath d={d} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={`${len} ${len}`} animatedProps={ap} />;
}

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <Row style={{ flexWrap: 'wrap', marginTop: 8 }} gap={14}>
      {items.map((it) => (
        <Row key={it.label} gap={6}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: it.color }} />
          <Txt variant="small" dim>{it.label}{it.value ? ` · ${it.value}` : ''}</Txt>
        </Row>
      ))}
    </Row>
  );
}

function Bar({ h, color, delay, dim }: { h: number; color: string; delay: number; dim: boolean }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(reduce ? h : 0);
  useEffect(() => {
    v.set(reduce ? h : withDelay(delay, withTiming(h, { duration: 700, easing: Easing.out(Easing.cubic) })));
  }, [h, delay, v, reduce]);
  const st = useAnimatedStyle(() => ({ height: v.value }));
  return <Animated.View style={[{ width: '100%', maxWidth: 24, backgroundColor: color, borderTopLeftRadius: 4, borderTopRightRadius: 4, opacity: dim ? 0.35 : 1 }, st]} />;
}

/** Column chart, one series, tap a column for its value. */
export function ColumnChart({ values, labels, color, height = 160, format = formatINRShort, highlightLast = true, target }: { values: number[]; labels: string[]; color: string; height?: number; format?: (v: number) => string; highlightLast?: boolean; target?: number }) {
  const t = useTheme();
  const [sel, setSel] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...values, target ?? 0));
  const plotH = height - 24;
  return (
    <View style={{ height }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1, borderBottomColor: t.axis }}>
        {target ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: (target / max) * plotH, borderTopWidth: 1, borderColor: t.textFaint }} /> : null}
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }} onStartShouldSetResponder={() => true} onResponderRelease={() => { haptic.tap(); setSel(sel === i ? null : i); }} accessible accessibilityLabel={`${labels[i]}: ${format(v)}`}>
            {sel === i || (sel === null && highlightLast && i === values.length - 1) ? (
              <Txt variant="tiny" style={{ marginBottom: 3, fontVariant: ['tabular-nums'] }} numberOfLines={1}>{format(v)}</Txt>
            ) : null}
            <Bar h={(v / max) * (plotH - 16)} color={color} delay={i * 40} dim={sel !== null && sel !== i} />
          </View>
        ))}
      </View>
      <Row gap={2} style={{ height: 22 }}>
        {labels.map((l, i) => (
          <Txt key={i} variant="tiny" faint style={{ flex: 1, textAlign: 'center' }} numberOfLines={1}>{l}</Txt>
        ))}
      </Row>
    </View>
  );
}

/** Segmented bar for parts of a whole (e.g. needs / wants / savings), 2px gaps, labels below. */
export function SegmentBar({ parts, height = 14 }: { parts: { label: string; value: number; color: string }[]; height?: number }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
  return (
    <View>
      <View style={{ flexDirection: 'row', height, gap: 2, borderRadius: 4, overflow: 'hidden' }}>
        {parts.map((p) => (p.value > 0 ? <GrowSeg key={p.label} flex={p.value / total} color={p.color} /> : null))}
      </View>
      <Legend items={parts.map((p) => ({ label: p.label, color: p.color, value: `${Math.round((p.value / total) * 100)}%` }))} />
    </View>
  );
}

function GrowSeg({ flex, color }: { flex: number; color: string }) {
  const reduce = useReducedMotion();
  const f = useSharedValue(reduce ? flex : 0.0001);
  useEffect(() => {
    f.set(reduce ? flex : withTiming(flex, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [flex, f, reduce]);
  const st = useAnimatedStyle(() => ({ flex: f.value }));
  return <Animated.View style={[{ backgroundColor: color }, st]} />;
}

/** Horizontal bars for category breakdowns. */
export function BarList({ items, format = formatINRShort, color }: { items: { key: string; label: string; value: number; icon?: string; sub?: string }[]; format?: (v: number) => string; color: string }) {
  const t = useTheme();
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <View style={{ gap: 12 }}>
      {items.map((it, i) => (
        <View key={it.key} style={{ gap: 5 }}>
          <Row justify="space-between">
            <Row gap={8} style={{ flex: 1 }}>
              {it.icon ? <Txt>{it.icon}</Txt> : null}
              <Txt variant="small" numberOfLines={1} style={{ flex: 1 }}>{it.label}</Txt>
            </Row>
            <Txt variant="small" style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{format(it.value)}</Txt>
          </Row>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: t.surfaceAlt, overflow: 'hidden', flexDirection: 'row' }}>
            <GrowSeg flex={it.value / max} color={color} />
            <View style={{ flex: Math.max(0.0001, 1 - it.value / max) }} />
          </View>
          {it.sub ? <Txt variant="tiny" faint>{it.sub}</Txt> : null}
          {i === -1 ? null : null}
        </View>
      ))}
    </View>
  );
}

/** Tiny trend line in the de-emphasis hue with the latest point in accent. */
export function Sparkline({ values, width = 90, height = 30, color }: { values: number[]; width?: number; height?: number; color: string }) {
  const t = useTheme();
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - 6) + 3, height - 3 - ((v - min) / span) * (height - 6)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  const last = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={t.textFaint} strokeWidth={2} fill="none" strokeLinejoin="round" />
      <Circle cx={last[0]} cy={last[1]} r={4} fill={color} stroke={t.surface} strokeWidth={2} />
    </Svg>
  );
}
