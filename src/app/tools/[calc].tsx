import { useLocalSearchParams } from 'expo-router';

import { CALCS } from '@/features/calcList';
import * as C from '@/features/calculators';
import { EmptyState, Screen } from '@/ui/layout';

const MAP: Record<string, () => React.ReactElement> = {
  sip: () => <C.SipCalc />,
  stepup: () => <C.SipCalc stepUpDefault={10} />,
  lumpsum: () => <C.LumpsumCalc />,
  goal: () => <C.GoalCalc />,
  swp: () => <C.SwpCalc />,
  cagr: () => <C.CagrCalc />,
  loan: () => <C.LoanCalc kind="home" />,
  car: () => <C.LoanCalc kind="car" />,
  personal: () => <C.LoanCalc kind="personal" />,
  compare: () => <C.CompareLoans />,
  rentbuy: () => <C.RentVsBuyCalc />,
  gold: () => <C.GoldSchemeCalc />,
  chit: () => <C.ChitCalc />,
  nps: () => <C.NpsCalc />,
  ppf: () => <C.PpfCalc />,
  ssy: () => <C.SsyCalc />,
  epf: () => <C.EpfCalc />,
  fd: () => <C.FdCalc />,
  rd: () => <C.RdCalc />,
  retirement: () => <C.RetirementCalc />,
  emergency: () => <C.EmergencyCalc />,
  tax: () => <C.TaxCalc />,
  inflation: () => <C.InflationCalc />,
};

export default function CalculatorScreen() {
  const { calc } = useLocalSearchParams<{ calc: string }>();
  const meta = CALCS.flatMap((g) => g.items).find((i) => i.id === calc);
  const render = MAP[calc ?? ''];
  return (
    <Screen title={meta ? `${meta.icon} ${meta.title}` : 'Calculator'} subtitle={meta?.sub} back>
      {render ? render() : <EmptyState icon="🧮" title="Not found" detail="This calculator does not exist." />}
    </Screen>
  );
}
