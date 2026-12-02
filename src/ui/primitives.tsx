import { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, LinearTransition } from 'react-native-reanimated';

import { font, radius, space, useTheme } from './theme';
import { haptic } from './haptics';

type Variant = keyof typeof font;

export function Txt({ variant = 'body', dim, faint, color, style, ...rest }: TextProps & { variant?: Variant; dim?: boolean; faint?: boolean; color?: string }) {
  const t = useTheme();
  return <Text {...rest} style={[font[variant] as TextStyle, { color: color ?? (faint ? t.textFaint : dim ? t.textDim : t.text) }, style]} />;
}

export function Card({ children, style, padded = true, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean; onPress?: () => void }) {
  const t = useTheme();
  const body = (
    <View style={[{ backgroundColor: t.surface, borderRadius: radius.lg, padding: padded ? space.lg : 0, borderWidth: StyleSheet.hairlineWidth, borderColor: t.border, shadowColor: t.shadow, shadowOpacity: 1, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 }, style]}>
      {children}
    </View>
  );
  if (!onPress) return body;
  return <Pressy onPress={onPress}>{body}</Pressy>;
}

export function Row({ children, style, gap = space.sm, align = 'center', justify }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number; align?: ViewStyle['alignItems']; justify?: ViewStyle['justifyContent'] }) {
  return <View style={[{ flexDirection: 'row', alignItems: align, gap, justifyContent: justify }, style]}>{children}</View>;
}

export function Col({ children, style, gap = space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

export function Spacer({ h = space.md, w }: { h?: number; w?: number }) {
  return <View style={{ height: h, width: w }} />;
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border, marginVertical: space.sm }} />;
}

/** Pressable with spring scale feedback + light haptic. */
export function Pressy({ children, onPress, style, disabled, haptics = true, scaleTo = 0.97, ...rest }: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle>; haptics?: boolean; scaleTo?: number }) {
  const s = useSharedValue(1);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={() => s.set(withSpring(scaleTo, { damping: 20, stiffness: 400 }))}
      onPressOut={() => s.set(withSpring(1, { damping: 14, stiffness: 300 }))}
      onPress={(e) => {
        if (haptics) haptic.tap();
        onPress?.(e);
      }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View style={[st, style]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, style, small }: { title: string; onPress?: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: string; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.primary : kind === 'danger' ? t.critical : kind === 'secondary' ? t.primarySoft : 'transparent';
  const fg = kind === 'primary' ? t.primaryText : kind === 'danger' ? '#fff' : t.primary;
  return (
    <Pressy onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityLabel={title}>
      <View style={[{ backgroundColor: bg, borderRadius: radius.pill, paddingVertical: small ? 8 : 14, paddingHorizontal: small ? 14 : 20, minHeight: small ? 36 : 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, style]}>
        {loading ? <ActivityIndicator color={fg} /> : icon ? <Text style={{ fontSize: small ? 14 : 16 }}>{icon}</Text> : null}
        <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 14 : 16 }}>{title}</Text>
      </View>
    </Pressy>
  );
}

export function Chip({ label, selected, onPress, icon, style }: { label: string; selected?: boolean; onPress?: () => void; icon?: string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <Pressy onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} scaleTo={0.94}>
      <Animated.View layout={LinearTransition.springify()} style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, minHeight: 40, borderRadius: radius.pill, backgroundColor: selected ? t.primary : t.surfaceAlt, borderWidth: 1, borderColor: selected ? t.primary : t.border }, style]}>
        {icon ? <Text style={{ fontSize: 15 }}>{icon}</Text> : null}
        <Text style={{ color: selected ? t.primaryText : t.text, fontWeight: '600', fontSize: 14 }}>{label}</Text>
      </Animated.View>
    </Pressy>
  );
}

export function ChipGroup<T extends string>({ options, value, onChange, multi }: { options: { value: T; label: string; icon?: string }[]; value: T | T[]; onChange: (v: T) => void; multi?: boolean }) {
  const isSel = (v: T) => (multi ? (value as T[]).includes(v) : value === v);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} icon={o.icon} selected={isSel(o.value)} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

/** Segmented control with a sliding thumb. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const w = useSharedValue(0);
  const x = useSharedValue(0);
  const thumb = useAnimatedStyle(() => ({ width: w.value, transform: [{ translateX: withTiming(x.value, { duration: 220 }) }] }));
  return (
    <View
      style={{ flexDirection: 'row', backgroundColor: t.surfaceAlt, borderRadius: radius.pill, padding: 4 }}
      onLayout={(e) => {
        const seg = (e.nativeEvent.layout.width - 8) / options.length;
        w.set(seg);
        x.set(seg * idx);
      }}
    >
      <Animated.View style={[{ position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: radius.pill, backgroundColor: t.surface, shadowColor: t.shadow, shadowOpacity: 1, shadowRadius: 6, elevation: 2 }, thumb]} />
      {options.map((o, i) => (
        <Pressable
          key={o.value}
          accessibilityRole="button"
          accessibilityState={{ selected: i === idx }}
          onPress={() => {
            haptic.tap();
            x.set(w.get() * i);
            onChange(o.value);
          }}
          style={{ flex: 1, paddingVertical: 9, alignItems: 'center', minHeight: 38, justifyContent: 'center' }}
        >
          <Text style={{ color: i === idx ? t.text : t.textDim, fontWeight: i === idx ? '700' : '500', fontSize: 14 }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Toggle({ value, onChange, label, detail }: { value: boolean; onChange: (v: boolean) => void; label: string; detail?: string }) {
  const t = useTheme();
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: withSpring(value ? 20 : 0, { damping: 15 }) }] }));
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={() => { haptic.tap(); onChange(!value); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <View style={{ flex: 1 }}>
        <Txt variant="h3">{label}</Txt>
        {detail ? <Txt variant="small" dim>{detail}</Txt> : null}
      </View>
      <View style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: value ? t.primary : t.surfacePressed, padding: 3 }}>
        <Animated.View style={[{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' }, st]} />
      </View>
    </Pressable>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'good' | 'warning' | 'critical' | 'primary' }) {
  const t = useTheme();
  const map = { neutral: [t.surfaceAlt, t.textDim], good: ['rgba(10,172,35,0.14)', t.goodText], warning: ['rgba(251,179,21,0.18)', t.scheme === 'light' ? '#8A5A00' : t.warning], critical: ['rgba(220,60,61,0.14)', t.criticalText], primary: [t.primarySoft, t.primary] } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function IconCircle({ icon, color, size = 40 }: { icon: string; color?: string; size?: number }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.45 }}>{icon}</Text>
    </View>
  );
}
