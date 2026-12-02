import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ARTICLES } from '@/features/learn';
import { EmptyState, Screen } from '@/ui/layout';
import { Button, Txt } from '@/ui/primitives';
import { space } from '@/ui/theme';

export default function Article() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = ARTICLES.find((x) => x.id === id);
  if (!a) return <Screen back><EmptyState icon="📚" title="Not found" detail="" /></Screen>;
  return (
    <Screen title={a.title} subtitle={`${a.icon}  ${a.minutes} min read`} back>
      {a.body.map((b, i) => (
        <Animated.View key={i} entering={FadeInDown.delay(i * 70)} style={{ marginBottom: space.lg }}>
          {b.h ? <Txt variant="h3" style={{ marginBottom: 4 }}>{b.h}</Txt> : null}
          <Txt style={{ lineHeight: 23 }}>{b.p}</Txt>
        </Animated.View>
      ))}
      {a.tryTool ? <Button title={a.tryTool.label} onPress={() => router.push(a.tryTool!.route as never)} /> : null}
      <Txt variant="tiny" faint style={{ marginTop: space.xl }}>Educational content, not personalised investment advice. Rates and rules change — verify before acting.</Txt>
    </Screen>
  );
}
