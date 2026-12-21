import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { PaytmMark, PhonePeMark } from '@/src/components/ChannelMark';
import { autoCategorize } from '@/src/lib/upiParser';
import { formatMoney, getTodayStr, sanitizeTags } from '@/src/lib/format';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHOD_MAP,
  QUICK_UPI_MERCHANTS,
  SUGGESTED_TAGS,
  type CurrencyCode,
  type PaymentMethod,
  type TransactionType,
} from '@/src/types';
import type { TransactionInput } from '@/src/lib/store';

interface QuickUpiModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: TransactionInput) => Promise<void>;
  currency: CurrencyCode;
  currentMonthExpense: number;
  monthlyBudget: number;
  defaultChannel?: 'paytm' | 'phonepe';
}

const AMOUNT_PRESETS = [100, 250, 500, 1000, 2500];

export function QuickUpiModal({
  open,
  onClose,
  onSubmit,
  currency,
  currentMonthExpense,
  monthlyBudget,
  defaultChannel = 'paytm',
}: QuickUpiModalProps) {
  const [channel, setChannel] = useState<'paytm' | 'phonepe'>(defaultChannel);
  const [subType, setSubType] = useState<string>(PAYMENT_METHOD_MAP[defaultChannel].subTypes[0]);
  const [type, setType] = useState<TransactionType>('expense');
  const [isCashback, setIsCashback] = useState(false);
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [date, setDate] = useState(getTodayStr());
  const [referenceId, setReferenceId] = useState('');
  const [note, setNote] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setChannel(defaultChannel);
      setSubType(PAYMENT_METHOD_MAP[defaultChannel].subTypes[0]);
      setDate(getTodayStr());
      setError(null);
    }
  }, [open, defaultChannel]);

  useEffect(() => {
    setSubType(PAYMENT_METHOD_MAP[channel].subTypes[0]);
  }, [channel]);

  const numericAmount = useMemo(() => {
    const n = Number.parseFloat(amount);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amount]);

  const projectedExpense = type === 'expense' ? currentMonthExpense + numericAmount : currentMonthExpense;
  const projectedRemaining = monthlyBudget - projectedExpense;
  const isOverBudget = monthlyBudget > 0 && projectedExpense > monthlyBudget;

  if (!open) return null;

  const categories = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  const handleMerchantChange = (val: string) => {
    setMerchant(val);
    if (val.trim().length >= 3) {
      const guess = autoCategorize(val, type);
      if (guess.confidence === 'high') {
        setCategory(guess.category);
        if (guess.isCashback) {
          setType('income');
          setIsCashback(true);
        }
      }
    }
  };

  const applyMerchantPreset = (preset: (typeof QUICK_UPI_MERCHANTS)[number]) => {
    setMerchant(preset.name);
    const nextType: TransactionType = preset.defaultType || 'expense';
    setType(nextType);
    setCategory(preset.category);
    setIsCashback(Boolean(preset.isCashback));
    setTags((prev) => sanitizeTags([...prev, preset.defaultTag]));
  };

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#/, '').slice(0, 24);
    if (!cleaned) return;
    setTags((prev) => sanitizeTags([...prev, cleaned]));
    setTagDraft('');
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagDraft);
    }
  };

  const removeTag = (target: string) => {
    setTags((prev) => prev.filter((t) => t !== target));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (!merchant.trim()) {
      setError('Enter a merchant or recipient name.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const finalTags = sanitizeTags([...tags, ...(tagDraft.trim() ? [tagDraft] : [])]);
      await onSubmit({
        type,
        amount: numericAmount,
        title: merchant.trim(),
        category,
        paymentMethod: channel as PaymentMethod,
        paymentSubType: subType,
        referenceId: referenceId.trim(),
        tags: finalTags,
        date,
        note: note.trim(),
        isCashback: type === 'income' && isCashback,
      });
      setAmount('');
      setMerchant('');
      setReferenceId('');
      setNote('');
      setTags([]);
      setTagDraft('');
      setIsCashback(false);
      onClose();
    } catch {
      setError('Could not save this transaction. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const isPaytm = channel === 'paytm';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Paytm and PhonePe Entry"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#1C221E] border border-[#2B352F] rounded-2xl overflow-hidden border border-[#3B4940] animate-modal-reveal max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Brand-subtle header */}
        <div
          className={`px-6 py-4 border-b border-[#2B352F] flex items-center justify-between gap-4 ${
            isPaytm ? 'surface-paytm-subtle' : 'surface-phonepe-subtle'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {isPaytm ? <PaytmMark className="w-7 h-7 shrink-0" /> : <PhonePeMark className="w-7 h-7 shrink-0" />}
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#EFEAE0] truncate">
                Quick UPI Entry
              </h2>
              <p className="text-xs text-[#949D96] truncate">
                Log a {isPaytm ? 'Paytm' : 'PhonePe'} payment and update monthly totals immediately
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick UPI modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#949D96] hover:bg-[#28332C] hover:text-[#EFEAE0] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-5">
          {/* Channel Switch + Sub-Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#141916] border border-[#2B352F] rounded-lg">
              <button
                type="button"
                onClick={() => setChannel('paytm')}
                className={`flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  isPaytm
                    ? 'bg-[#1C2E39] text-[#84C0E2]'
                    : 'text-[#949D96] hover:text-[#EFEAE0]'
                }`}
              >
                <PaytmMark className="w-4 h-4" />
                <span>Paytm</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel('phonepe')}
                className={`flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  !isPaytm
                    ? 'bg-[#2C2438] text-[#BFAAD9]'
                    : 'text-[#949D96] hover:text-[#FFFFFF]'
                }`}
              >
                <PhonePeMark className="w-4 h-4" />
                <span>PhonePe</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 bg-[#232B26] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setType('expense');
                  setIsCashback(false);
                  if (!EXPENSE_CATEGORIES.includes(category as (typeof EXPENSE_CATEGORIES)[number])) {
                    setCategory('Food & Dining');
                  }
                }}
                className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  type === 'expense'
                    ? 'bg-[#1C221E] text-[#E08365] border border-[#3B4940]'
                    : 'text-[#949D96] hover:text-[#FFFFFF]'
                }`}
              >
                Paid
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('income');
                  setIsCashback(false);
                  if (!INCOME_CATEGORIES.includes(category as (typeof INCOME_CATEGORIES)[number])) {
                    setCategory('Refund');
                  }
                }}
                className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  type === 'income' && !isCashback
                    ? 'bg-[#1C221E] text-[#A5D882] border border-[#3B4940]'
                    : 'text-[#949D96] hover:text-[#FFFFFF]'
                }`}
              >
                Received
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('income');
                  setIsCashback(true);
                  setCategory('Cashback & Rewards');
                  if (!merchant) setMerchant(`${isPaytm ? 'Paytm' : 'PhonePe'} Cashback`);
                }}
                className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  type === 'income' && isCashback
                    ? 'bg-[#1C221E] text-[#4ADE80] border border-[#3B4940]'
                    : 'text-[#949D96] hover:text-[#FFFFFF]'
                }`}
              >
                Cashback
              </button>
            </div>
          </div>

          {/* Sub-type selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {PAYMENT_METHOD_MAP[channel].subTypes.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setSubType(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  subType === st
                    ? isPaytm
                      ? 'border-[#5FA8D3] bg-[#1C2E39] text-[#84C0E2]'
                      : 'border-[#9F86C0] bg-[#272031] text-[#BFAAD9]'
                    : 'border-[#2B352F] bg-[#1C221E] text-[#949D96] hover:text-[#FFFFFF]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Amount input + Quick presets */}
          <div className="space-y-2.5">
            <label htmlFor="quick-upi-amount" className="block text-xs font-semibold text-[#CBC4B7]">
              Amount ({currency})
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-mono text-2xl font-medium text-[#949D96]">
                {currency === 'INR' ? '₹' : '$'}
              </span>
              <input
                id="quick-upi-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-11 pr-4 py-3 text-3xl font-mono font-semibold tabular-nums text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-xl focus:outline-none focus:border-[#9AD174] focus:bg-[#232B26] transition-colors"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {AMOUNT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className="px-2.5 py-1 text-xs font-mono tabular-nums font-medium border border-[#2B352F] rounded-md text-[#CBC4B7] hover:border-[#9AD174] hover:text-[#A5D882] transition-colors cursor-pointer"
                >
                  {formatMoney(preset, currency)}
                </button>
              ))}
            </div>
          </div>

          {/* Merchant + Quick Merchant Buttons */}
          <div className="space-y-2.5">
            <label htmlFor="quick-upi-merchant" className="block text-xs font-semibold text-[#CBC4B7]">
              Merchant / Recipient
            </label>
            <input
              id="quick-upi-merchant"
              type="text"
              maxLength={120}
              placeholder="e.g., Swiggy, Blinkit, Local Chai Shop, Rahul"
              value={merchant}
              onChange={(e) => handleMerchantChange(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174] transition-colors"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_UPI_MERCHANTS.map((m) => (
                <button
                  key={m.name}
                  type="button"
                  onClick={() => applyMerchantPreset(m)}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    merchant === m.name
                      ? 'border-[#9AD174] bg-[#9AD174]/15 text-[#A5D882] font-medium'
                      : 'border-[#2B352F] text-[#949D96] hover:text-[#FFFFFF] hover:border-[#38453D]'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          {/* Category & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="quick-upi-category" className="block text-xs font-semibold text-[#CBC4B7]">
                Category
              </label>
              <select
                id="quick-upi-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 text-sm text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="quick-upi-date" className="block text-xs font-semibold text-[#CBC4B7]">
                Date
              </label>
              <input
                id="quick-upi-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
            </div>
          </div>

          {/* Custom Tags */}
          <div className="space-y-2">
            <label htmlFor="quick-upi-tags" className="block text-xs font-semibold text-[#CBC4B7]">
              Custom Tags <span className="font-normal text-[#949D96]">(up to 8, press Enter to add)</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="quick-upi-tags"
                type="text"
                maxLength={24}
                placeholder="e.g., office, split, dinner"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={handleTagKeyDown}
                className="flex-1 px-3 py-2 text-sm text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
              <button
                type="button"
                onClick={() => addTag(tagDraft)}
                className="px-3 py-2 text-xs font-semibold text-[#EFEAE0] border border-[#38453D] rounded-lg hover:bg-[#232B26] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => removeTag(tag)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#A5D882] bg-[#9AD174]/15 rounded-md hover:bg-[#9AD174]/25 cursor-pointer"
                  >
                    <span>#{tag}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              {SUGGESTED_TAGS.slice(0, 6).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => addTag(t)}
                  className="text-xs text-[#949D96] hover:text-[#A5D882] transition-colors cursor-pointer"
                >
                  +{t}
                </button>
              ))}
            </div>
          </div>

          {/* Reference ID + Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="quick-upi-ref" className="block text-xs font-semibold text-[#CBC4B7]">
                UTR / Ref ID <span className="font-normal text-[#949D96]">(optional)</span>
              </label>
              <input
                id="quick-upi-ref"
                type="text"
                maxLength={64}
                placeholder="12-digit UPI ref"
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="quick-upi-note" className="block text-xs font-semibold text-[#CBC4B7]">
                Note <span className="font-normal text-[#949D96]">(optional)</span>
              </label>
              <input
                id="quick-upi-note"
                type="text"
                maxLength={300}
                placeholder="Short memo"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3 py-2 text-sm text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
            </div>
          </div>

          {/* Live Monthly Total Impact */}
          <div className="rounded-xl bg-[#232B26] border border-[#2B352F] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#949D96]">Updated monthly expense</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-[#EFEAE0]">
                {formatMoney(currentMonthExpense, currency)}{' '}
                {type === 'expense' && numericAmount > 0 && (
                  <>
                    <span className="text-[#7E8880]">→</span>{' '}
                    <span className={isOverBudget ? 'text-[#E08365]' : 'text-[#A5D882]'}>
                      {formatMoney(projectedExpense, currency)}
                    </span>
                  </>
                )}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#949D96]">
                {isOverBudget ? 'Over monthly budget' : 'Budget remaining'}
              </p>
              <p
                className={`font-mono text-sm font-semibold tabular-nums ${
                  isOverBudget ? 'text-[#E08365]' : 'text-[#A5D882]'
                }`}
              >
                {formatMoney(Math.abs(projectedRemaining), currency)}
              </p>
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-[#E08365]" role="alert">
              {error}
            </p>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-[#CBC4B7] border border-[#38453D] rounded-lg hover:bg-[#232B26] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-5 py-2.5 text-sm font-semibold text-white rounded-lg inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 ${
                isPaytm ? 'btn-paytm' : 'btn-phonepe'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Saving...'
                  : `Log ${isPaytm ? 'Paytm' : 'PhonePe'} ${type === 'income' ? 'Credit' : 'Payment'}`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
