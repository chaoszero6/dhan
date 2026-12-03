import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { CATEGORY_MAP } from '@/engine/budget';
import { detectColumns, extractTransactions, merchantFromNarration, parseCsv, type StatementTxn } from '@/engine/csv';
import { formatINR } from '@/engine/format';
import { isDuplicate } from '@/engine/spendParse/parse';
import { classify } from '@/services/classifier';
import { live, useApp } from '@/store';
import { haptic } from '@/ui/haptics';
import { EmptyState, Screen, useToast } from '@/ui/layout';
import { Button, Card, Row, Toggle, Txt } from '@/ui/primitives';
import { space } from '@/ui/theme';

async function readPicked(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (Platform.OS === 'web' && asset.file) return asset.file.text();
  return new File(asset.uri).text();
}

export default function ImportCsv() {
  const toast = useToast();
  const [txns, setTxns] = useState<StatementTxn[] | null>(null);
  const [name, setName] = useState('');
  const [review, setReview] = useState(true);
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', '*/*'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const text = await readPicked(r.assets[0]);
    const rows = parseCsv(text);
    const map = detectColumns(rows);
    if (!map) return toast('Could not find Date / Narration / Amount columns. Export the statement as CSV from net banking.');
    setName(r.assets[0].name);
    setTxns(extractTransactions(rows, map));
  };

  const doImport = async () => {
    if (!txns) return;
    setBusy(true);
    const s = useApp.getState();
    const existing = live(s.expenses);
    const rules = live(s.merchantRules);
    const out = [];
    let dup = 0;
    for (const x of txns.filter((t) => t.direction === 'debit')) {
      if (existing.some((e) => isDuplicate({ amount: e.amount, direction: 'debit', date: e.date }, { amount: x.amount, direction: 'debit', date: x.date }, 60 * 24))) {
        dup++;
        continue;
      }
      const merchant = merchantFromNarration(x.description);
      const g = await classify(`${merchant} ${x.description}`, rules);
      out.push({ date: x.date, amount: x.amount, category: g.category, bucket: CATEGORY_MAP[g.category]?.bucket ?? g.bucket, merchant, source: 'csv' as const, status: review && g.confidence < 0.8 ? ('pending' as const) : ('confirmed' as const), confidence: g.confidence, mode: /upi/i.test(x.description) ? ('upi' as const) : undefined });
    }
    await s.upsertMany('expenses', out);
    haptic.success();
    setBusy(false);
    toast(`Imported ${out.length} spends${dup ? `, skipped ${dup} duplicates` : ''}`);
    router.replace(out.some((o) => o.status === 'pending') ? '/spend/review' : '/spend');
  };

  const debits = txns?.filter((t) => t.direction === 'debit') ?? [];
  return (
    <Screen title="Import statement" subtitle="CSV from your bank’s net banking (HDFC, SBI, ICICI, Axis, Kotak…)" back>
      {!txns ? (
        <EmptyState icon="📄" title="Pick a CSV file" detail="Download the account statement as CSV/Excel-CSV. Everything is read on your phone — nothing is uploaded." action={{ label: 'Choose file', onPress: pick }} />
      ) : (
        <Animated.View entering={FadeIn.duration(180)} style={{ gap: space.md }}>
          <Card>
            <Txt variant="h3">{name}</Txt>
            <Txt dim>{debits.length} spends · {txns.length - debits.length} credits (credits are skipped)</Txt>
            <Txt dim>Total spent {formatINR(debits.reduce((s, t) => s + t.amount, 0))}</Txt>
          </Card>
          <Toggle label="Let me review unsure ones" detail="Low-confidence categories go to the review inbox" value={review} onChange={setReview} />
          <Card>
            {debits.slice(0, 8).map((d, i) => (
              <Row key={i} justify="space-between" style={{ paddingVertical: 5 }}>
                <Txt variant="small" numberOfLines={1} style={{ flex: 1 }}>{merchantFromNarration(d.description)}</Txt>
                <Txt variant="small" style={{ fontWeight: '700' }}>{formatINR(d.amount)}</Txt>
              </Row>
            ))}
            {debits.length > 8 ? <Txt variant="tiny" faint>+ {debits.length - 8} more</Txt> : null}
          </Card>
          <View style={{ gap: space.sm }}>
            <Button title={`Import ${debits.length} spends`} onPress={doImport} loading={busy} />
            <Button title="Choose another file" kind="ghost" onPress={pick} />
          </View>
        </Animated.View>
      )}
    </Screen>
  );
}
