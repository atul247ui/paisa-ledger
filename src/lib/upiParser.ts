import { format, isValid, parse } from 'date-fns';
import type { ParsedUpiEntry, PaymentMethod, Transaction, TransactionType } from '@/src/types';
import { getTodayStr, sanitizeTags } from '@/src/lib/format';

const CUSTOM_RULES_STORAGE_KEY = 'paisaledger_upi_category_rules_v1';

export interface CustomCategoryRule {
  keyword: string;
  category: string;
  type?: TransactionType;
}

export function loadCustomCategoryRules(): CustomCategoryRule[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r) => r && typeof r.keyword === 'string' && typeof r.category === 'string')
      .map((r) => ({
        keyword: r.keyword.trim().toLowerCase().slice(0, 40),
        category: r.category.trim().slice(0, 40),
        type: r.type === 'income' || r.type === 'expense' ? r.type : undefined,
      }))
      .filter((r) => r.keyword.length >= 2)
      .slice(0, 50);
  } catch {
    return [];
  }
}

export function saveCustomCategoryRule(rule: CustomCategoryRule): CustomCategoryRule[] {
  const kw = rule.keyword.trim().toLowerCase().slice(0, 40);
  const cat = rule.category.trim().slice(0, 40);
  if (kw.length < 2 || !cat) return loadCustomCategoryRules();
  const existing = loadCustomCategoryRules().filter((r) => r.keyword !== kw);
  const next = [{ keyword: kw, category: cat, type: rule.type }, ...existing].slice(0, 50);
  try {
    window.localStorage.setItem(CUSTOM_RULES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota/storage errors
  }
  return next;
}

export function removeCustomCategoryRule(keyword: string): CustomCategoryRule[] {
  const kw = keyword.trim().toLowerCase();
  const next = loadCustomCategoryRules().filter((r) => r.keyword !== kw);
  try {
    window.localStorage.setItem(CUSTOM_RULES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

interface CategoryRule {
  category: string;
  label: string;
  type?: TransactionType;
  isCashback?: boolean;
  tags: string[];
  keywords: RegExp[];
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: 'Cashback & Rewards',
    label: 'Cashback',
    type: 'income',
    isCashback: true,
    tags: ['cashback'],
    keywords: [/\bcashback\b/i, /\breward/i, /\bscratch\s*card/i, /\bcash\s*back\b/i],
  },
  {
    category: 'Refund',
    label: 'Refund',
    type: 'income',
    tags: ['refund'],
    keywords: [/\brefund/i, /\breversal\b/i, /\breturned\b/i],
  },
  {
    category: 'Salary',
    label: 'Salary',
    type: 'income',
    tags: ['salary'],
    keywords: [/\bsalary\b/i, /\bpayroll\b/i, /\bstipend\b/i],
  },
  {
    category: 'Food & Dining',
    label: 'Dining',
    tags: ['food'],
    keywords: [
      /\bswiggy\b/i,
      /\bzomato\b/i,
      /\bdomino/i,
      /\bstarbucks\b/i,
      /\bblue\s*tokai\b/i,
      /\bthird\s*wave\b/i,
      /\bmcdonald/i,
      /\bkfc\b/i,
      /\bburger\s*king\b/i,
      /\bcafe\b/i,
      /\bcoffee\b/i,
      /\bchai\b/i,
      /\brestaurant\b/i,
      /\bbakery\b/i,
      /\bsubway\b/i,
      /\beatfit\b/i,
      /\bdining\b/i,
      /\bpizza\b/i,
      /\bbiryani\b/i,
      /\bhaldiram/i,
      /\bchaayos\b/i,
    ],
  },
  {
    category: 'Groceries',
    label: 'Grocery',
    tags: ['groceries'],
    keywords: [
      /\bblinkit\b/i,
      /\bzepto\b/i,
      /\binstamart\b/i,
      /\bbigbasket\b/i,
      /\bbig\s*basket\b/i,
      /\bdmart\b/i,
      /\bd-mart\b/i,
      /\bjiomart\b/i,
      /\breliance\s*fresh\b/i,
      /\bmore\s*super/i,
      /\bblink\s*commerce\b/i,
      /\bcountry\s*delight\b/i,
      /\bmilk\b/i,
      /\bvegetable/i,
      /\bgrocery\b/i,
      /\bgroceries\b/i,
      /\bsupermarket\b/i,
      /\bkirana\b/i,
      /\bspar\b/i,
    ],
  },
  {
    category: 'Subscriptions',
    label: 'Subscription',
    tags: ['subscription'],
    keywords: [
      /\bnetflix\b/i,
      /\bspotify\b/i,
      /\byoutube\s*premium\b/i,
      /\bamazon\s*prime\b/i,
      /\bhotstar\b/i,
      /\bjiocinema\b/i,
      /\bapple\.com\b/i,
      /\bicloud\b/i,
      /\bgoogle\s*one\b/i,
      /\bopenai\b/i,
      /\bchatgpt\b/i,
      /\bfigma\b/i,
      /\bnotion\b/i,
      /\badobe\b/i,
      /\bautopay\b/i,
      /\bsubscription\b/i,
      /\bmandate\b/i,
      /\bsony\s*liv\b/i,
      /\bzee5\b/i,
    ],
  },
  {
    category: 'Transport',
    label: 'Transit',
    tags: ['commute'],
    keywords: [
      /\buber\b/i,
      /\bola\b/i,
      /\brapido\b/i,
      /\bnamma\s*yatri\b/i,
      /\bmetro\b/i,
      /\bdmrc\b/i,
      /\bbmcl\b/i,
      /\birctc\b/i,
      /\bredbus\b/i,
      /\bfastag\b/i,
      /\btoll\b/i,
      /\bpetrol\b/i,
      /\bfuel\b/i,
      /\bindian\s*oil\b/i,
      /\bhp\s*pay\b/i,
      /\bbharat\s*petroleum\b/i,
      /\bparking\b/i,
      /\bshell\b/i,
      /\bblu\s*smart\b/i,
    ],
  },
  {
    category: 'Utilities & Bills',
    label: 'Bill / Recharge',
    tags: ['bills'],
    keywords: [
      /\bjio\b/i,
      /\bairtel\b/i,
      /\bvi\s*(prepaid|postpaid|recharge)\b/i,
      /\bbsnl\b/i,
      /\bact\s*fibernet\b/i,
      /\bbroadband\b/i,
      /\belectricity\b/i,
      /\bbescom\b/i,
      /\bmsedcl\b/i,
      /\btata\s*power\b/i,
      /\badani\s*electricity\b/i,
      /\bbses\b/i,
      /\bgas\b/i,
      /\bindane\b/i,
      /\bwater\s*bill\b/i,
      /\brecharge\b/i,
      /\bdth\b/i,
      /\bpostpaid\b/i,
      /\bbill\s*pay/i,
      /\btata\s*play\b/i,
    ],
  },
  {
    category: 'Shopping',
    label: 'Retail',
    tags: ['shopping'],
    keywords: [
      /\bamazon\b/i,
      /\bflipkart\b/i,
      /\bmyntra\b/i,
      /\bajio\b/i,
      /\bnykaa\b/i,
      /\bmeesho\b/i,
      /\buniqlo\b/i,
      /\bzara\b/i,
      /\bh&m\b/i,
      /\bcroma\b/i,
      /\bdecathlon\b/i,
      /\bikea\b/i,
      /\blenskart\b/i,
      /\bwestside\b/i,
      /\btata\s*cliq\b/i,
      /\breliance\s*digital\b/i,
    ],
  },
  {
    category: 'Health',
    label: 'Health',
    tags: ['health'],
    keywords: [
      /\bapollo\b/i,
      /\b1mg\b/i,
      /\bpharmeasy\b/i,
      /\bmedplus\b/i,
      /\bcult\.?fit\b/i,
      /\bgym\b/i,
      /\bpharmacy\b/i,
      /\bclinic\b/i,
      /\bhospital\b/i,
      /\bpracto\b/i,
      /\blab\b/i,
      /\bdiagnostic\b/i,
      /\bwellness\b/i,
    ],
  },
  {
    category: 'Rent & Housing',
    label: 'Housing',
    tags: ['housing'],
    keywords: [/\brent\b/i, /\bnobroker\b/i, /\bmygate\b/i, /\bmaintenance\b/i, /\blandlord\b/i, /\bcred\s*rent\b/i],
  },
  {
    category: 'Entertainment',
    label: 'Entertainment',
    tags: ['entertainment'],
    keywords: [
      /\bbookmyshow\b/i,
      /\bpvr\b/i,
      /\binox\b/i,
      /\bcinema\b/i,
      /\bmovie\b/i,
      /\bconcert\b/i,
      /\bsteam\b/i,
      /\bplaystation\b/i,
      /\bdistrict\b/i,
    ],
  },
  {
    category: 'Travel',
    label: 'Travel',
    tags: ['travel'],
    keywords: [
      /\bmakemytrip\b/i,
      /\bgoibibo\b/i,
      /\bindigo\b/i,
      /\bair\s*india\b/i,
      /\bcleartrip\b/i,
      /\bagoda\b/i,
      /\bairbnb\b/i,
      /\bhotel\b/i,
      /\bflight\b/i,
      /\bvistara\b/i,
    ],
  },
  {
    category: 'Education',
    label: 'Education',
    tags: ['learning'],
    keywords: [/\bcoursera\b/i, /\budemy\b/i, /\bbooks?\b/i, /\btuition\b/i, /\bcollege\b/i, /\bschool\b/i],
  },
];

export function autoCategorize(
  merchantOrText: string,
  fallbackType: TransactionType,
  customRules: CustomCategoryRule[] = []
): {
  category: string;
  tags: string[];
  isCashback: boolean;
  confidence: 'high' | 'medium' | 'low';
  matchedReason: string;
} {
  const lower = merchantOrText.toLowerCase();

  // Check user-saved custom rules first
  for (const rule of customRules) {
    if (rule.type && rule.type !== fallbackType) continue;
    if (rule.keyword && lower.includes(rule.keyword)) {
      return {
        category: rule.category,
        tags: ['custom'],
        isCashback: rule.category === 'Cashback & Rewards',
        confidence: 'high',
        matchedReason: `Custom rule "${rule.keyword}"`,
      };
    }
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.type && rule.type !== fallbackType && !rule.isCashback) continue;
    for (const kw of rule.keywords) {
      const m = merchantOrText.match(kw);
      if (m?.[0]) {
        return {
          category: rule.category,
          tags: rule.tags,
          isCashback: Boolean(rule.isCashback),
          confidence: 'high',
          matchedReason: `Matched "${m[0].trim()}"`,
        };
      }
    }
  }

  if (fallbackType === 'income') {
    return {
      category: 'Other Income',
      tags: ['upi'],
      isCashback: false,
      confidence: 'low',
      matchedReason: 'Default credit category',
    };
  }
  return {
    category: 'Other',
    tags: ['upi'],
    isCashback: false,
    confidence: 'low',
    matchedReason: 'No keyword match',
  };
}

export function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/[₹$,\s]/g, '');
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n > 100000000) return null;
  return Math.round(n * 100) / 100;
}

