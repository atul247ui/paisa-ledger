import { useMemo } from 'react';
import { format, getDaysInMonth, parseISO } from 'date-fns';
import {
  ArrowUpRight,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChannelMark, PaytmMark, PhonePeMark } from '@/src/components/ChannelMark';
import { CalendarStrip } from '@/src/components/CalendarStrip';
import {
  daysUntilDate,
  formatCompactMoney,
  formatDisplayDate,
  formatMoney,
} from '@/src/lib/format';
import {
  CATEGORY_COLORS,
  PAYMENT_METHOD_MAP,
  type CurrencyCode,
  type NavView,
  type Subscription,
  type Transaction,
  type UserProfile,
} from '@/src/types';

interface OverviewViewProps {
  profile: UserProfile;
  monthKey: string;
  monthTransactions: Transaction[];
  subscriptions: Subscription[];
  currency: CurrencyCode;
  onNavigate: (view: NavView) => void;
  onOpenQuickUpi: (channel?: 'paytm' | 'phonepe') => void;
  onOpenImport: () => void;
  onOpenNewTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (txId: string) => void;
  onMarkSubPaid: (sub: Subscription) => Promise<void>;
  onSeedSample?: () => Promise<void>;
  seeding?: boolean;
  isLight?: boolean;
}

export function OverviewView({
  profile,
  monthKey,
  monthTransactions,
  subscriptions,
  currency,
  onNavigate,
  onOpenQuickUpi,
  onOpenImport,
  onOpenNewTransaction,
  onEditTransaction,
  onDeleteTransaction,
  onMarkSubPaid,
  onSeedSample,
  seeding,
  isLight = false,
}: OverviewViewProps) {
  const chartPalette = {
    grid: isLight ? '#DDD6C8' : '#262F29',
    tick: isLight ? '#5B665E' : '#949D96',
    tooltipBg: isLight ? '#FAF8F3' : '#232B26',
    tooltipBorder: isLight ? '#C3BAAB' : '#38453D',
    tooltipInk: isLight ? '#18221C' : '#EFEAE0',
    income: isLight ? '#2B623B' : '#9AD174',
    expense: isLight ? '#B85334' : '#D97757',
  };
  const { income, expense, net, paytmSpend, phonepeSpend, paytmCount, phonepeCount, cashback } =
    useMemo(() => {
      let inc = 0;
      let exp = 0;
      let ptSpend = 0;
      let ppSpend = 0;
      let ptCount = 0;
      let ppCount = 0;
      let cb = 0;

      for (const tx of monthTransactions) {
        if (tx.type === 'income') {
          inc += tx.amount;
          if (tx.isCashback) cb += tx.amount;
        } else {
          exp += tx.amount;
          if (tx.paymentMethod === 'paytm') {
            ptSpend += tx.amount;
            ptCount += 1;
          } else if (tx.paymentMethod === 'phonepe') {
            ppSpend += tx.amount;
            ppCount += 1;
          }
        }
      }

      return {
        income: inc,
        expense: exp,
        net: inc - exp,
        paytmSpend: ptSpend,
        phonepeSpend: ppSpend,
        paytmCount: ptCount,
        phonepeCount: ppCount,
        cashback: cb,
      };
    }, [monthTransactions]);

  const budgetUsedPct =
    profile.monthlyBudget > 0 ? Math.min(100, (expense / profile.monthlyBudget) * 100) : 0;
  const isOverBudget = profile.monthlyBudget > 0 && expense > profile.monthlyBudget;
  const isNearBudget =
    profile.monthlyBudget > 0 && !isOverBudget && expense >= profile.monthlyBudget * 0.8;

  const upcomingSubs = useMemo(
    () =>
      subscriptions
        .filter((s) => s.status === 'active')
        .filter((s) => {
          const days = daysUntilDate(s.nextRenewalDate);
          return days >= 0 && days <= 14;
        })
        .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate)),
    [subscriptions]
  );
  const upcomingTotal = useMemo(
    () => upcomingSubs.reduce((acc, s) => acc + s.amount, 0),
    [upcomingSubs]
  );

  // Category spending donut data
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of monthTransactions) {
      if (tx.type === 'expense') {
        map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
      }
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({
        name,
        value,
        color: CATEGORY_COLORS[name] || '#94A3B8',
      }))
      .sort((a, b) => b.value - a.value);
  }, [monthTransactions]);

  // Daily cash flow data
  const dailyCashFlow = useMemo(() => {
    const base = parseISO(`${monthKey}-01`);
    const daysCount = Number.isNaN(base.getTime()) ? 30 : getDaysInMonth(base);
    const buckets = Array.from({ length: daysCount }, (_, i) => ({
      day: String(i + 1),
      income: 0,
      expense: 0,
    }));
    for (const tx of monthTransactions) {
      const dayNum = Number.parseInt(tx.date.slice(8, 10), 10);
      if (dayNum >= 1 && dayNum <= buckets.length) {
        if (tx.type === 'income') buckets[dayNum - 1].income += tx.amount;
        else buckets[dayNum - 1].expense += tx.amount;
      }
    }
    return buckets;
  }, [monthKey, monthTransactions]);

  // Category budget progress
  const categoryBudgetRows = useMemo(() => {
    const spentMap = new Map<string, number>();
    for (const tx of monthTransactions) {
      if (tx.type === 'expense') {
        spentMap.set(tx.category, (spentMap.get(tx.category) || 0) + tx.amount);
      }
    }
    return Object.entries(profile.categoryBudgets || {})
      .filter(([, cap]) => cap > 0)
      .map(([category, cap]) => {
        const spent = spentMap.get(category) || 0;
        const pct = cap > 0 ? (spent / cap) * 100 : 0;
        return { category, cap, spent, pct };
      })
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 6);
  }, [monthTransactions, profile.categoryBudgets]);

  const recentTxs = useMemo(() => monthTransactions.slice(0, 6), [monthTransactions]);

  const isEmpty = monthTransactions.length === 0 && subscriptions.length === 0;

  return (
    <div className="space-y-6">
      {/* First-run gentle empty banner (explicit user-triggered sample seed) */}
      {isEmpty && !profile.seeded && onSeedSample && (
        <section className="surface-obsidian rounded-2xl p-6 lg:p-8 text-white flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display text-xl font-bold tracking-tight">
              Your ledger is ready for {format(parseISO(`${monthKey}-01`), 'MMMM yyyy')}
            </h2>
            <p className="text-sm text-[#CBC4B7] leading-relaxed">
              Log your first Paytm or PhonePe payment, paste UPI notifications to auto-categorize, or load a starter month to explore charts and renewal reminders.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenQuickUpi('paytm')}
              className="btn-primary px-4 py-2.5 text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Log First Payment</span>
            </button>
            <button
              type="button"
              onClick={onSeedSample}
              disabled={seeding}
              className="px-4 py-2.5 text-sm font-semibold text-white border border-white/25 rounded-lg hover:bg-[#2B3D33] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {seeding ? 'Loading sample...' : 'Load Sample Month'}
            </button>
          </div>
        </section>
      )}

      {/* Full-width 4-column KPI strip with single obsidian focal anchor */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-obsidian rounded-xl p-5 space-y-2 text-white">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#CBC4B7]">Net Cash Flow</p>
            {income > 0 && (
              <span className="text-xs font-mono tabular-nums text-[#A5D882]">
                {Math.max(0, Math.round((net / income) * 100))}% saved
              </span>
            )}
          </div>
          <p
            className={`font-display text-2xl font-bold tabular-nums tracking-tight ${
              net >= 0 ? 'text-[#EFEAE0]' : 'text-[#E69A82]'
            }`}
          >
            {formatMoney(net, currency, net > 0)}
          </p>
          <p className="text-xs text-[#C5D1C8]">
            {monthTransactions.length} {monthTransactions.length === 1 ? 'entry' : 'entries'} this month
          </p>
        </div>

        <div className="card-elevated card-interactive rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#949D96]">Monthly Spend</p>
            <span
              className={`text-xs font-medium ${
                isOverBudget
                  ? 'text-[#E08365]'
                  : isNearBudget
                  ? 'text-[#D8B26E]'
                  : 'text-[#A5D882]'
              }`}
            >
              {isOverBudget ? 'Over limit' : isNearBudget ? 'Near limit' : 'On track'}
            </span>
          </div>
          <p className="font-display text-2xl font-bold tabular-nums tracking-tight text-[#EFEAE0]">
            {formatMoney(expense, currency)}
          </p>
          <div className="space-y-1">
            <div className="w-full h-1.5 bg-[#262F29] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverBudget ? 'bar-over' : isNearBudget ? 'bar-warn' : 'bar-ok'
                }`}
                style={{ width: `${budgetUsedPct}%` }}
              />
            </div>
            <p className="text-xs font-mono tabular-nums text-[#949D96]">
              {Math.round(budgetUsedPct)}% of {formatMoney(profile.monthlyBudget, currency)} budget
            </p>
          </div>
        </div>

        <div className="card-elevated card-interactive rounded-xl p-5 space-y-2">
          <p className="text-xs font-medium text-[#949D96]">Total Income</p>
          <p className="font-display text-2xl font-bold tabular-nums tracking-tight text-[#A5D882]">
            {formatMoney(income, currency)}
          </p>
          <p className="text-xs text-[#949D96] tabular-nums">
            {cashback > 0
              ? `Includes ${formatMoney(cashback, currency)} cashback`
              : 'Salary, refunds & credits'}
          </p>
        </div>

        <div className="card-elevated card-interactive rounded-xl p-5 space-y-2">
          <p className="text-xs font-medium text-[#949D96]">Renewals (Next 14 Days)</p>
          <p className="font-display text-2xl font-bold tabular-nums tracking-tight text-[#D8B26E]">
            {formatMoney(upcomingTotal, currency)}
          </p>
          <p className="text-xs text-[#949D96]">
            {upcomingSubs.length} active {upcomingSubs.length === 1 ? 'bill' : 'bills'} due soon
          </p>
        </div>
      </section>

      {/* Primary charts row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Spending Breakdown Donut */}
        <div className="lg:col-span-5 card-elevated rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                Spending by Category
              </h2>
              <p className="text-xs text-[#949D96]">Monthly expense distribution</p>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#CBC4B7]">
              {formatMoney(expense, currency)}
            </span>
          </div>

          {categoryData.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center gap-2">
              <p className="text-sm font-medium text-[#CBC4B7]">No expenses logged yet</p>
              <p className="text-xs text-[#949D96]">Add an expense to see your category breakdown.</p>
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatMoney(Number(val) || 0, currency)}
                      contentStyle={{
                        borderRadius: '10px',
                        border: `1px solid ${chartPalette.tooltipBorder}`,
                        backgroundColor: chartPalette.tooltipBg,
                        color: chartPalette.tooltipInk,
                        fontSize: '12px',
                        fontFamily: 'JetBrains Mono, monospace',
                      }}
                      itemStyle={{ color: chartPalette.tooltipInk }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5 max-h-[210px] overflow-y-auto pr-1">
                {categoryData.map((item) => {
                  const pct = expense > 0 ? Math.round((item.value / expense) * 100) : 0;
                  return (
                    <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-[#CBC4B7] truncate">{item.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                        <span className="text-[#949D96]">{pct}%</span>
                        <span className="font-semibold text-[#EFEAE0]">
                          {formatCompactMoney(item.value, currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Daily Cash Flow Chart */}
        <div className="lg:col-span-7 card-elevated rounded-xl p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                Daily Cash Flow
              </h2>
              <p className="text-xs text-[#949D96]">Income vs expenses across the month</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#949D96]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#9AD174]" />
                <span>Income</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#D97757]" />
                <span>Expense</span>
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyCashFlow} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={chartPalette.grid} />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: chartPalette.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  interval={2}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: chartPalette.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  tickFormatter={(v) => formatCompactMoney(Number(v), currency)}
                />
                <Tooltip
                  formatter={(val, name) => [
                    formatMoney(Number(val) || 0, currency),
                    name === 'income' ? 'Income' : 'Expense',
                  ]}
                  labelFormatter={(label) => `Day ${label}`}
                  contentStyle={{
                    borderRadius: '8px',
                    border: `1px solid ${chartPalette.tooltipBorder}`,
                    backgroundColor: chartPalette.tooltipBg,
                    color: chartPalette.tooltipInk,
                    boxShadow: 'none',
                    fontSize: '12px',
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                  itemStyle={{ color: chartPalette.tooltipInk }}
                  labelStyle={{ color: chartPalette.tick }}
                />
                <Bar dataKey="income" fill={chartPalette.income} radius={[3, 3, 0, 0]} maxBarSize={14} />
                <Bar dataKey="expense" fill={chartPalette.expense} radius={[3, 3, 0, 0]} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Paytm & PhonePe Spotlight + Category Budget Limits */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 card-elevated rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                Paytm &amp; PhonePe Activity
              </h2>
              <p className="text-xs text-[#949D96]">Monthly UPI &amp; wallet spend breakdown</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('upi')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#A5D882] hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Open Hub</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#262F29]">
            <div className="py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <PaytmMark className="w-8 h-8 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#EFEAE0]">Paytm</p>
                  <p className="text-xs text-[#949D96] tabular-nums">
                    {paytmCount} {paytmCount === 1 ? 'payment' : 'payments'} · Wallet{' '}
                    {formatMoney(profile.paytmWalletBalance, currency)}
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#EFEAE0]">
                {formatMoney(paytmSpend, currency)}
              </span>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <PhonePeMark className="w-8 h-8 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#EFEAE0]">PhonePe</p>
                  <p className="text-xs text-[#949D96] tabular-nums">
                    {phonepeCount} {phonepeCount === 1 ? 'payment' : 'payments'} · Wallet{' '}
                    {formatMoney(profile.phonepeWalletBalance, currency)}
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#EFEAE0]">
                {formatMoney(phonepeSpend, currency)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenQuickUpi('paytm')}
              className="btn-paytm px-3 py-2.5 text-xs font-semibold text-white rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quick UPI Entry</span>
            </button>
            <button
              type="button"
              onClick={onOpenImport}
              className="px-3 py-2.5 text-xs font-semibold text-[#EFEAE0] border border-[#38453D] rounded-lg hover:bg-[#232B26] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Parse / Import</span>
            </button>
          </div>
        </div>

        {/* Category Budget Limits */}
        <div className="lg:col-span-7 card-elevated rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                Category Budgets
              </h2>
              <p className="text-xs text-[#949D96]">Track spending against your monthly limits</p>
            </div>
          </div>

          {categoryBudgetRows.length === 0 ? (
            <p className="text-xs text-[#949D96]">
              Set category caps in Budget Settings to monitor limits here.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
              {categoryBudgetRows.map((row) => {
                const over = row.spent > row.cap;
                const near = !over && row.pct >= 80;
                const barWidth = Math.min(100, row.pct);
                return (
                  <div key={row.category} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-[#EFEAE0] truncate">{row.category}</span>
                      <span
                        className={`font-medium shrink-0 ${
                          over ? 'text-[#E08365]' : near ? 'text-[#D8B26E]' : 'text-[#949D96]'
                        }`}
                      >
                        {over ? 'Over' : near ? 'Near' : `${Math.round(row.pct)}%`}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#262F29] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          over ? 'bar-over' : near ? 'bar-warn' : 'bar-ok'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#949D96]">
                      <span>{formatMoney(row.spent, currency)}</span>
                      <span>cap {formatMoney(row.cap, currency)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Upcoming Renewal Calendar Strip */}
      <section className="card-elevated rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#EFEAE0]">
              Upcoming Renewals
            </h2>
            <p className="text-xs text-[#949D96]">
              Next 14 days of subscriptions and UPI Autopay mandates
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('subscriptions')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#A5D882] hover:underline cursor-pointer whitespace-nowrap"
          >
            <span>All Subscriptions</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <CalendarStrip
          subscriptions={subscriptions}
          currency={currency}
          days={14}
          onMarkPaid={onMarkSubPaid}
        />
      </section>

      {/* Recent Transactions */}
      <section className="bg-[#1C221E] border border-[#2B352F] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2B352F] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#EFEAE0]">
              Recent Transactions
            </h2>
            <p className="text-xs text-[#949D96]">Latest activity in this month</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenNewTransaction}
              className="text-xs font-semibold text-[#A5D882] hover:underline cursor-pointer whitespace-nowrap"
            >
              + Add Entry
            </button>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#CBC4B7] hover:text-[#FFFFFF] cursor-pointer whitespace-nowrap"
            >
              <span>View Ledger</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {recentTxs.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#CBC4B7]">No transactions in this month</p>
            <p className="text-xs text-[#949D96]">
              Use Quick UPI Entry or Add Entry to start recording income and expenses.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#262F29]">
            {recentTxs.map((tx) => (
              <div
                key={tx.id}
                className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#232B26] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ChannelMark method={tx.paymentMethod} className="w-7 h-7 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#EFEAE0] truncate">{tx.title}</p>
                    <p className="text-xs text-[#949D96] truncate">
                      {tx.category} · {tx.paymentSubType || PAYMENT_METHOD_MAP[tx.paymentMethod].label} ·{' '}
                      {formatDisplayDate(tx.date, 'd MMM')}
                      {tx.tags.length > 0 && ` · #${tx.tags.slice(0, 2).join(' #')}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      tx.type === 'income' ? 'text-[#A5D882]' : 'text-[#EFEAE0]'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatMoney(tx.amount, currency)}
                  </span>
                  <div className="hidden sm:flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      aria-label={`Edit ${tx.title}`}
                      className="p-1.5 text-[#7E8880] hover:text-[#FFFFFF] rounded-md cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx.id)}
                      aria-label={`Delete ${tx.title}`}
                      className="p-1.5 text-[#7E8880] hover:text-[#E08365] rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
