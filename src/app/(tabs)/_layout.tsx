import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/ui/haptics';
import { Txt } from '@/ui/primitives';
import { radius, useTheme } from '@/ui/theme';

const TABS: Record<string, { label: string; icon: string }> = {
  index: { label: 'Home', icon: '🏠' },
  portfolio: { label: 'Wealth', icon: '💼' },
  spend: { label: 'Spend', icon: '🧾' },
  tools: { label: 'Tools', icon: '🧮' },
  advisor: { label: 'Advisor', icon: '💡' },
};

function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [fabOpen, setFabOpen] = useState(false);
  const [w, setW] = useState(0);
  const count = state.routes.length;
  const slot = w / count;
  const ind = useAnimatedStyle(() => ({ width: Math.max(0, slot - 24), transform: [{ translateX: withTiming(state.index * slot + 12, { duration: 180 }) }] }));
  const fabRot = useAnimatedStyle(() => ({ transform: [{ rotate: withTiming(fabOpen ? '45deg' : '0deg', { duration: 150 }) }] }));
  const quick = [
    { icon: '🧾', label: 'Spend', go: () => router.push('/expense/new') },
    { icon: '💰', label: 'Income', go: () => router.push('/expense/new?kind=income') },
    { icon: '📈', label: 'Investment', go: () => router.push('/holding/new') },
    { icon: '📥', label: 'Review captured', go: () => router.push('/spend/review') },
  ];
  return (
    <>
      {fabOpen ? (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}>
          <Pressable style={{ flex: 1 }} onPress={() => setFabOpen(false)} accessibilityLabel="Close quick add" />
        </Animated.View>
      ) : null}
      {fabOpen ? (
        <View style={{ position: 'absolute', right: 20, bottom: insets.bottom + 140, alignItems: 'flex-end', gap: 12 }}>
          {quick.map((q, i) => (
            <Animated.View key={q.label} entering={ZoomIn.duration(150).delay(i * 20)} exiting={FadeOut.duration(100)}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptic.light();
                  setFabOpen(false);
                  q.go();
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface, paddingVertical: 10, paddingHorizontal: 16, borderRadius: radius.pill, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, elevation: 6 }}
              >
                <Text style={{ fontSize: 18 }}>{q.icon}</Text>
                <Txt variant="h3">{q.label}</Txt>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quick add"
        onPress={() => {
          haptic.light();
          setFabOpen((v) => !v);
        }}
        style={{ position: 'absolute', right: 20, bottom: insets.bottom + 80, width: 56, height: 56, borderRadius: 28, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center', shadowColor: t.primary, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}
      >
        <Animated.Text style={[{ color: t.primaryText, fontSize: 30, fontWeight: '400', marginTop: -2 }, fabRot]}>+</Animated.Text>
      </Pressable>
      <View style={{ paddingBottom: insets.bottom, backgroundColor: t.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }}>
        <View style={{ flexDirection: 'row', height: 62, maxWidth: 720, width: '100%', alignSelf: 'center' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          <Animated.View style={[{ position: 'absolute', top: 0, height: 3, borderRadius: 2, backgroundColor: t.primary }, ind]} />
          {state.routes.map((route, i) => {
            const meta = TABS[route.name] ?? { label: route.name, icon: '•' };
            const focused = state.index === i;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={meta.label}
                onPress={() => {
                  const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !ev.defaultPrevented) {
                    haptic.tap();
                    navigateToTab(route.key);
                  }
                }}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}
              >
                <TabIcon icon={meta.icon} focused={focused} />
                <Text style={{ fontSize: 11, fontWeight: focused ? '700' : '500', color: focused ? t.primary : t.textDim }}>{meta.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </>
  );
}

function TabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  const st = useAnimatedStyle(() => ({ transform: [{ scale: withTiming(focused ? 1.15 : 1, { duration: 150 }) }, { translateY: withTiming(focused ? -1 : 0, { duration: 150 }) }], opacity: withTiming(focused ? 1 : 0.6, { duration: 150 }) }));
  return <Animated.Text style={[{ fontSize: 20 }, st]}>{icon}</Animated.Text>;
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="portfolio" />
      <Tabs.Screen name="spend" />
      <Tabs.Screen name="tools" />
      <Tabs.Screen name="advisor" />
    </Tabs>
  );
}
