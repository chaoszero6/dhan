import { View } from 'react-native';

import { DEFAULT_RATES, RATE_LABELS, type RateTable } from '@/engine/rates';
import { useApp } from '@/store';
import { NumberField } from '@/ui/inputs';
import { Screen, useToast } from '@/ui/layout';
import { Button, Card, Txt } from '@/ui/primitives';
import { space } from '@/ui/theme';

export default function Rates() {
  const rates = useApp((s) => s.rates);
  const setRates = useApp((s) => s.setRates);
  const toast = useToast();
  const keys = Object.keys(RATE_LABELS) as (keyof typeof RATE_LABELS)[];
  return (
    <Screen title="Rates" subtitle={`Defaults as of ${DEFAULT_RATES.asOf} · edit any`} back>
      <Card style={{ marginBottom: space.lg }}>
        <Txt variant="small" dim>Small-savings rates (PPF, SSY, SCSS…) are revised by the government every quarter. Return assumptions for equity, gold etc. are long-term averages, not promises.</Txt>
      </Card>
      <View style={{ gap: space.md }}>
        {keys.map((k) => (
          <NumberField key={k} label={RATE_LABELS[k]} value={rates[k] as number} suffix="%" onChange={(v) => setRates({ [k]: v } as Partial<RateTable>)} hint={rates[k] !== DEFAULT_RATES[k] ? `Default ${DEFAULT_RATES[k]}%` : undefined} />
        ))}
      </View>
      <Button
        title="Reset to defaults"
        kind="ghost"
        style={{ marginTop: space.xl }}
        onPress={async () => {
          await setRates({ ...DEFAULT_RATES });
          toast('Rates reset');
        }}
      />
    </Screen>
  );
}