export function parseFlexibleDate(text: string): string | null {
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const d = parse(isoMatch[0], 'yyyy-MM-dd', new Date());
    if (isValid(d)) return format(d, 'yyyy-MM-dd');
  }

  const dmyMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    const d = parse(`${year}-${month}-${day}`, 'yyyy-MM-dd', new Date());
    if (isValid(d)) return format(d, 'yyyy-MM-dd');
  }

  const textDate1 = text.match(
    /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*,?\s*(\d{2,4})\b/i
  );
  if (textDate1) {
    const year = textDate1[3].length === 2 ? `20${textDate1[3]}` : textDate1[3];
    const d = parse(`${textDate1[1]} ${textDate1[2].slice(0, 3)} ${year}`, 'd MMM yyyy', new Date());
    if (isValid(d)) return format(d, 'yyyy-MM-dd');
  }

  const textDate2 = text.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s*(\d{2,4})\b/i
  );
  if (textDate2) {
    const year = textDate2[3].length === 2 ? `20${textDate2[3]}` : textDate2[3];
    const d = parse(`${textDate2[1].slice(0, 3)} ${textDate2[2]} ${year}`, 'MMM d yyyy', new Date());
    if (isValid(d)) return format(d, 'yyyy-MM-dd');
  }

  return null;
}

