import { useEffect, useMemo, useState } from 'react';
import { Plus, Save } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChannelMark, PaytmMark, PhonePeMark } from '@/src/components/ChannelMark';
import { UpiImportPanel } from '@/src/components/UpiImportPanel';
import { SyncMethodsPanel } from '@/src/components/SyncMethodsPanel';
import { formatCompactMoney, formatDisplayDate, formatMoney } from '@/src/lib/format';
import {
  PAYMENT_METHOD_MAP,
  type CurrencyCode,
  type Subscription,
  type Transaction,
  type UserProfile,
} from '@/src/types';
import type { TransactionInput } from '@/src/lib/store';

interface UpiWalletsViewProps {
  profile: UserProfile;
  monthTransactions: Transaction[];
  allTransactions: Transaction[];
  subscriptions: Subscription[];
  currency: CurrencyCode;
  onOpenQuickUpi: (channel?: 'paytm' | 'phonepe') => void;
  onImportBatch: (inputs: TransactionInput[]) => Promise<number>;
  onTestCapture: (sampleAlert: string) => void;
  onSaveWallets: (updates: {
    paytmWalletBalance: number;
    phonepeWalletBalance: number;
    paytmUpiId: string;
    phonepeUpiId: string;
  }) => Promise<void>;
  isLight?: boolean;
}

