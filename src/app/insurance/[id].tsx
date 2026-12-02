import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { InsuranceForm, emptyInsurance, type InsuranceDraft } from '@/features/InsuranceForm';
import { useApp } from '@/store';
import { haptic } from '@/ui/haptics';
import { Screen, useToast } from '@/ui/layout';
import { Button } from '@/ui/primitives';
import { space } from '@/ui/theme';

export default function InsuranceEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const existing = useApp((s) => s.insurance.find((h) => h.id === id));
  const upsert = useApp((s) => s.upsert);
  const remove = useApp((s) => s.remove);
  const toast = useToast();
  const [draft, setDraft] = useState<InsuranceDraft>(existing ? { ...existing } : emptyInsurance());
  return (
    <Screen title={existing ? 'Edit policy' : 'Add insurance'} back>
      <InsuranceForm draft={draft} onChange={setDraft} />
      <View style={{ gap: space.sm, marginTop: space.xl }}>
        <Button title="Save" onPress={async () => { await upsert('insurance', draft); haptic.success(); router.back(); }} />
        {existing ? <Button title="Delete" kind="ghost" onPress={async () => { await remove('insurance', existing.id); toast('Policy deleted', { label: 'Undo', onPress: () => upsert('insurance', { ...existing, deletedAt: null }) }); router.back(); }} /> : null}
      </View>
    </Screen>
  );
}
