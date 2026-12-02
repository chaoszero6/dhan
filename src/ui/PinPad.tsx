import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { haptic } from './haptics';
import { Txt } from './primitives';
import { useTheme } from './theme';

/** Numeric PIN pad with animated dots and shake on error. */
export function PinPad({ length = 6, onComplete, error, busy, extraKey, title, subtitle }: { length?: number; onComplete: (pin: string) => void; error?: string | null; busy?: boolean; extraKey?: { label: string; onPress: () => void }; title: string; subtitle?: string }) {
  const t = useTheme();
  const [pin, setPin] = useState('');
  const shake = useSharedValue(0);
  const [seenError, setSeenError] = useState(error);
  if (error !== seenError) {
    setSeenError(error);
    if (error) setPin('');
  }
  useEffect(() => {
    if (error) {
      haptic.warn();
      shake.set(withSequence(withTiming(-10, { duration: 50 }), withTiming(10, { duration: 50 }), withTiming(-8, { duration: 50 }), withTiming(8, { duration: 50 }), withTiming(0, { duration: 50 })));
    }
  }, [error, shake]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const press = (d: string) => {
    if (busy) return;
    haptic.tap();
    const next = (pin + d).slice(0, length);
    setPin(next);
    if (next.length === length) setTimeout(() => onComplete(next), 120);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', extraKey ? 'x' : '', '0', '<'];
  return (
    <View style={{ alignItems: 'center', gap: 24 }}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Txt variant="h2">{title}</Txt>
        {subtitle ? <Txt dim style={{ textAlign: 'center' }}>{subtitle}</Txt> : null}
      </View>
      <Animated.View style={[{ flexDirection: 'row', gap: 14 }, st]}>
        {Array.from({ length }).map((_, i) => (
          <Dot key={i} filled={i < pin.length} color={error ? t.critical : t.primary} border={t.textFaint} />
        ))}
      </Animated.View>
      <Txt variant="small" color={t.criticalText} style={{ minHeight: 18 }}>{busy ? 'Checking…' : error ?? ''}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 270, justifyContent: 'center', gap: 18 }}>
        {keys.map((k, i) =>
          k === '' ? (
            <View key={i} style={{ width: 72, height: 72 }} />
          ) : (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={k === '<' ? 'Delete' : k === 'x' ? extraKey?.label : k}
              onPress={() => (k === '<' ? setPin(pin.slice(0, -1)) : k === 'x' ? extraKey?.onPress() : press(k))}
              style={({ pressed }) => ({ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.surfacePressed : k === '<' || k === 'x' ? 'transparent' : t.surfaceAlt })}
            >
              <Text style={{ fontSize: k === 'x' ? 26 : 26, fontWeight: '600', color: t.text }}>{k === '<' ? '⌫' : k === 'x' ? extraKey?.label : k}</Text>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

function Dot({ filled, color, border }: { filled: boolean; color: string; border: string }) {
  const st = useAnimatedStyle(() => ({ transform: [{ scale: withSpring(filled ? 1.15 : 1, { damping: 10 }) }], backgroundColor: filled ? color : 'transparent' }));
  return <Animated.View style={[{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: filled ? color : border }, st]} />;
}
