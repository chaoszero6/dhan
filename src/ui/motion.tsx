import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { formatINR, formatINRShort } from '@/engine/format';
import { Txt } from './primitives';
import { useTheme } from './theme';

export { haptic } from './haptics';

/** Motion budget: everything a user waits on finishes within ~200 ms. */
export const MOTION = { fast: 120, base: 180, max: 200 } as const;
/** Stagger for list items: 20 ms steps, capped so the last item starts by 80 ms. */
export const stagger = (i: number) => Math.min(Math.max(i, 0), 4) * 20;

/** Staggered fade-up entrance for list/card children. */
export function FadeUp({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.duration(MOTION.base).delay(stagger(index))} style={style}>
      {children}
    </Animated.View>
  );
}

/** Counts up from the previous value to the new one. */
export function useCountUp(value: number, duration: number = MOTION.max): number {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      from.current = value;
      return;
    }
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const e = 1 - Math.pow(1 - t, 3);
      setShown(a + (value - a) * e);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduce]);
  return shown;
}

export function AnimatedAmount({ value, short, style, decimals = 0 }: { value: number; short?: boolean; style?: StyleProp<TextStyle>; decimals?: number }) {
  const v = useCountUp(value);
  return <Txt style={[{ fontVariant: ['tabular-nums'] }, style]}>{short ? formatINRShort(v) : formatINR(v, decimals)}</Txt>;
}

export function AnimatedNumber({ value, format, style }: { value: number; format: (n: number) => string; style?: StyleProp<TextStyle> }) {
  const v = useCountUp(value);
  return <Txt style={[{ fontVariant: ['tabular-nums'] }, style]}>{format(v)}</Txt>;
}

export function Skeleton({ height = 16, width = '100%', style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const o = useSharedValue(0.5);
  useEffect(() => {
    o.set(withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0.5, { duration: 700 })), -1));
  }, [o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height, width, borderRadius: 8, backgroundColor: t.surfaceAlt }, st, style]} />;
}

const CONFETTI_COLORS = ['#257DE0', '#F47230', '#00B894', '#F2A600', '#EE7FAC', '#6A4CE2'];

function Piece({ i, w, h }: { i: number; w: number; h: number }) {
  const y = useSharedValue(-20);
  const r = useSharedValue(0);
  const x0 = (((i * 73) % 100) / 100) * w;
  useEffect(() => {
    y.set(withDelay((i % 6) * 15, withTiming(h + 40, { duration: 700 + (i % 5) * 60, easing: Easing.in(Easing.quad) })));
    r.set(withTiming(360 * (i % 2 ? 2 : -2), { duration: 900 }));
  }, [h, i, r, y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x0 + Math.sin(y.value / 40) * 18 }, { translateY: y.value }, { rotate: `${r.value}deg` }] }));
  return <Animated.View style={[{ position: 'absolute', width: 8, height: 12, borderRadius: 2, backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length] }, st]} />;
}

/** Lightweight confetti burst for milestones. Renders nothing with reduce-motion on. */
export function Confetti({ show, width = 360, height = 640 }: { show: boolean; width?: number; height?: number }) {
  const reduce = useReducedMotion();
  if (!show || reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: 36 }).map((_, i) => (
        <Piece key={i} i={i} w={width} h={height} />
      ))}
    </View>
  );
}

/** Animated progress bar (meter). */
export function Meter({ pct, color, track, height = 8 }: { pct: number; color: string; track?: string; height?: number }) {
  const t = useTheme();
  const w = useSharedValue(0);
  useEffect(() => {
    w.set(withTiming(Math.max(0, Math.min(100, pct)), { duration: MOTION.max, easing: Easing.out(Easing.cubic) }));
  }, [pct, w]);
  const st = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track ?? t.surfaceAlt, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: color }, st]} />
    </View>
  );
}
