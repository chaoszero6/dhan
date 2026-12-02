import { router } from 'expo-router';
import { View } from 'react-native';

import { CALCS } from '@/features/calcList';
import { Screen, Section } from '@/ui/layout';
import { FadeUp } from '@/ui/motion';
import { Pressy, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

export default function Tools() {
  const t = useTheme();
  let idx = 0;
  return (
    <Screen title="Calculators" subtitle="Drag the sliders — results update instantly">
      {CALCS.map((g) => (
        <Section key={g.group} title={g.group}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            {g.items.map((c) => (
              <FadeUp key={c.id} index={idx++} style={{ width: '47%', flexGrow: 1 }}>
                <Pressy onPress={() => router.push(`/tools/${c.id}`)} accessibilityRole="button" accessibilityLabel={c.title}>
                  <View style={{ backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: t.border, minHeight: 110 }}>
                    <Txt style={{ fontSize: 26 }}>{c.icon}</Txt>
                    <Txt variant="h3" style={{ marginTop: 8 }}>{c.title}</Txt>
                    <Txt variant="small" dim>{c.sub}</Txt>
                  </View>
                </Pressy>
              </FadeUp>
            ))}
          </View>
        </Section>
      ))}
    </Screen>
  );
}
