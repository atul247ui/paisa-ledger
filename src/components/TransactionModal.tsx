import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHOD_MAP,
  PAYMENT_METHODS,
  type CurrencyCode,
  type PaymentMethod,
  type Transaction,
  type TransactionType,
} from '@/src/types';
import { getTodayStr, sanitizeTags } from '@/src/lib/format';
import type { TransactionInput } from '@/src/lib/store';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: TransactionInput, editId?: string) => Promise<void>;
  currency: CurrencyCode;
  editing?: Transaction | null;
}

export function TransactionModal({
  open,
  onClose,
  onSubmit,
  currency,
  editing,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank');
  const [paymentSubType, setPaymentSubType] = useState<string>('Direct UPI');
  const [referenceId, setReferenceId] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [note, setNote] = useState('');
  const [isCashback, setIsCashback] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setType(editing.type);
      setAmount(String(editing.amount));
      setTitle(editing.title);
      setCategory(editing.category);
      setPaymentMethod(editing.paymentMethod);
      setPaymentSubType(editing.paymentSubType || PAYMENT_METHOD_MAP[editing.paymentMethod].subTypes[0]);
      setReferenceId(editing.referenceId || '');
      setDate(editing.date);
      setNote(editing.note || '');
      setIsCashback(editing.isCashback);
      setTags(editing.tags || []);
      setTagDraft('');
    } else {
      setType('expense');
      setAmount('');
      setTitle('');
      setCategory('Food & Dining');
      setPaymentMethod('bank');
      setPaymentSubType('Direct UPI');
      setReferenceId('');
      setDate(getTodayStr());
      setNote('');
      setIsCashback(false);
      setTags([]);
      setTagDraft('');
    }
  }, [open, editing]);

  if (!open) return null;

  const categories = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#/, '').slice(0, 24);
    if (!cleaned) return;
    setTags((prev) => sanitizeTags([...prev, cleaned]));
    setTagDraft('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (!title.trim()) {
      setError('Enter a description or merchant name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(
        {
          type,
          amount: num,
          title: title.trim(),
          category,
          paymentMethod,
          paymentSubType,
          referenceId: referenceId.trim(),
          tags: sanitizeTags([...tags, ...(tagDraft.trim() ? [tagDraft] : [])]),
          date,
          note: note.trim(),
          isCashback: type === 'income' && isCashback,
        },
        editing?.id
      );
      onClose();
    } catch {
      setError('Could not save this transaction. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'Edit transaction' : 'Add transaction'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#1C221E] border border-[#2B352F] rounded-2xl overflow-hidden border border-[#3B4940] animate-modal-reveal max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#2B352F] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#EFEAE0]">
            {editing ? 'Edit Transaction' : 'Log Transaction'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#949D96] hover:bg-[#262F29] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#232B26] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setType('expense');
                setIsCashback(false);
                if (!EXPENSE_CATEGORIES.includes(category as (typeof EXPENSE_CATEGORIES)[number])) {
                  setCategory('Food & Dining');
                }
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                type === 'expense' ? 'bg-[#1C221E] text-[#E08365] border border-[#3B4940]' : 'text-[#949D96]'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setType('income');
                if (!INCOME_CATEGORIES.includes(category as (typeof INCOME_CATEGORIES)[number])) {
                  setCategory('Salary');
                }
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                type === 'income' ? 'bg-[#1C221E] text-[#A5D882] border border-[#3B4940]' : 'text-[#949D96]'
              }`}
            >
              Income
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="tx-amount" className="block text-xs font-semibold text-[#CBC4B7]">
                Amount ({currency})
              </label>
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="tx-date" className="block text-xs font-semibold text-[#CBC4B7]">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tx-title" className="block text-xs font-semibold text-[#CBC4B7]">
              Merchant / Description
            </label>
            <input
              id="tx-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Monthly Rent, Salary, Groceries"
              className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="tx-category" className="block text-xs font-semibold text-[#CBC4B7]">
                Category
              </label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="tx-method" className="block text-xs font-semibold text-[#CBC4B7]">
                Payment Channel
              </label>
              <select
                id="tx-method"
                value={paymentMethod}
                onChange={(e) => {
                  const next = e.target.value as PaymentMethod;
                  setPaymentMethod(next);
                  setPaymentSubType(PAYMENT_METHOD_MAP[next].subTypes[0]);
                }}
                className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {pm.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="tx-subtype" className="block text-xs font-semibold text-[#CBC4B7]">
                Account / Wallet Sub-Type
              </label>
              <select
                id="tx-subtype"
                value={paymentSubType}
                onChange={(e) => setPaymentSubType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
              >
                {PAYMENT_METHOD_MAP[paymentMethod].subTypes.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="tx-ref" className="block text-xs font-semibold text-[#CBC4B7]">
                Reference / UTR ID
              </label>
              <input
                id="tx-ref"
                type="text"
                maxLength={64}
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 text-xs font-mono border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tx-tags" className="block text-xs font-semibold text-[#CBC4B7]">
              Tags
            </label>
            <div className="flex gap-2">
              <input
                id="tx-tags"
                type="text"
                maxLength={24}
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag(tagDraft);
                  }
                }}
                placeholder="Add custom tag"
                className="flex-1 px-3 py-2 text-sm border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
              <button
                type="button"
                onClick={() => addTag(tagDraft)}
                className="px-3 py-2 text-xs font-semibold border border-[#38453D] rounded-lg hover:bg-[#232B26] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTags((prev) => prev.filter((item) => item !== t))}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-[#A5D882] bg-[#9AD174]/15 rounded-md cursor-pointer"
                  >
                    <span>#{t}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {type === 'income' && (
            <label className="flex items-center gap-2 text-xs text-[#CBC4B7] cursor-pointer">
              <input
                type="checkbox"
                checked={isCashback}
                onChange={(e) => setIsCashback(e.target.checked)}
                className="rounded border-[#38453D]"
              />
              <span>Mark as cashback or reward</span>
            </label>
          )}

          <div className="space-y-1.5">
            <label htmlFor="tx-note" className="block text-xs font-semibold text-[#CBC4B7]">
              Note
            </label>
            <textarea
              id="tx-note"
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note"
              className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-[#E08365]" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#CBC4B7] border border-[#38453D] rounded-lg hover:bg-[#232B26] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
