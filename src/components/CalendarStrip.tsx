import { useMemo, useState } from 'react';
import { addDays, format, isSameDay, startOfDay } from 'date-fns';
import { Check } from 'lucide-react';
import { ChannelMark } from '@/src/components/ChannelMark';
import { formatCompactMoney, formatMoney } from '@/src/lib/format';
import type { CurrencyCode, Subscription } from '@/src/types';

interface CalendarStripProps {
  subscriptions: Subscription[];
  currency: CurrencyCode;
  days?: number;
  onMarkPaid?: (sub: Subscription) => Promise<void>;
}

export function CalendarStrip({
  subscriptions,
  currency,
  days = 14,
  onMarkPaid,
}: CalendarStripProps) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const dateRange = useMemo(
    () => Array.from({ length: days }, (_, idx) => addDays(today, idx)),
    [today, days]
  );

  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.status === 'active'),
    [subscriptions]
  );

  const subsByDate = useMemo(() => {
    const map = new Map<string, Subscription[]>();
    for (const sub of activeSubs) {
      const list = map.get(sub.nextRenewalDate) || [];
      list.push(sub);
      map.set(sub.nextRenewalDate, list);
    }
    return map;
  }, [activeSubs]);

  const firstDueKey = useMemo(() => {
    for (const d of dateRange) {
      const key = format(d, 'yyyy-MM-dd');
      if (subsByDate.has(key)) return key;
    }
    return format(today, 'yyyy-MM-dd');
  }, [dateRange, subsByDate, today]);

  const [selectedKey, setSelectedKey] = useState<string>(firstDueKey);
  const [payingId, setPayingId] = useState<string | null>(null);

  const selectedSubs = subsByDate.get(selectedKey) || [];

  const handlePay = async (sub: Subscription) => {
    if (!onMarkPaid) return;
    setPayingId(sub.id);
    try {
      await onMarkPaid(sub);
    } finally {
      setPayingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto pb-1">
        <div className="grid grid-flow-col auto-cols-[minmax(58px,1fr)] gap-2 min-w-[680px]">
          {dateRange.map((d) => {
            const key = format(d, 'yyyy-MM-dd');
            const dueList = subsByDate.get(key) || [];
            const dueSum = dueList.reduce((acc, s) => acc + s.amount, 0);
            const isSelected = selectedKey === key;
            const isToday = isSameDay(d, today);

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedKey(key)}
                className={`rounded-xl border px-2 py-2.5 flex flex-col items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#9AD174] bg-[#9AD174] text-[#121A14]'
                    : dueList.length > 0
                    ? 'border-[#38453D] bg-[#1C221E] hover:border-[#9AD174] text-[#EFEAE0]'
                    : 'border-[#2B352F] bg-[#232B26] hover:bg-[#242D27] text-[#949D96]'
                }`}
              >
                <span
                  className={`text-[11px] font-medium ${
                    isSelected ? 'text-[#1E2E22]' : 'text-[#949D96]'
                  }`}
                >
                  {format(d, 'EEE')}
                </span>
                <span className="font-display text-base font-bold tabular-nums leading-none">
                  {format(d, 'd')}
                </span>
                <span
                  className={`text-[10px] font-mono tabular-nums min-h-[14px] ${
                    isSelected
                      ? 'text-[#121A14]'
                      : dueList.length > 0
                      ? 'text-[#A5D882] font-semibold'
                      : isToday
                      ? 'text-[#949D96]'
                      : 'text-transparent'
                  }`}
                >
                  {dueList.length > 0 ? formatCompactMoney(dueSum, currency) : isToday ? 'Today' : '—'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected date detail row */}
      <div className="border-t border-[#2B352F] pt-3">
        {selectedSubs.length === 0 ? (
          <p className="text-xs text-[#949D96]">
            No active renewals scheduled on{' '}
            <span className="font-medium text-[#EFEAE0]">
              {format(new Date(`${selectedKey}T00:00:00`), 'EEEE, d MMMM')}
            </span>
            .
          </p>
        ) : (
          <div className="divide-y divide-[#262F29]">
            {selectedSubs.map((sub) => (
              <div
                key={sub.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ChannelMark method={sub.paymentMethod} className="w-6 h-6" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#EFEAE0] truncate">{sub.name}</p>
                    <p className="text-xs text-[#949D96]">
                      {sub.category} · {sub.isAutopay ? 'UPI Autopay' : 'Manual renewal'} ·{' '}
                      {sub.billingCycle}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#EFEAE0]">
                    {formatMoney(sub.amount, currency)}
                  </span>
                  {onMarkPaid && (
                    <button
                      type="button"
                      disabled={payingId === sub.id}
                      onClick={() => handlePay(sub)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#A5D882] border border-[#9AD174]/45 rounded-lg hover:bg-[#9AD174] hover:text-[#121A14] transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{payingId === sub.id ? 'Logging...' : 'Mark Paid'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
