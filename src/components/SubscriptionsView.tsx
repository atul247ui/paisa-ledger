import React, { useMemo, useState } from 'react';
import { Check, Pause, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { ChannelMark } from '@/src/components/ChannelMark';
import { CalendarStrip } from '@/src/components/CalendarStrip';
import {
  daysUntilDate,
  formatDisplayDate,
  formatMoney,
  getTodayStr,
  normalizeMonthlyAmount,
} from '@/src/lib/format';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHOD_MAP,
  PAYMENT_METHODS,
  type BillingCycle,
  type CurrencyCode,
  type PaymentMethod,
  type Subscription,
} from '@/src/types';
import type { SubscriptionInput } from '@/src/lib/store';

interface SubscriptionsViewProps {
  subscriptions: Subscription[];
  currency: CurrencyCode;
  onAdd: (input: SubscriptionInput) => Promise<void>;
  onUpdate: (subId: string, input: SubscriptionInput) => Promise<void>;
  onToggleStatus: (subId: string, status: 'active' | 'paused') => Promise<void>;
  onMarkPaid: (sub: Subscription) => Promise<void>;
  onDelete: (subId: string) => Promise<void>;
}

export function SubscriptionsView({
  subscriptions,
  currency,
  onAdd,
  onUpdate,
  onToggleStatus,
  onMarkPaid,
  onDelete,
}: SubscriptionsViewProps) {
  const [filter, setFilter] = useState<'all' | 'paytm' | 'phonepe' | 'other'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [nextRenewalDate, setNextRenewalDate] = useState(getTodayStr());
  const [category, setCategory] = useState('Subscriptions');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('phonepe');
  const [isAutopay, setIsAutopay] = useState(true);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.status === 'active'),
    [subscriptions]
  );

  const monthlyBurn = useMemo(
    () => activeSubs.reduce((acc, s) => acc + normalizeMonthlyAmount(s), 0),
    [activeSubs]
  );
  const autopayCount = useMemo(
    () => activeSubs.filter((s) => s.isAutopay).length,
    [activeSubs]
  );

  const filtered = useMemo(() => {
    return subscriptions
      .filter((s) => {
        if (filter === 'paytm') return s.paymentMethod === 'paytm';
        if (filter === 'phonepe') return s.paymentMethod === 'phonepe';
        if (filter === 'other') return s.paymentMethod !== 'paytm' && s.paymentMethod !== 'phonepe';
        return true;
      })
      .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
  }, [subscriptions, filter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setAmount('');
    setBillingCycle('monthly');
    setNextRenewalDate(getTodayStr());
    setCategory('Subscriptions');
    setPaymentMethod('phonepe');
    setIsAutopay(true);
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (sub: Subscription) => {
    setEditing(sub);
    setName(sub.name);
    setAmount(String(sub.amount));
    setBillingCycle(sub.billingCycle);
    setNextRenewalDate(sub.nextRenewalDate);
    setCategory(sub.category);
    setPaymentMethod(sub.paymentMethod);
    setIsAutopay(sub.isAutopay);
    setNote(sub.note || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(amount);
    if (!name.trim() || !Number.isFinite(num) || num <= 0) return;
    setSaving(true);
    try {
      const payload: SubscriptionInput = {
        name: name.trim(),
        amount: num,
        billingCycle,
        nextRenewalDate,
        category,
        paymentMethod,
        isAutopay,
        status: editing ? editing.status : 'active',
        note: note.trim(),
      };
      if (editing) await onUpdate(editing.id, payload);
      else await onAdd(payload);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async (sub: Subscription) => {
    setPayingId(sub.id);
    try {
      await onMarkPaid(sub);
    } finally {
      setPayingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#EFEAE0]">
            Subscriptions &amp; Renewals
          </h1>
          <p className="text-sm text-[#949D96]">
            Manage recurring bills, Paytm &amp; PhonePe Autopay mandates, and renewal dates
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 text-xs font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Subscription</span>
        </button>
      </div>

      {/* KPI strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#1C221E] border border-[#2B352F] rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#949D96]">Normalized Monthly Cost</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#EFEAE0]">
            {formatMoney(monthlyBurn, currency)}
          </p>
          <p className="text-xs text-[#949D96]">{activeSubs.length} active subscriptions</p>
        </div>
        <div className="bg-[#1C221E] border border-[#2B352F] rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#949D96]">Projected Annual Cost</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#EFEAE0]">
            {formatMoney(monthlyBurn * 12, currency)}
          </p>
          <p className="text-xs text-[#949D96]">At current active cadence</p>
        </div>
        <div className="bg-[#1C221E] border border-[#2B352F] rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#949D96]">UPI Autopay Mandates</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#A5D882]">
            {autopayCount}
          </p>
          <p className="text-xs text-[#949D96]">Recurring debit enabled</p>
        </div>
      </section>

      {/* 21-day Calendar Strip */}
      <section className="bg-[#1C221E] border border-[#2B352F] rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#EFEAE0]">
            21-Day Renewal Calendar
          </h2>
          <p className="text-xs text-[#949D96]">Select a date to inspect or mark due renewals paid</p>
        </div>
        <CalendarStrip
          subscriptions={subscriptions}
          currency={currency}
          days={21}
          onMarkPaid={onMarkPaid}
        />
      </section>

      {/* Subscriptions list */}
      <section className="bg-[#1C221E] border border-[#2B352F] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2B352F] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-[#EFEAE0]">All Subscriptions</h2>
          <div className="inline-flex items-center gap-1 p-1 bg-[#232B26] rounded-lg">
            {(
              [
                ['all', 'All'],
                ['paytm', 'Paytm'],
                ['phonepe', 'PhonePe'],
                ['other', 'Other'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filter === key ? 'bg-[#1C221E] text-[#EFEAE0] border border-[#3B4940]' : 'text-[#949D96]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <p className="text-sm font-medium text-[#CBC4B7]">No subscriptions found</p>
            <p className="text-xs text-[#949D96]">Add recurring bills to see upcoming renewals on the calendar strip.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#262F29]">
            {filtered.map((sub) => {
              const days = daysUntilDate(sub.nextRenewalDate);
              const dueLabel =
                sub.status === 'paused'
                  ? 'Paused'
                  : days < 0
                  ? `${Math.abs(days)}d overdue`
                  : days === 0
                  ? 'Due today'
                  : `In ${days}d`;
              return (
                <div
                  key={sub.id}
                  className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#232B26] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ChannelMark method={sub.paymentMethod} className="w-8 h-8 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#EFEAE0] truncate">{sub.name}</p>
                      <p className="text-xs text-[#949D96]">
                        {PAYMENT_METHOD_MAP[sub.paymentMethod].label}
                        {sub.isAutopay ? ' Autopay' : ''} · {sub.billingCycle} · Next{' '}
                        {formatDisplayDate(sub.nextRenewalDate, 'd MMM yyyy')} ·{' '}
                        <span
                          className={
                            sub.status === 'paused'
                              ? 'text-[#949D96]'
                              : days <= 3
                              ? 'text-[#D8B26E] font-medium'
                              : 'text-[#A5D882]'
                          }
                        >
                          {dueLabel}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#EFEAE0]">
                      {formatMoney(sub.amount, currency)}
                    </span>
                    {sub.status === 'active' && (
                      <button
                        type="button"
                        disabled={payingId === sub.id}
                        onClick={() => handleMarkPaid(sub)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#A5D882] border border-[#9AD174]/45 rounded-lg hover:bg-[#9AD174] hover:text-[#121A14] transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{payingId === sub.id ? 'Logging...' : 'Mark Paid'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onToggleStatus(sub.id, sub.status === 'active' ? 'paused' : 'active')
                      }
                      aria-label={sub.status === 'active' ? `Pause ${sub.name}` : `Resume ${sub.name}`}
                      className="p-1.5 text-[#7E8880] hover:text-[#FFFFFF] rounded-md cursor-pointer"
                    >
                      {sub.status === 'active' ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(sub)}
                      aria-label={`Edit ${sub.name}`}
                      className="p-1.5 text-[#7E8880] hover:text-[#FFFFFF] rounded-md cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(sub.id)}
                      aria-label={`Delete ${sub.name}`}
                      className="p-1.5 text-[#7E8880] hover:text-[#E08365] rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Subscription modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#1C221E] border border-[#2B352F] rounded-2xl overflow-hidden border border-[#3B4940] animate-modal-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#2B352F] flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                {editing ? 'Edit Subscription' : 'Add Subscription'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#949D96] hover:bg-[#262F29] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#CBC4B7]">Service Name</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Netflix, Spotify, JioFiber"
                  className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Amount ({currency})</label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Billing Cycle</label>
                  <select
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                    className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Next Renewal</label>
                  <input
                    type="date"
                    required
                    value={nextRenewalDate}
                    onChange={(e) => setNextRenewalDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#CBC4B7]">Payment Channel</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#CBC4B7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAutopay}
                  onChange={(e) => setIsAutopay(e.target.checked)}
                  className="rounded border-[#38453D]"
                />
                <span>UPI / Card Autopay mandate enabled</span>
              </label>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#CBC4B7]">Note</label>
                <input
                  type="text"
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional reminder"
                  className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#CBC4B7] border border-[#38453D] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Subscription'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