export function detectChannel(text: string): { method: PaymentMethod; subType: string } {
  const lower = text.toLowerCase();
  if (
    lower.includes('phonepe') ||
    lower.includes('@ybl') ||
    lower.includes('@ibl') ||
    lower.includes('@axl')
  ) {
    if (lower.includes('wallet')) return { method: 'phonepe', subType: 'PhonePe Wallet' };
    if (lower.includes('lite')) return { method: 'phonepe', subType: 'PhonePe Lite' };
    if (lower.includes('credit')) return { method: 'phonepe', subType: 'PhonePe Credit' };
    return { method: 'phonepe', subType: 'PhonePe UPI' };
  }
  if (
    lower.includes('paytm') ||
    lower.includes('@ptaxis') ||
    lower.includes('@ptyes') ||
    lower.includes('@pthdfc')
  ) {
    if (lower.includes('wallet') || lower.includes('paytm balance')) {
      return { method: 'paytm', subType: 'Paytm Wallet' };
    }
    if (lower.includes('postpaid')) return { method: 'paytm', subType: 'Paytm Postpaid' };
    return { method: 'paytm', subType: 'Paytm UPI' };
  }
  if (lower.includes('card') || lower.includes('visa') || lower.includes('mastercard')) {
    return { method: 'card', subType: 'Credit Card' };
  }
  if (lower.includes('neft') || lower.includes('imps')) {
    return { method: 'bank', subType: 'NEFT / IMPS' };
  }
  return { method: 'paytm', subType: 'Paytm UPI' };
}

