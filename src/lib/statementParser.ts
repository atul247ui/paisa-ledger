import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ParsedUpiEntry, PaymentMethod, Transaction, TransactionType } from '@/src/types';
import { getTodayStr, sanitizeTags } from '@/src/lib/format';
import {
  autoCategorize,
  detectChannel,
  extractRefId,
  isDuplicateEntry,
  loadCustomCategoryRules,
  parseAmount,
  parseFlexibleDate,
  parseUpiNotificationsDetailed,
  type CustomCategoryRule,
} from '@/src/lib/upiParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type StatementFormat =
  | 'Paytm Passbook'
  | 'PhonePe Statement'
  | 'HDFC Bank'
  | 'ICICI Bank'
  | 'SBI'
  | 'Axis Bank'
  | 'Kotak Bank'
  | 'Bank Statement'
  | 'PDF Statement'
  | 'Excel Statement'
  | 'CSV Statement'
  | 'UPI Alerts';

export interface StatementParseResult {
  entries: ParsedUpiEntry[];
  skippedCount: number;
  detectedFormat: StatementFormat;
  pageCount?: number;
  needsPassword?: boolean;
  passwordError?: string;
}

const SKIP_SUMMARY_RE =
  /^(opening balance|closing balance|total|statement summary|brought forward|carried forward|page\s+\d+|generated on|note:|disclaimer)/i;

const FAILED_STATUS_RE = /(fail|pend|cancel|declin|revers(ed)?\s*fail|unsuccessful)/i;

function detectBankOrAppFormat(
  sampleText: string,
  fileExt: string
): StatementFormat {
  const lower = sampleText.toLowerCase();
  if (lower.includes('hdfc bank') || lower.includes('hdfcbank') || (lower.includes('chq./ref.no.') && lower.includes('withdrawal amt'))) {
    return 'HDFC Bank';
  }
  if (lower.includes('icici bank') || (lower.includes('transaction remarks') && lower.includes('withdrawal amount (inr)'))) {
    return 'ICICI Bank';
  }
  if (lower.includes('state bank of india') || lower.includes('wdl tfr') || lower.includes('txn date') && lower.includes('value date') && lower.includes('ref no./cheque no.')) {
    return 'SBI';
  }
  if (lower.includes('axis bank') || lower.includes('tran date') && lower.includes('chqno') && lower.includes('particulars')) {
    return 'Axis Bank';
  }
  if (lower.includes('kotak mahindra') || lower.includes('sl. no.') && lower.includes('chq / ref no')) {
    return 'Kotak Bank';
  }
  if (lower.includes('phonepe') || lower.includes('utr no') && lower.includes('transaction details')) {
    return 'PhonePe Statement';
  }
  if (lower.includes('paytm') || lower.includes('source/destination') || lower.includes('wallet txn id')) {
    return 'Paytm Passbook';
  }
  if (fileExt === 'pdf') return 'PDF Statement';
  if (fileExt === 'xlsx' || fileExt === 'xls') return 'Excel Statement';
  return 'CSV Statement';
}

/**
 * Cleans verbose Indian bank UPI/IMPS/NEFT narration strings into readable merchant names
 * and extracts embedded 12-digit UTR/reference IDs and UPI wallet handles.
 */