export function UpiWalletsView({
  profile,
  monthTransactions,
  allTransactions,
  subscriptions,
  currency,
  onOpenQuickUpi,
  onImportBatch,
  onTestCapture,
  onSaveWallets,
  isLight = false,
}: UpiWalletsViewProps) {
  const chartPalette = {
    grid: isLight ? '#DDD6C8' : '#262F29',
    tick: isLight ? '#5B665E' : '#949D96',
    tickStrong: isLight ? '#3C4740' : '#D8D1C4',
    tooltipBg: isLight ? '#FAF8F3' : '#232B26',
    tooltipBorder: isLight ? '#C3BAAB' : '#38453D',
    tooltipInk: isLight ? '#18221C' : '#EFEAE0',
  };
  const [editingWallets, setEditingWallets] = useState(false);
  const [ptBalance, setPtBalance] = useState(String(profile.paytmWalletBalance || 0));
  const [ppBalance, setPpBalance] = useState(String(profile.phonepeWalletBalance || 0));
  const [ptUpi, setPtUpi] = useState(profile.paytmUpiId || '');
  const [ppUpi, setPpUpi] = useState(profile.phonepeUpiId || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPtBalance(String(profile.paytmWalletBalance || 0));
    setPpBalance(String(profile.phonepeWalletBalance || 0));
    setPtUpi(profile.paytmUpiId || '');
    setPpUpi(profile.phonepeUpiId || '');
  }, [profile]);

  const stats = useMemo(() => {
    const channelTotals: Record<string, number> = {
      paytm: 0,
      phonepe: 0,
      bank: 0,
      card: 0,
      cash: 0,
    };
    let ptCb = 0;
    let ppCb = 0;
    let ptCount = 0;
    let ppCount = 0;
    for (const tx of monthTransactions) {
      if (tx.type === 'expense') {
        channelTotals[tx.paymentMethod] = (channelTotals[tx.paymentMethod] || 0) + tx.amount;
        if (tx.paymentMethod === 'paytm') ptCount += 1;
        if (tx.paymentMethod === 'phonepe') ppCount += 1;
      } else if (tx.isCashback) {
        if (tx.paymentMethod === 'paytm') ptCb += tx.amount;
        if (tx.paymentMethod === 'phonepe') ppCb += tx.amount;
      }
    }
    return {
      paytmSpend: channelTotals.paytm,
      phonepeSpend: channelTotals.phonepe,
      paytmCashback: ptCb,
      phonepeCashback: ppCb,
      paytmCount: ptCount,
      phonepeCount: ppCount,
      chartData: [
        { name: 'Paytm', amount: channelTotals.paytm, color: '#5FA8D3' },
        { name: 'PhonePe', amount: channelTotals.phonepe, color: '#9F86C0' },
        { name: 'Bank', amount: channelTotals.bank, color: '#A89F91' },
        { name: 'Card', amount: channelTotals.card, color: '#9AD174' },
        { name: 'Cash', amount: channelTotals.cash, color: '#D8B26E' },
      ],
    };
  }, [monthTransactions]);

  const upiTransactions = useMemo(
    () =>
      monthTransactions.filter(
        (tx) => tx.paymentMethod === 'paytm' || tx.paymentMethod === 'phonepe'
      ),
    [monthTransactions]
  );

  const upiAutopaySubs = useMemo(
    () =>
      subscriptions.filter(
        (s) =>
          s.status === 'active' &&
          (s.paymentMethod === 'paytm' || s.paymentMethod === 'phonepe')
      ),
    [subscriptions]
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveWallets({
        paytmWalletBalance: Math.max(0, Number.parseFloat(ptBalance) || 0),
        phonepeWalletBalance: Math.max(0, Number.parseFloat(ppBalance) || 0),
        paytmUpiId: ptUpi.trim(),
        phonepeUpiId: ppUpi.trim(),
      });
      setEditingWallets(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#EFEAE0]">
            Paytm &amp; PhonePe Hub
          </h1>
          <p className="text-sm text-[#949D96]">
            Track UPI spends, maintain wallet reference balances, and import alerts or CSV statements
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setEditingWallets((v) => !v)}
            className="px-3.5 py-2 text-xs font-semibold text-[#CBC4B7] bg-[#1C221E] border border-[#38453D] rounded-lg hover:bg-[#232B26] cursor-pointer whitespace-nowrap"
          >
            {editingWallets ? 'Cancel Edit' : 'Update Balances'}
          </button>
          <button
            type="button"
            onClick={() => onOpenQuickUpi('paytm')}
            className="btn-paytm px-3.5 py-2 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Paytm</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenQuickUpi('phonepe')}
            className="btn-phonepe px-3.5 py-2 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log PhonePe</span>
          </button>
        </div>
      </div>

      {/* Wallet cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="surface-paytm-subtle border rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <PaytmMark className="w-9 h-9" />
              <div>
                <h2 className="font-display text-base font-bold text-[#84C0E2]">Paytm</h2>
                <p className="text-xs text-[#949D96] font-mono">
                  {profile.paytmUpiId || 'No UPI handle saved'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#949D96]">Wallet Balance</p>
              <p className="font-mono text-lg font-bold tabular-nums text-[#84C0E2]">
                {formatMoney(profile.paytmWalletBalance, currency)}
              </p>
            </div>
          </div>

          {editingWallets && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#284252]">
              <input
                type="number"
                min="0"
                step="0.01"
                value={ptBalance}
                onChange={(e) => setPtBalance(e.target.value)}
                placeholder="Wallet balance"
                className="px-3 py-2 text-xs font-mono bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#5FA8D3]"
              />
              <input
                type="text"
                maxLength={80}
                value={ptUpi}
                onChange={(e) => setPtUpi(e.target.value)}
                placeholder="name@paytm"
                className="px-3 py-2 text-xs font-mono bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#5FA8D3]"
              />
            </div>
          )}

          <div className="pt-3 border-t border-[#284252] flex items-center justify-between text-xs">
            <span className="text-[#CBC4B7]">
              Month spend:{' '}
              <strong className="font-mono tabular-nums text-[#EFEAE0]">
                {formatMoney(stats.paytmSpend, currency)}
              </strong>{' '}
              ({stats.paytmCount})
            </span>
            <span className="text-[#A5D882] font-mono tabular-nums">
              Cashback +{formatMoney(stats.paytmCashback, currency)}
            </span>
          </div>
        </div>

        <div className="surface-phonepe-subtle border rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <PhonePeMark className="w-9 h-9" />
              <div>
                <h2 className="font-display text-base font-bold text-[#BFAAD9]">PhonePe</h2>
                <p className="text-xs text-[#949D96] font-mono">
                  {profile.phonepeUpiId || 'No UPI handle saved'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#949D96]">Wallet Balance</p>
              <p className="font-mono text-lg font-bold tabular-nums text-[#BFAAD9]">
                {formatMoney(profile.phonepeWalletBalance, currency)}
              </p>
            </div>
          </div>

          {editingWallets && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#3A2F4A]">
              <input
                type="number"
                min="0"
                step="0.01"
                value={ppBalance}
                onChange={(e) => setPpBalance(e.target.value)}
                placeholder="Wallet balance"
                className="px-3 py-2 text-xs font-mono bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9F86C0]"
              />
              <input
                type="text"
                maxLength={80}
                value={ppUpi}
                onChange={(e) => setPpUpi(e.target.value)}
                placeholder="name@ybl"
                className="px-3 py-2 text-xs font-mono bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9F86C0]"
              />
            </div>
          )}

          <div className="pt-3 border-t border-[#3A2F4A] flex items-center justify-between text-xs">
            <span className="text-[#CBC4B7]">
              Month spend:{' '}
              <strong className="font-mono tabular-nums text-[#EFEAE0]">
                {formatMoney(stats.phonepeSpend, currency)}
              </strong>{' '}
              ({stats.phonepeCount})
            </span>
            <span className="text-[#A5D882] font-mono tabular-nums">
              Cashback +{formatMoney(stats.phonepeCashback, currency)}
            </span>
          </div>
        </div>
      </section>

      {editingWallets && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 text-xs font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Wallet Details'}</span>
          </button>
        </div>
      )}

      {/* Import & Notification Parser Panel */}
      <section className="bg-[#1C221E] border border-[#2B352F] rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#EFEAE0]">
            Import History &amp; Parse Notifications
          </h2>
          <p className="text-xs text-[#949D96]">
            Upload PDF, Excel (.xlsx/.xls), or CSV statements from Paytm, PhonePe, HDFC, ICICI, SBI, Axis, or Kotak — or paste SMS/notification alerts. Everything parses locally and skips duplicates.
          </p>
        </div>
        <UpiImportPanel
          existingTransactions={allTransactions}
          currency={currency}
          onImportBatch={onImportBatch}
        />
      </section>

      {/* Optional Sync Methods: Phone Auto-Capture & Gmail Alert Sync */}
      <SyncMethodsPanel onTestCapture={onTestCapture} />

      {/* Channel comparison chart + Linked autopay */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#1C221E] border border-[#2B352F] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#EFEAE0]">
              Spend by Payment Channel
            </h2>
            <p className="text-xs text-[#949D96]">
              Paytm and PhonePe compared against bank, card, and cash
            </p>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.chartData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={chartPalette.grid} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: chartPalette.tickStrong, fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: chartPalette.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  tickFormatter={(v) => formatCompactMoney(Number(v), currency)}
                />
                <Tooltip
                  formatter={(v) => formatMoney(Number(v) || 0, currency)}
                  contentStyle={{
                    borderRadius: '10px',
                    border: `1px solid ${chartPalette.tooltipBorder}`,
                    backgroundColor: chartPalette.tooltipBg,
                    color: chartPalette.tooltipInk,
                    fontSize: '12px',
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                  itemStyle={{ color: chartPalette.tooltipInk }}
                  labelStyle={{ color: chartPalette.tick }}
                />
                <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {stats.chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#1C221E] border border-[#2B352F] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#EFEAE0]">
              Linked UPI Autopay Mandates
            </h2>
            <p className="text-xs text-[#949D96]">
              Active subscriptions billed via Paytm or PhonePe
            </p>
          </div>
          {upiAutopaySubs.length === 0 ? (
            <p className="text-xs text-[#949D96] py-4">
              No active Paytm or PhonePe subscriptions yet. Tag a recurring bill with Paytm or PhonePe in the Subscriptions tab.
            </p>
          ) : (
            <div className="divide-y divide-[#262F29]">
              {upiAutopaySubs.map((sub) => (
                <div key={sub.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ChannelMark method={sub.paymentMethod} className="w-6 h-6 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#EFEAE0] truncate">{sub.name}</p>
                      <p className="text-xs text-[#949D96]">
                        Due {formatDisplayDate(sub.nextRenewalDate, 'd MMM')} · {sub.billingCycle}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#EFEAE0]">
                    {formatMoney(sub.amount, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent UPI Ledger */}
      <section className="bg-[#1C221E] border border-[#2B352F] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2B352F]">
          <h2 className="font-display text-base font-bold text-[#EFEAE0]">
            Recent Paytm &amp; PhonePe Entries
          </h2>
          <p className="text-xs text-[#949D96]">
            Manual entries and statement imports are tracked locally in your private ledger without requesting bank credentials.
          </p>
        </div>
        {upiTransactions.length === 0 ? (
          <div className="py-10 px-6 text-center text-xs text-[#949D96]">
            No Paytm or PhonePe transactions recorded for this month yet.
          </div>
        ) : (
          <div className="divide-y divide-[#262F29]">
            {upiTransactions.slice(0, 12).map((tx) => (
              <div
                key={tx.id}
                className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#232B26]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ChannelMark method={tx.paymentMethod} className="w-6 h-6 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#EFEAE0] truncate">{tx.title}</p>
                    <p className="text-xs text-[#949D96] truncate">
                      {tx.paymentSubType || PAYMENT_METHOD_MAP[tx.paymentMethod].label} · {tx.category} ·{' '}
                      {formatDisplayDate(tx.date, 'd MMM')}
                      {tx.referenceId ? ` · Ref ${tx.referenceId}` : ''}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                    tx.type === 'income' ? 'text-[#A5D882]' : 'text-[#EFEAE0]'
                  }`}
                >
                  {tx.type === 'income' ? '+' : '-'}
                  {formatMoney(tx.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