function extractMerchant(line: string): string {
  const patterns = [
    /(?:paid|sent|transferred|payment\s+of|debited)\s+(?:rs\.?|inr|₹)?\s*[\d,.]+\s+(?:to|for|at)\s+([A-Za-z0-9&.'\- ]{2,45}?)(?:\s+(?:via|using|on|through|from|ref|utr|order|upi|txn|\.|,|\(|$))/i,
    /(?:received|credited)\s+(?:rs\.?|inr|₹)?\s*[\d,.]+\s+(?:from|for|via|by)\s+([A-Za-z0-9&.'\- ]{2,45}?)(?:\s+(?:via|using|on|through|in|to|ref|utr|order|upi|txn|\.|,|\(|$))/i,
    /(?:paid\s+to|sent\s+to|money\s+sent\s+to)\s+([A-Za-z0-9&.'\- ]{2,45}?)(?:\s+(?:rs\.?|inr|₹|via|using|on|through|ref|utr|upi|\.|,|$))/i,
    /(?:to|at)\s+([A-Za-z0-9&.'\- ]{2,40}?)(?:\s+(?:via|using|on|through|ref|utr|order|upi|txn|\.|,|$))/i,
    /(?:from)\s+([A-Za-z0-9&.'\- ]{2,40}?)(?:\s+(?:via|using|on|through|in|ref|utr|order|upi|txn|\.|,|$))/i,
  ];
  for (const p of patterns) {
    const m = line.match(p);
    if (m?.[1]) {
      const cleaned = m[1].replace(/\s+/g, ' ').trim();
      if (cleaned.length >= 2 && !/^(paytm|phonepe|upi|wallet|bank|account|you|your)$/i.test(cleaned)) {
        return cleaned;
      }
    }
  }
  return 'UPI Payment';
}

export function extractRefId(line: string): string {
  const refMatch = line.match(
    /(?:ref(?:\s*no\.?|\s*id)?|utr(?:\s*no\.?)?|order\s*id|txn\s*(?:id|no\.?)?|transaction\s*id|upi\s*ref)[:#\s\-]*([A-Za-z0-9]{6,32})/i
  );
  if (refMatch?.[1]) return refMatch[1].trim();
  const twelveDigit = line.match(/\b(\d{12})\b/);
  if (twelveDigit?.[1]) return twelveDigit[1];
  return '';
}

export function isDuplicateEntry(
  candidate: Pick<ParsedUpiEntry, 'amount' | 'date' | 'referenceId' | 'title'>,
  existing: Transaction[]
): boolean {
  return existing.some((tx) => {
    if (
      candidate.referenceId &&
      tx.referenceId &&
      tx.referenceId.toLowerCase() === candidate.referenceId.toLowerCase()
    ) {
      return true;
    }
    return (
      tx.date === candidate.date &&
      Math.abs(tx.amount - candidate.amount) < 0.01 &&
      tx.title.toLowerCase() === candidate.title.toLowerCase()
    );
  });
}

/**
 * Normalizes multi-line PhonePe/Paytm copied notification blocks into single transaction lines
 * while keeping line-by-line SMS messages intact.
 */
function normalizeAlertBlocks(rawText: string): string[] {
  const lines = rawText
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const grouped: string[] = [];
  for (const line of lines) {
    const hasAmount = /(?:rs\.?|inr|₹)\s*[\d,]+(?:\.\d{1,2})?|[\d,]+(?:\.\d{1,2})?\s*(?:rs\.?|inr|₹)/i.test(line);
    const startsNewBlock = /^(paid|sent|received|credited|debited|payment\s+of|money\s+sent|transfer)/i.test(line);

    if (
      grouped.length > 0 &&
      !startsNewBlock &&
      (!hasAmount || /^(utr|ref|txn|transaction\s*id|order\s*id|debited\s*from|via\s+|on\s+)/i.test(line))
    ) {
      grouped[grouped.length - 1] = `${grouped[grouped.length - 1]} ${line}`;
    } else {
      grouped.push(line);
    }
  }
  return grouped.filter((g) => g.length > 4);
}

export interface ParseResult {
  entries: ParsedUpiEntry[];
  skippedCount: number;
}

export function parseUpiNotificationsDetailed(
  rawText: string,
  existing: Transaction[] = [],
  customRules: CustomCategoryRule[] = []
): ParseResult {
  const blocks = normalizeAlertBlocks(rawText);
  const results: ParsedUpiEntry[] = [];
  const today = getTodayStr();
  let skippedCount = 0;

  blocks.forEach((line, idx) => {
    // Skip explicit failed/declined alerts
    if (/\b(failed|declined|unsuccessful|cancelled)\b/i.test(line)) {
      skippedCount += 1;
      return;
    }

    const amtMatch =
      line.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i) ||
      line.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹)/i);
    if (!amtMatch?.[1]) return;

    const amount = parseAmount(amtMatch[1]);
    if (!amount) return;

    const lower = line.toLowerCase();
    const isIncome = /\b(received|credited|cashback|refund|reward\s+credited|won)\b/i.test(lower);
    const type: TransactionType = isIncome ? 'income' : 'expense';
    const { method, subType } = detectChannel(line);
    const merchant = extractMerchant(line);
    const refId = extractRefId(line);
    const date = parseFlexibleDate(line) || today;
    const cat = autoCategorize(`${merchant} ${line}`, type, customRules);

    const tags = sanitizeTags([
      method,
      ...cat.tags,
      ...(lower.includes('autopay') ? ['autopay'] : []),
    ]);

    const entry: ParsedUpiEntry = {
      tempId: `notif-${idx}-${Date.now()}`,
      selected: true,
      type,
      amount,
      title: merchant.slice(0, 120),
      category: cat.category,
      paymentMethod: method,
      paymentSubType: subType,
      referenceId: refId.slice(0, 64),
      tags,
      date,
      note: 'Imported from UPI alert',
      isCashback: cat.isCashback,
      confidence: cat.confidence,
      matchedReason: cat.matchedReason,
      sourceLine: line.slice(0, 180),
    };
    entry.isDuplicate = isDuplicateEntry(entry, existing);
    if (entry.isDuplicate) entry.selected = false;
    results.push(entry);
  });

  return { entries: results, skippedCount };
}

export function parseUpiNotifications(
  rawText: string,
  existing: Transaction[] = []
): ParsedUpiEntry[] {
  return parseUpiNotificationsDetailed(rawText, existing, loadCustomCategoryRules()).entries;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseUpiCsvDetailed(
  csvText: string,
  existing: Transaction[] = [],
  customRules: CustomCategoryRule[] = []
): ParseResult {
  const rawLines = csvText
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length < 2) return { entries: [], skippedCount: 0 };

  let headerIdx = -1;
  for (let i = 0; i < Math.min(rawLines.length, 8); i += 1) {
    const lower = rawLines[i].toLowerCase();
    if (
      (lower.includes('date') || lower.includes('time')) &&
      (lower.includes('amount') || lower.includes('debit') || lower.includes('credit'))
    ) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) headerIdx = 0;

  const headers = splitCsvLine(rawLines[headerIdx]).map((h) => h.toLowerCase());
  const findCol = (...names: string[]) => headers.findIndex((h) => names.some((n) => h.includes(n)));

  const dateCol = findCol('date', 'time');
  const titleCol = findCol(
    'merchant',
    'source/destination',
    'activity',
    'description',
    'transaction details',
    'particular',
    'narration',
    'title',
    'name'
  );
  const amountCol = findCol('amount');
  const debitCol = findCol('debit', 'paid');
  const creditCol = findCol('credit', 'received');
  const typeCol = findCol('type', 'direction');
  const statusCol = findCol('status');
  const refCol = findCol('utr', 'wallet txn', 'ref', 'order', 'transaction id', 'txn');
  const channelCol = findCol('channel', 'source', 'app', 'method', 'wallet', 'instrument', 'account');

  const today = getTodayStr();
  const entries: ParsedUpiEntry[] = [];
  let skippedCount = 0;

  for (let i = headerIdx + 1; i < rawLines.length; i += 1) {
    const cols = splitCsvLine(rawLines[i]);
    if (cols.length < 2) continue;

    if (statusCol >= 0) {
      const statusVal = (cols[statusCol] || '').toLowerCase();
      if (/(fail|pend|cancel|declin)/.test(statusVal)) {
        skippedCount += 1;
        continue;
      }
    }

    let amount: number | null = null;
    let type: TransactionType = 'expense';

    if (debitCol >= 0 || creditCol >= 0) {
      const debitVal = debitCol >= 0 ? parseAmount(cols[debitCol] || '') : null;
      const creditVal = creditCol >= 0 ? parseAmount(cols[creditCol] || '') : null;
      if (debitVal) {
        amount = debitVal;
        type = 'expense';
      } else if (creditVal) {
        amount = creditVal;
        type = 'income';
      }
    }

    if (!amount && amountCol >= 0) {
      const rawAmt = cols[amountCol] || '';
      const isNeg = rawAmt.trim().startsWith('-');
      const parsed = parseAmount(rawAmt.replace(/^-/, ''));
      if (parsed) {
        amount = parsed;
        type = isNeg ? 'expense' : 'expense';
      }
    }

    if (!amount) continue;

    if (typeCol >= 0) {
      const tVal = (cols[typeCol] || '').toLowerCase();
      if (/(credit|income|received|refund|cashback|\bcr\b)/.test(tVal)) type = 'income';
      else if (/(debit|expense|paid|sent|\bdr\b)/.test(tVal)) type = 'expense';
    }

    const rawTitle = (titleCol >= 0 ? cols[titleCol] : '') || 'UPI Transaction';
    const title =
      rawTitle.replace(/^(paid to|received from|sent to)\s+/i, '').trim().slice(0, 120) ||
      'UPI Transaction';
    const rawDate = dateCol >= 0 ? cols[dateCol] : '';
    const date = parseFlexibleDate(rawDate) || today;
    const refId = (refCol >= 0 ? cols[refCol] : '').slice(0, 64);
    const channelHint = `${channelCol >= 0 ? cols[channelCol] : ''} ${rawTitle} ${rawLines[headerIdx]}`;
    const { method, subType } = detectChannel(channelHint);
    const cat = autoCategorize(`${title} ${rawTitle}`, type, customRules);

    const entry: ParsedUpiEntry = {
      tempId: `csv-${i}-${Date.now()}`,
      selected: true,
      type,
      amount,
      title,
      category: cat.category,
      paymentMethod: method,
      paymentSubType: subType,
      referenceId: refId,
      tags: sanitizeTags([method, ...cat.tags]),
      date,
      note: 'Imported from CSV statement',
      isCashback: cat.isCashback,
      confidence: cat.confidence,
      matchedReason: cat.matchedReason,
      sourceLine: rawLines[i].slice(0, 180),
    };
    entry.isDuplicate = isDuplicateEntry(entry, existing);
    if (entry.isDuplicate) entry.selected = false;
    entries.push(entry);
  }

  return { entries, skippedCount };
}

export function parseUpiCsv(csvText: string, existing: Transaction[] = []): ParsedUpiEntry[] {
  return parseUpiCsvDetailed(csvText, existing, loadCustomCategoryRules()).entries;
}

export const SAMPLE_UPI_NOTIFICATIONS = `Paid Rs.485.00 to Swiggy via Paytm UPI on 18-12-2026. Ref No 435318902114.
Sent ₹1,240 to Blinkit Commerce via PhonePe UPI on 17/12/2026.
UTR 628910445312
Paid Rs.649.00 to Netflix India via PhonePe UPI Autopay on 16-12-2026. Ref 991244551023.
Received Rs.75 cashback from Paytm Wallet reward on 15-12-2026. Ref 778812340011.
Paid ₹310 to Uber India via Paytm UPI on 14 Dec 2026. Ref No 556712349876.
Paid Rs.719 to Jio Prepaid recharge via PhonePe UPI on 12-12-2026. UTR 443322119900.
Payment of Rs.250 to Cafe failed via Paytm UPI on 11-12-2026.`;

export const SAMPLE_CSV_CONTENT = `Date,Activity,Source/Destination,Debit,Credit,Status,Channel,UTR No
2026-12-18,Paid to Zomato,Zomato Order,540,,SUCCESS,Paytm UPI,435312349901
2026-12-17,Paid to Zepto,Zepto Groceries,890,,SUCCESS,PhonePe UPI,628901234567
2026-12-15,Bill Pay,BESCOM Electricity,1840,,SUCCESS,PhonePe UPI,628901112233
2026-12-14,Cashback,Paytm Cashback Reward,,50,SUCCESS,Paytm Wallet,435300998877
2026-12-12,Autopay,Spotify Premium,119,,SUCCESS,Paytm UPI,435300445566
2026-12-11,Paid to Swiggy,Swiggy Order,390,,FAILED,PhonePe UPI,628900887766
2026-12-10,Shopping,Amazon Pay India,2199,,SUCCESS,PhonePe Credit,628900334455`;