export function cleanBankNarration(raw: string): {
  title: string;
  refId: string;
  channelHint: string;
} {
  const original = raw.replace(/\s+/g, ' ').trim();
  let refId = extractRefId(original);
  const lower = original.toLowerCase();

  // Detect wallet app hints inside bank UPI narrations
  let channelHint = '';
  if (/@ybl|@ibl|@axl|phonepe/.test(lower)) channelHint = 'phonepe';
  else if (/@paytm|@ptaxis|@ptyes|@pthdfc|paytm/.test(lower)) channelHint = 'paytm';
  else if (/^upi[\-\/]|[\-\/]upi[\-\/]/i.test(original)) channelHint = 'upi';
  else if (/\b(pos|ecom|card|visa|mastercard|rupay)\b/i.test(lower)) channelHint = 'card';
  else if (/\b(neft|imps|rtgs|ach|ecs|nach)\b/i.test(lower)) channelHint = 'bank';

  // HDFC: UPI-SWIGGY-swiggy@icici-HDFC0001234-435318902114-Order
  if (/^upi-/i.test(original)) {
    const parts = original.split('-').map((p) => p.trim()).filter(Boolean);
    const merchantPart = parts.find(
      (p, idx) =>
        idx > 0 &&
        !p.includes('@') &&
        !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(p) &&
        !/^\d{9,18}$/.test(p) &&
        !/^(okaxis|okicici|okhdfcbank|oksbi|upi|p2m|p2a|dr|cr|pay)$/i.test(p)
    );
    const utrPart = parts.find((p) => /^\d{12}$/.test(p));
    if (utrPart && !refId) refId = utrPart;
    if (merchantPart && merchantPart.length >= 2) {
      return {
        title: titleCaseMerchant(merchantPart),
        refId,
        channelHint,
      };
    }
  }

  // ICICI / SBI / Axis / Kotak slash-delimited UPI narrations
  // e.g. "UPI/DR/435318902114/ZOMATO/HDFC/zomato@ybl/UPI"
  // e.g. "WDL TFR UPI/DR/435318902114/BLINKIT/YESB/blinkit@ptyes/Pay"
  // e.g. "UPI/P2M/435318902114/UBER INDIA/ICIC/..."
  if (/upi\//i.test(original)) {
    const afterUpi = original.slice(original.search(/upi\//i));
    const parts = afterUpi.split('/').map((p) => p.trim()).filter(Boolean);
    const utrPart = parts.find((p) => /^\d{12}$/.test(p));
    if (utrPart && !refId) refId = utrPart;
    const merchantPart = parts.find((p, idx) => {
      if (idx === 0) return false;
      if (/^(dr|cr|p2m|p2a|upi|pay|na|payment|transfer|ok|yes|sent|from|to)$/i.test(p)) return false;
      if (/^\d{8,18}$/.test(p)) return false;
      if (p.includes('@')) return false;
      if (/^[A-Z]{4}$/.test(p)) return false; // short bank codes like HDFC, ICIC, YESB
      if (/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(p)) return false; // IFSC
      return p.length >= 2;
    });
    if (merchantPart) {
      return {
        title: titleCaseMerchant(merchantPart),
        refId,
        channelHint,
      };
    }
  }

  // ACH / NACH / SIP / Mandate debits
  if (/^(ach|nach|ecs)[\-\/\s]/i.test(original)) {
    const cleaned = original
      .replace(/^(ach|nach|ecs)[\-\/\s]+(d|dr|cr|debit|credit)?[\-\/\s]*/i, '')
      .replace(/\d{8,}/g, '')
      .replace(/[\-\/]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 2) {
      return { title: titleCaseMerchant(cleaned.slice(0, 60)), refId, channelHint: 'bank' };
    }
  }

  // POS / Card spends: "POS 4321XXXXXXXX1234 STARBUCKS INDIA"
  if (/^(pos|ecom)\b/i.test(original)) {
    const cleaned = original
      .replace(/^(pos|ecom)\s+/i, '')
      .replace(/\d{4}[xX*]+\d{4}/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 2) {
      return { title: titleCaseMerchant(cleaned.slice(0, 60)), refId, channelHint: 'card' };
    }
  }

  const basic = original
    .replace(/^(paid to|received from|sent to|by transfer|to transfer|wdl tfr|dep tfr)\s*[:\-\/]?\s*/i, '')
    .trim();
  return {
    title: (basic || 'Bank Transaction').slice(0, 120),
    refId,
    channelHint,
  };
}

function titleCaseMerchant(input: string): string {
  const cleaned = input.replace(/[_\s]+/g, ' ').trim();
  if (!cleaned) return 'UPI Payment';
  // Keep mixed-case names as-is; only title-case ALL CAPS or all lowercase
  if (cleaned === cleaned.toUpperCase() || cleaned === cleaned.toLowerCase()) {
    return cleaned
      .toLowerCase()
      .split(' ')
      .map((w) => (w.length <= 2 && /^[a-z]+$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
      .join(' ')
      .slice(0, 80);
  }
  return cleaned.slice(0, 80);
}

function resolveBankOrUpiChannel(
  hintText: string,
  detectedFormat: StatementFormat
): { method: PaymentMethod; subType: string } {
  const lower = hintText.toLowerCase();
  if (
    lower.includes('phonepe') ||
    lower.includes('@ybl') ||
    lower.includes('@ibl') ||
    lower.includes('@axl')
  ) {
    return detectChannel(hintText);
  }
  if (
    lower.includes('paytm') ||
    lower.includes('@ptaxis') ||
    lower.includes('@ptyes') ||
    lower.includes('@pthdfc')
  ) {
    return detectChannel(hintText);
  }
  if (
    lower.includes('credit card') ||
    lower.includes('debit card') ||
    lower.includes('pos ') ||
    lower.includes('ecom ') ||
    lower.includes('visa') ||
    lower.includes('mastercard')
  ) {
    return { method: 'card', subType: lower.includes('debit') ? 'Debit Card' : 'Credit Card' };
  }
  if (
    detectedFormat === 'HDFC Bank' ||
    detectedFormat === 'ICICI Bank' ||
    detectedFormat === 'SBI' ||
    detectedFormat === 'Axis Bank' ||
    detectedFormat === 'Kotak Bank' ||
    detectedFormat === 'Bank Statement'
  ) {
    if (lower.includes('upi')) return { method: 'bank', subType: 'Direct UPI' };
    if (lower.includes('neft') || lower.includes('imps') || lower.includes('rtgs')) {
      return { method: 'bank', subType: 'NEFT / IMPS' };
    }
    return { method: 'bank', subType: 'NetBanking' };
  }
  return detectChannel(hintText);
}

function parseTabularRows(
  rows: string[][],
  detectedFormat: StatementFormat,
  sourceNote: string,
  existing: Transaction[],
  customRules: CustomCategoryRule[]
): { entries: ParsedUpiEntry[]; skippedCount: number; detectedFormat: StatementFormat } {
  const cleanedRows = rows
    .map((r) => r.map((cell) => String(cell ?? '').replace(/\s+/g, ' ').trim()))
    .filter((r) => r.some((cell) => cell.length > 0));

  if (cleanedRows.length < 2) {
    return { entries: [], skippedCount: 0, detectedFormat };
  }

  // Locate header row across the top 30 rows (Indian bank exports often have account summary headers)
  let headerIdx = -1;
  for (let i = 0; i < Math.min(cleanedRows.length, 30); i += 1) {
    const joined = cleanedRows[i].join(' ').toLowerCase();
    const hasDate = /\b(date|txn date|tran date|value date|time)\b/.test(joined);
    const hasAmount =
      /(amount|withdrawal|deposit|debit|credit|\bdr\b|\bcr\b)/.test(joined);
    if (hasDate && hasAmount && cleanedRows[i].filter(Boolean).length >= 3) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) headerIdx = 0;

  const metaSample = cleanedRows
    .slice(0, headerIdx + 2)
    .map((r) => r.join(' '))
    .join(' ');
  const refinedFormat = detectBankOrAppFormat(
    metaSample,
    detectedFormat === 'Excel Statement' ? 'xlsx' : detectedFormat === 'PDF Statement' ? 'pdf' : 'csv'
  );

  const headers = cleanedRows[headerIdx].map((h) => h.toLowerCase());
  const findCol = (...names: string[]) =>
    headers.findIndex((h) => names.some((n) => h.includes(n)));

  const dateCol = findCol('txn date', 'tran date', 'transaction date', 'date', 'time');
  const titleCol = findCol(
    'narration',
    'transaction remarks',
    'transaction details',
    'source/destination',
    'merchant',
    'particular',
    'description',
    'activity',
    'remarks',
    'title',
    'name'
  );
  const amountCol = findCol('transaction amount', 'amount');
  const debitCol = findCol('withdrawal', 'debit', 'paid');
  const creditCol = findCol('deposit', 'credit', 'received');
  const typeCol = findCol('cr/dr', 'dr/cr', 'type', 'direction');
  const statusCol = findCol('status');
  const refCol = findCol('utr', 'chq./ref', 'chq / ref', 'chqno', 'ref no', 'wallet txn', 'reference', 'order id', 'transaction id', 'txn id');
  const channelCol = findCol('channel', 'source', 'app', 'method', 'wallet', 'instrument', 'account');

  const today = getTodayStr();
  const entries: ParsedUpiEntry[] = [];
  let skippedCount = 0;

  for (let i = headerIdx + 1; i < cleanedRows.length; i += 1) {
    const cols = cleanedRows[i];
    if (cols.length < 2) continue;

    const rowJoined = cols.join(' ');
    if (SKIP_SUMMARY_RE.test(rowJoined.trim())) {
      continue;
    }

    if (statusCol >= 0) {
      const statusVal = (cols[statusCol] || '').toLowerCase();
      if (FAILED_STATUS_RE.test(statusVal)) {
        skippedCount += 1;
        continue;
      }
    }

    let amount: number | null = null;
    let type: TransactionType = 'expense';

    // Handle split debit/credit columns (HDFC, ICICI, SBI, Axis, Paytm, PhonePe)
    if (debitCol >= 0 || creditCol >= 0) {
      const debitRaw = debitCol >= 0 ? cols[debitCol] || '' : '';
      const creditRaw = creditCol >= 0 ? cols[creditCol] || '' : '';
      const debitVal = debitRaw && debitRaw !== '-' && debitRaw !== '0' && debitRaw !== '0.00' ? parseAmount(debitRaw) : null;
      const creditVal = creditRaw && creditRaw !== '-' && creditRaw !== '0' && creditRaw !== '0.00' ? parseAmount(creditRaw) : null;
      if (debitVal && debitVal > 0) {
        amount = debitVal;
        type = 'expense';
      } else if (creditVal && creditVal > 0) {
        amount = creditVal;
        type = 'income';
      }
    }

    // Fallback to single Amount column
    if (!amount && amountCol >= 0) {
      const rawAmt = (cols[amountCol] || '').trim();
      const lowerAmt = rawAmt.toLowerCase();
      const isCreditMarker = /\bcr\b|\+$|^\+/.test(lowerAmt);
      const isDebitMarker = /\bdr\b|^-|\-$/.test(lowerAmt);
      const parsed = parseAmount(rawAmt.replace(/(cr|dr|\+|\-)/gi, ''));
      if (parsed) {
        amount = parsed;
        if (isCreditMarker) type = 'income';
        else if (isDebitMarker) type = 'expense';
      }
    }

    if (!amount) continue;

    // Explicit type column (Cr / Dr / Debit / Credit)
    if (typeCol >= 0) {
      const tVal = (cols[typeCol] || '').toLowerCase();
      if (/(credit|income|received|refund|cashback|\bcr\b)/.test(tVal)) type = 'income';
      else if (/(debit|expense|paid|sent|\bdr\b)/.test(tVal)) type = 'expense';
    }

    const rawTitle = (titleCol >= 0 ? cols[titleCol] : '') || 'Transaction';
    const rawDate = dateCol >= 0 ? cols[dateCol] : '';
    const date = parseFlexibleDate(rawDate) || parseFlexibleDate(rowJoined) || today;

    const cleaned = cleanBankNarration(rawTitle);
    const explicitRef = refCol >= 0 ? (cols[refCol] || '').replace(/[^A-Za-z0-9]/g, '') : '';
    const refId = (explicitRef.length >= 6 ? explicitRef : cleaned.refId).slice(0, 64);

    const channelHint = `${channelCol >= 0 ? cols[channelCol] : ''} ${rawTitle} ${cleaned.channelHint}`;
    const { method, subType } = resolveBankOrUpiChannel(channelHint, refinedFormat);

    const cat = autoCategorize(`${cleaned.title} ${rawTitle}`, type, customRules);
    const entry: ParsedUpiEntry = {
      tempId: `stmt-${i}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      selected: true,
      type,
      amount,
      title: cleaned.title,
      category: cat.category,
      paymentMethod: method,
      paymentSubType: subType,
      referenceId: refId,
      tags: sanitizeTags([method, ...cat.tags]),
      date,
      note: sourceNote,
      isCashback: cat.isCashback,
      confidence: cat.confidence,
      matchedReason: cat.matchedReason,
      sourceLine: rowJoined.slice(0, 180),
    };
    entry.isDuplicate = isDuplicateEntry(entry, existing);
    if (entry.isDuplicate) entry.selected = false;
    entries.push(entry);
  }

  return { entries, skippedCount, detectedFormat: refinedFormat };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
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
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvOrTsvStatement(
  text: string,
  existing: Transaction[] = [],
  customRules: CustomCategoryRule[] = loadCustomCategoryRules()
): StatementParseResult {
  const rawLines = text
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length < 2) {
    return { entries: [], skippedCount: 0, detectedFormat: 'CSV Statement' };
  }

  // Detect tab vs semicolon vs comma delimiter
  const sample = rawLines.slice(0, 10).join('\n');
  const tabs = (sample.match(/\t/g) || []).length;
  const commas = (sample.match(/,/g) || []).length;
  const semis = (sample.match(/;/g) || []).length;
  const delimiter = tabs > commas && tabs > semis ? '\t' : semis > commas ? ';' : ',';

  const rows = rawLines.map((line) => splitDelimitedLine(line, delimiter));
  const res = parseTabularRows(rows, 'CSV Statement', 'Imported from statement CSV', existing, customRules);
  return res;
}

export async function parseExcelStatement(
  file: File,
  existing: Transaction[] = [],
  customRules: CustomCategoryRule[] = loadCustomCategoryRules()
): Promise<StatementParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });

  let bestResult: StatementParseResult = {
    entries: [],
    skippedCount: 0,
    detectedFormat: 'Excel Statement',
  };

  for (const sheetName of workbook.SheetNames.slice(0, 4)) {
    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false,
    });
    const stringRows = rawRows.map((row) =>
      Array.isArray(row) ? row.map((c) => String(c ?? '')) : []
    );
    const result = parseTabularRows(
      stringRows,
      'Excel Statement',
      `Imported from ${file.name}`,
      existing,
      customRules
    );
    if (result.entries.length > bestResult.entries.length) {
      bestResult = result;
    }
  }

  return bestResult;
}

/**
 * Extracts text lines from a PDF by grouping glyphs with matching Y coordinates,
 * then parses table-style rows (Paytm/PhonePe/HDFC/ICICI/SBI/Axis/Kotak) or
 * falls back to receipt/notification block parsing.
 */
export async function parsePdfStatement(
  file: File,
  existing: Transaction[] = [],
  customRules: CustomCategoryRule[] = loadCustomCategoryRules(),
  password?: string
): Promise<StatementParseResult> {
  const buffer = await file.arrayBuffer();
  let doc: pdfjsLib.PDFDocumentProxy;
  try {
    doc = await pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      password: password || undefined,
    }).promise;
  } catch (err: unknown) {
    const pdfErr = err as { name?: string; code?: number };
    if (pdfErr?.name === 'PasswordException') {
      return {
        entries: [],
        skippedCount: 0,
        detectedFormat: 'PDF Statement',
        needsPassword: true,
        passwordError:
          pdfErr.code === 2
            ? 'Incorrect password. Try your PAN/DOB combination as required by your bank.'
            : 'This PDF is password-protected. Enter the PDF password to unlock it locally.',
      };
    }
    throw err;
  }

  const allLines: string[] = [];
  const allRows: string[][] = [];

  for (let p = 1; p <= Math.min(doc.numPages, 25); p += 1) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();

    // Group items by approximate baseline Y coordinate (tolerance ~3.5px)
    const buckets: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];
    for (const rawItem of content.items) {
      if (!('str' in rawItem) || !rawItem.str.trim()) continue;
      const x = rawItem.transform[4];
      const y = rawItem.transform[5];
      const found = buckets.find((b) => Math.abs(b.y - y) <= 3.5);
      if (found) {
        found.items.push({ x, text: rawItem.str.trim() });
      } else {
        buckets.push({ y, items: [{ x, text: rawItem.str.trim() }] });
      }
    }

    buckets.sort((a, b) => b.y - a.y);
    for (const bucket of buckets) {
      bucket.items.sort((a, b) => a.x - b.x);
      const lineText = bucket.items.map((it) => it.text).join(' ').replace(/\s+/g, ' ').trim();
      if (lineText) {
        allLines.push(lineText);
        // Merge closely spaced X fragments into cell tokens
        const cells: string[] = [];
        let lastX = -999;
        for (const it of bucket.items) {
          if (cells.length > 0 && it.x - lastX < 14) {
            cells[cells.length - 1] = `${cells[cells.length - 1]} ${it.text}`.trim();
          } else {
            cells.push(it.text);
          }
          lastX = it.x + it.text.length * 4;
        }
        allRows.push(cells);
      }
    }
  }

  const fullText = allLines.join('\n');
  const detectedFormat = detectBankOrAppFormat(fullText, 'pdf');

  // Attempt 1: line-by-line PDF bank/wallet table regex parser
  const lineEntries: ParsedUpiEntry[] = [];
  let skippedCount = 0;

  // Group multi-line PDF transactions that start with a date
  const txBlocks: string[] = [];
  const DATE_START_RE = /^(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*,?\s*\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s*\d{2,4})/i;

  for (const line of allLines) {
    if (SKIP_SUMMARY_RE.test(line)) continue;
    if (DATE_START_RE.test(line)) {
      txBlocks.push(line);
    } else if (
      txBlocks.length > 0 &&
      txBlocks[txBlocks.length - 1].length < 280 &&
      /(utr|ref|upi|@|cr|dr|debit|credit|paid|received|₹|rs\.?|\d{12})/i.test(line)
    ) {
      txBlocks[txBlocks.length - 1] = `${txBlocks[txBlocks.length - 1]} ${line}`;
    }
  }

  txBlocks.forEach((block, idx) => {
    if (FAILED_STATUS_RE.test(block)) {
      skippedCount += 1;
      return;
    }

    const date = parseFlexibleDate(block);
    if (!date) return;

    // Extract currency amount (prefer ₹/Rs./INR prefixed or decimal amounts like 1,240.00)
    const currencyMatch =
      block.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i) ||
      block.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹)/i);

    let amount: number | null = currencyMatch?.[1] ? parseAmount(currencyMatch[1]) : null;
    if (!amount) {
      // Match bank statement tabular decimal numbers (ignore 12-digit UTRs and dates)
      const decimals = Array.from(block.matchAll(/\b(\d{1,3}(?:,\d{2,3})*\.\d{2}|\d+\.\d{2})\b/g)).map(
        (m) => m[1]
      );
      if (decimals.length > 0) {
        // When a row has both amount and closing balance, amount appears first
        amount = parseAmount(decimals[0]);
      }
    }
    if (!amount) return;

    const lower = block.toLowerCase();
    const isIncome =
      /\b(credit|credited|received|refund|cashback|deposit|salary|\bcr\b)\b/i.test(lower) &&
      !/\b(debit|debited|paid|sent|withdrawal|\bdr\b)\b/i.test(lower.slice(0, 60));
    const type: TransactionType = isIncome ? 'income' : 'expense';

    // Strip leading date and trailing amounts to isolate description
    const stripped = block
      .replace(DATE_START_RE, '')
      .replace(/(?:rs\.?|inr|₹)\s*[\d,.]+/gi, ' ')
      .replace(/\b\d{1,3}(?:,\d{2,3})*\.\d{2}\b/g, ' ')
      .replace(/\b(success|completed|debit|credit|dr|cr|inr)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const cleaned = cleanBankNarration(stripped);
    const { method, subType } = resolveBankOrUpiChannel(`${block} ${cleaned.channelHint}`, detectedFormat);
    const cat = autoCategorize(`${cleaned.title} ${block}`, type, customRules);

    const entry: ParsedUpiEntry = {
      tempId: `pdf-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      selected: true,
      type,
      amount,
      title: cleaned.title.slice(0, 120),
      category: cat.category,
      paymentMethod: method,
      paymentSubType: subType,
      referenceId: cleaned.refId.slice(0, 64),
      tags: sanitizeTags([method, ...cat.tags]),
      date,
      note: `Imported from ${file.name}`,
      isCashback: cat.isCashback,
      confidence: cat.confidence,
      matchedReason: cat.matchedReason,
      sourceLine: block.slice(0, 180),
    };
    entry.isDuplicate = isDuplicateEntry(entry, existing);
    if (entry.isDuplicate) entry.selected = false;
    lineEntries.push(entry);
  });

  if (lineEntries.length > 0) {
    return {
      entries: lineEntries,
      skippedCount,
      detectedFormat,
      pageCount: doc.numPages,
    };
  }

  // Attempt 2: structured table extraction (for crisp multi-column PDF tables)
  const tabular = parseTabularRows(
    allRows,
    detectedFormat,
    `Imported from ${file.name}`,
    existing,
    customRules
  );
  if (tabular.entries.length > 0) {
    return { ...tabular, pageCount: doc.numPages };
  }

  // Attempt 3: receipt/notification block fallback (PhonePe / Paytm PDF receipts)
  const fallback = parseUpiNotificationsDetailed(fullText, existing, customRules);
  return {
    entries: fallback.entries.map((e) => ({ ...e, note: `Imported from ${file.name}` })),
    skippedCount: fallback.skippedCount,
    detectedFormat,
    pageCount: doc.numPages,
  };
}

export async function parseStatementFile(
  file: File,
  existing: Transaction[] = [],
  customRules: CustomCategoryRule[] = loadCustomCategoryRules(),
  pdfPassword?: string
): Promise<StatementParseResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) {
    return parsePdfStatement(file, existing, customRules, pdfPassword);
  }
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    return parseExcelStatement(file, existing, customRules);
  }
  const text = await file.text();
  if (name.endsWith('.csv') || name.endsWith('.tsv')) {
    return parseCsvOrTsvStatement(text, existing, customRules);
  }
  const alertRes = parseUpiNotificationsDetailed(text, existing, customRules);
  return {
    entries: alertRes.entries,
    skippedCount: alertRes.skippedCount,
    detectedFormat: 'UPI Alerts',
  };
}

export const SAMPLE_INDIAN_BANK_CSV = `Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance
19/12/2026,UPI-SWIGGY-swiggy@icici-ICIC0001234-435412349901-Food Order,435412349901,620.00,,48210.00
18/12/2026,UPI/DR/628901234567/BLINKIT COMMERCE/YESB/blinkit@ptyes/UPI,628901234567,1140.00,,48830.00
17/12/2026,UPI/P2M/628911223344/UBER INDIA/AXIS/uber@ybl/Ride,628911223344,345.00,,49970.00
16/12/2026,ACH D- NETFLIX ENTERTAINMENT SERVICES,991244551023,649.00,,50315.00
15/12/2026,NEFT CR-ACME TECHNOLOGIES SALARY,880011223344,,65000.00,50964.00
14/12/2026,POS 4321XXXXXXXX8899 BLUE TOKAI COFFEE,112233445566,380.00,,14036.00
12/12/2026,UPI-BESCOM ELECTRICITY-bescom@axl-443322119900-Bill Pay,443322119900,1920.00,,14416.00`;
