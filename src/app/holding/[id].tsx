import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { HOLDING_LABEL } from '@/engine/allocation';
import type { HoldingType } from '@/engine/types';
import { HoldingForm, TypePicker, emptyHolding, finalizeHolding, type HoldingDraft } from '@/features/HoldingForm';
import { HOLDING_ICON } from '@/features/holdingFields';
import { useApp } from '@/store';
import { Screen, useToast } from '@/ui/layout';
import { haptic } from '@/ui/haptics';
import { Button, Row, Txt } from '@/ui/primitives';
import { space } from '@/ui/theme';

export default function HoldingEditor() {
  const { id, type, monthly } = useLocalSearchParams<{ id: string; type?: HoldingType; monthly?: string }>();
  const existing = useApp((s) => s.holdings.find((h) => h.id === id));
  const upsert = useApp((s) => s.upsert);
  const remove = useApp((s) => s.remove);
  const toast = useToast();
  const [draft, setDraft] = useState<HoldingDraft | null>(() => {
    if (existing) return { ...existing };
    if (!type) return null;
    const d = emptyHolding(type);
    return monthly ? { ...d, meta: { ...d.meta, monthlyAmount: Number(monthly) } } : d;
  });

  const close = () => (router.canGoBack() ? router.back() : router.replace('/portfolio'));
  const save = async () => {
    if (!draft) return;
    try {
      await upsert('holdings', finalizeHolding(draft));
    } catch (e) {
      return toast(`Couldn’t save: ${(e as Error).message}`);
    }
    haptic.success();
    toast(existing ? 'Updated' : `${draft.name} added`);
    close();
  };

  if (!draft)
    return (
      <Screen title="Add to your wealth" subtitle="What would you like to track?" back>
        <TypePicker onPick={(t) => setDraft(emptyHolding(t))} />
      </Screen>
    );

  return (
    <Screen title={existing ? existing.name : `New ${HOLDING_LABEL[draft.type]}`} back>
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
        <Row style={{ marginBottom: space.lg }}>
          <Txt style={{ fontSize: 32 }}>{HOLDING_ICON[draft.type]}</Txt>
          <Txt dim>{HOLDING_LABEL[draft.type]}</Txt>
        </Row>
        <HoldingForm draft={draft} onChange={setDraft} />
        <View style={{ gap: space.sm, marginTop: space.xl }}>
          <Button title={existing ? 'Save changes' : 'Add'} onPress={save} />
          {existing ? (
            <Button
              title="Delete"
              kind="ghost"
              onPress={async () => {
                await remove('holdings', existing.id);
                haptic.warn();
                toast(`${existing.name} deleted`, { label: 'Undo', onPress: () => upsert('holdings', { ...existing, deletedAt: null }) });
                close();
              }}
            />
          ) : null}
        </View>
      </Animated.View>
    </Screen>
  );
}
