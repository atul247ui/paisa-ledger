import { addMonths, addYears, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import type { BillingCycle, CurrencyCode, Subscription } from '@/src/types';

export function formatMoney(amount: number, currency: CurrencyCode = 'INR', showSign = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const hasDecimals = Math.abs(abs - Math.round(abs)) > 0.005;
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(abs);

  if (showSign && safe > 0) return `+${formatted}`;
  if (safe < 0) return `-${formatted}`;
  return formatted;
}

export function formatCompactMoney(amount: number, currency: CurrencyCode = 'INR'): string {
  const symbol = currency === 'INR' ? '₹' : '$';
  const abs = Math.abs(amount);
  if (currency === 'INR') {
    if (abs >= 100000) return `${amount < 0 ? '-' : ''}${symbol}${(abs / 100000).toFixed(1)}L`;
    if (abs >= 1000) return `${amount < 0 ? '-' : ''}${symbol}${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
    return `${amount < 0 ? '-' : ''}${symbol}${Math.round(abs)}`;
  }
  if (abs >= 1000) return `${amount < 0 ? '-' : ''}${symbol}${(abs / 1000).toFixed(1)}k`;
  return `${amount < 0 ? '-' : ''}${symbol}${Math.round(abs)}`;
}

export function getTodayStr(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function getMonthKeyFromDate(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr.slice(0, 7);
  }
  return format(new Date(), 'yyyy-MM');
}

export function formatDisplayDate(dateStr: string, pattern = 'd MMM yyyy'): string {
  const d = parseISO(dateStr);
  if (!isValid(d)) return dateStr;
  return format(d, pattern);
}

export function formatMonthLabel(monthKey: string): string {
  const d = parseISO(`${monthKey}-01`);
  if (!isValid(d)) return monthKey;
  return format(d, 'MMMM yyyy');
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const d = parseISO(`${monthKey}-01`);
  if (!isValid(d)) return format(new Date(), 'yyyy-MM');
  return format(addMonths(d, delta), 'yyyy-MM');
}

export function daysUntilDate(dateStr: string): number {
  const d = parseISO(dateStr);
  if (!isValid(d)) return 0;
  return differenceInCalendarDays(d, new Date());
}

export function advanceRenewalDate(dateStr: string, cycle: BillingCycle): string {
  const d = parseISO(dateStr);
  const base = isValid(d) ? d : new Date();
  if (cycle === 'monthly') return format(addMonths(base, 1), 'yyyy-MM-dd');
  if (cycle === 'quarterly') return format(addMonths(base, 3), 'yyyy-MM-dd');
  return format(addYears(base, 1), 'yyyy-MM-dd');
}

export function normalizeMonthlyAmount(sub: Pick<Subscription, 'amount' | 'billingCycle'>): number {
  if (sub.billingCycle === 'monthly') return sub.amount;
  if (sub.billingCycle === 'quarterly') return sub.amount / 3;
  return sub.amount / 12;
}

export function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function sanitizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().replace(/^#/, '').slice(0, 24);
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(t);
    if (clean.length >= 8) break;
  }
  return clean;
}

export function exportTransactionsCsv(
  rows: Array<{
    date: string;
    title: string;
    type: string;
    category: string;
    amount: number;
    paymentMethod: string;
    paymentSubType: string;
    referenceId: string;
    tags: string[];
    note: string;
  }>,
  filename: string
): void {
  const escape = (value: string | number) => {
    const s = String(value ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = [
    'Date',
    'Merchant / Title',
    'Type',
    'Category',
    'Amount',
    'Channel',
    'Sub-Type',
    'Reference ID',
    'Tags',
    'Note',
  ].join(',');
  const lines = rows.map((r) =>
    [
      r.date,
      r.title,
      r.type,
      r.category,
      r.amount,
      r.paymentMethod,
      r.paymentSubType,
      r.referenceId,
      r.tags.join(' '),
      r.note,
    ]
      .map(escape)
      .join(',')
  );
  const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
