/**
 * Tier-0 categoriser: user rules → keyword dictionary. Runs everywhere (JS).
 * The native LiteRT classifier (NPU/GPU/CPU) is consulted by src/services/classifier.ts when keyword confidence is low.
 */
import type { Bucket, MerchantRule } from '../types';
import { CATEGORY_MAP } from '../budget';

const KEYWORDS: [string, RegExp][] = [
  ['food_delivery', /\b(swiggy|zomato|eatsure|faasos|box8|dominos|domino's|pizza hut|kfc|mcdonald|burger king|behrouz)\b/i],
  ['groceries', /\b(bigbasket|big basket|blinkit|grofers|zepto|instamart|dmart|d-mart|avenue supermarts|jiomart|more retail|reliance fresh|spencer|ratnadeep|nature'?s basket|kirana|provision|supermarket|vegetable|milk|dairy|country delight|milkbasket|licious|freshtohome)\b/i],
  ['shopping', /\b(amazon|flipkart|myntra|ajio|meesho|nykaa|tata cliq|croma|reliance digital|decathlon|lifestyle|westside|pantaloons|max fashion|zudio|ikea|pepperfry|lenskart|firstcry|snapdeal)\b/i],
  ['subscriptions', /\b(netflix|hotstar|disney|prime video|amazon prime|spotify|youtube|jiocinema|jiohotstar|sonyliv|zee5|apple\.com|apple services|google play|icloud|chatgpt|openai|linkedin premium|audible|gaana|wynk)\b/i],
  ['entertainment', /\b(bookmyshow|pvr|inox|cinepolis|paytm movies|district|gaming|steam|playstation|dream11|mpl)\b/i],
  ['transport', /\b(uber|ola|rapido|namma yatri|blusmart|metro|bmtc|best bus|ksrtc|tsrtc|fastag|toll|parking|yulu|bounce)\b/i],
  ['travel', /\b(irctc|makemytrip|mmt|goibibo|cleartrip|yatra|easemytrip|ixigo|redbus|abhibus|indigo|air india|akasa|spicejet|vistara|oyo|airbnb|booking\.com|agoda|treebo|fabhotels)\b/i],
  ['fuel', /\b(petrol|diesel|fuel|hpcl|hp pay|indian ?oil|iocl|bpcl|bharat petroleum|shell|nayara|reliance bp|jio-bp)\b/i],
  ['mobile', /\b(airtel|jio|vodafone|vi\b|bsnl|act fibernet|hathway|tata play|dish tv|sun direct|recharge|broadband|postpaid|prepaid)\b/i],
  ['utilities', /\b(electricity|bescom|tneb|tangedco|msedcl|mahadiscom|bses|tata power|adani electricity|cesc|kseb|uppcl|pspcl|water bill|bwssb|piped gas|mgl|igl|indane|hp gas|bharat gas|cylinder|gas bill)\b/i],
  ['medical', /\b(apollo|pharmeasy|1mg|tata 1mg|netmeds|medplus|hospital|clinic|diagnostic|lab|thyrocare|practo|pharmacy|chemist|medical)\b/i],
  ['insurance', /\b(lic\b|insurance|policybazaar|hdfc ergo|icici lombard|star health|care health|niva bupa|max life|tata aia|hdfc life|sbi life|acko|digit insurance|premium)\b/i],
  ['education', /\b(school|college|university|tuition|fees|byju|unacademy|vedantu|coursera|udemy|physics wallah|upgrad|exam)\b/i],
  ['investment', /\b(zerodha|groww|upstox|angel one|kuvera|paytm money|coin|mutual fund|mf\b|sip\b|bse star|nse clearing|indian clearing|iccl|cams|kfintech|nps|ppf|sukanya|smallcase|et money|indmoney)\b/i],
  ['emi', /\b(emi|loan|bajaj finance|bajaj finserv|home credit|hdb financial|tata capital|capital first|idfc first loan|kreditbee|moneyview|navi loan|lazypay|simpl|zestmoney|nach)\b/i],
  ['chit', /\b(chit|chits|shriram chits|margadarsi|kapil chits|sreegokulam)\b/i],
  ['gold_scheme', /\b(tanishq|kalyan jewel|malabar gold|joyalukkas|grt jewel|lalithaa|png jewel|senco|caratlane|bhima|khazana|thangamayil|gold scheme|swarna)\b/i],
  ['dining', /\b(restaurant|cafe|café|coffee|starbucks|chai|tea|bakery|hotel|dhaba|bar|pub|brewery|biryani|sweets|haldiram|barbeque nation|third wave|ccd|cafe coffee day|juice|canteen|mess)\b/i],
  ['personal_care', /\b(salon|spa|parlour|parlor|urban company|naturals|lakme|gym|cult\.fit|cultfit|fitness)\b/i],
  ['rent', /\b(rent|nobroker|nestaway|housing\.com|landlord|pg\b|hostel|maintenance)\b/i],
  ['household', /\b(maid|cook|driver salary|laundry|dry clean|plumber|electrician|urbanclap)\b/i],
  ['gifts', /\b(gift|igp|fnp|ferns n petals|archies|wedding|donation|temple|church|mosque|gurudwara|charity)\b/i],
  ['gadgets', /\b(apple store|samsung|oneplus|xiaomi|mi store|vivo|oppo|realme|boat|noise)\b/i],
];

export interface CategoryGuess {
  category: string;
  bucket: Bucket;
  confidence: number;
  engine: 'rule' | 'keyword' | 'npu' | 'gpu' | 'cpu' | 'llm' | 'default';
}

export function normalizeMerchantKey(m: string): string {
  return m
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(upi|pvt|ltd|india|payment|payments|store|online)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function categorizeKeyword(text: string, rules: MerchantRule[] = [], opts: { mode?: string; direction?: string } = {}): CategoryGuess {
  const key = normalizeMerchantKey(text);
  for (const r of rules) {
    if (!r.deletedAt && r.pattern && key.includes(r.pattern)) return { category: r.category, bucket: r.bucket, confidence: 0.98, engine: 'rule' };
  }
  for (const [cat, re] of KEYWORDS) {
    if (re.test(text)) return { category: cat, bucket: CATEGORY_MAP[cat].bucket, confidence: 0.85, engine: 'keyword' };
  }
  if (opts.mode === 'auto_debit') return { category: 'emi', bucket: 'need', confidence: 0.5, engine: 'keyword' };
  if (opts.mode === 'cash') return { category: 'other', bucket: 'want', confidence: 0.3, engine: 'default' };
  // A person's name via UPI with no business keywords → likely P2P
  if (/^[a-z]+( [a-z]+){0,2}$/.test(key) && key.length < 25) return { category: 'other', bucket: 'want', confidence: 0.35, engine: 'default' };
  return { category: 'other', bucket: 'want', confidence: 0.2, engine: 'default' };
}
