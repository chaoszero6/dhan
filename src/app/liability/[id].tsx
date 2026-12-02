import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { LiabilityForm, emptyLiability, finalizeLiability, type LiabilityDraft } from '@/features/LiabilityForm';
import { useApp } from '@/store';
import { haptic } from '@/ui/haptics';
import { Screen, useToast } from '@/ui/layout';
import { Button } from '@/ui/primitives';
import { space } from '@/ui/theme';

export default function LiabilityEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const existing = useApp((s) => s.liabilities.find((h) => h.id === id));
  const upsert = useApp((s) => s.upsert);
  const remove = useApp((s) => s.remove);
  const toast = useToast();
  const [draft, setDraft] = useState<LiabilityDraft>(existing ? { ...existing } : emptyLiability());
  return (
    <Screen title={existing ? existing.name : 'Add a loan'} back>
      <LiabilityForm draft={draft} onChange={setDraft} />
      <View style={{ gap: space.sm, marginTop: space.xl }}>
        <Button
          title={existing ? 'Save changes' : 'Add loan'}
          onPress={async () => {
            await upsert('liabilities', finalizeLiability(draft));
            haptic.success();
            router.back();
          }}
        />
        {existing ? (
          <Button
            title="Delete"
            kind="ghost"
            onPress={async () => {
              await remove('liabilities', existing.id);
              toast('Loan deleted', { label: 'Undo', onPress: () => upsert('liabilities', { ...existing, deletedAt: null }) });
              router.back();
            }}
          />
        ) : null}
      </View>
    </Screen>
  );
}
