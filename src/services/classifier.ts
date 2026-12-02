/**
 * Category pipeline: user merchant rules → keyword dictionary → on-device LiteRT model (NPU → GPU → CPU).
 * The native model is consulted only when the keyword layer is unsure, so most spends never leave JS.
 */
import { CATEGORY_MAP } from '@/engine/budget';
import { categorizeKeyword, type CategoryGuess } from '@/engine/spendParse/categorize';
import type { MerchantRule } from '@/engine/types';
import { spendCapture } from '@/native/spendCapture';

export async function classify(text: string, rules: MerchantRule[], opts: { mode?: string; direction?: string } = {}): Promise<CategoryGuess> {
  const kw = categorizeKeyword(text, rules, opts);
  if (kw.confidence >= 0.8) return kw;
  const native = spendCapture();
  if (!native) return kw;
  try {
    const r = await native.classify(text);
    if (r && r.confidence > kw.confidence && CATEGORY_MAP[r.label]) {
      return { category: r.label, bucket: CATEGORY_MAP[r.label].bucket, confidence: r.confidence, engine: r.accelerator };
    }
  } catch {
    // model missing or delegate failure → keyword result
  }
  return kw;
}

const LLM_PROMPT = (sms: string) => `Extract the payment from this Indian bank/UPI message. Reply with ONLY minified JSON {"amount":number,"type":"debit"|"credit","merchant":string,"category":one of [${Object.keys(CATEGORY_MAP).join(',')}]} or {"none":true} if it is not a completed payment.\nMessage: """${sms.slice(0, 600)}"""`;

/** Optional on-device LLM fallback for messages the rule parser could not read. */
export async function llmExtract(body: string): Promise<{ amount: number; type: 'debit' | 'credit'; merchant?: string; category?: string } | null> {
  const native = spendCapture();
  if (!native) return null;
  try {
    const raw = await native.llmExtract(LLM_PROMPT(body));
    if (!raw) return null;
    const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    if (json.none || !(json.amount > 0) || (json.type !== 'debit' && json.type !== 'credit')) return null;
    return json;
  } catch {
    return null;
  }
}
