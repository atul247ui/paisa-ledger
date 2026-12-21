import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DEFAULT_CATEGORY_BUDGETS,
  EXPENSE_CATEGORIES,
  type CurrencyCode,
  type UserProfile,
} from '@/src/types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSave: (updates: {
    displayName: string;
    monthlyBudget: number;
    currency: CurrencyCode;
    categoryBudgets: Record<string, number>;
  }) => Promise<void>;
}

export function SettingsModal({ open, onClose, profile, onSave }: SettingsModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [monthlyBudget, setMonthlyBudget] = useState(String(profile.monthlyBudget));
  const [currency, setCurrency] = useState<CurrencyCode>(profile.currency);
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName || '');
    setMonthlyBudget(String(profile.monthlyBudget || 65000));
    setCurrency(profile.currency || 'INR');
    const mapped: Record<string, string> = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const val = profile.categoryBudgets?.[cat] ?? DEFAULT_CATEGORY_BUDGETS[cat] ?? 0;
      mapped[cat] = val > 0 ? String(val) : '';
    }
    setCategoryBudgets(mapped);
  }, [open, profile]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const numericCaps: Record<string, number> = {};
      for (const [cat, raw] of Object.entries(categoryBudgets)) {
        const n = Number.parseFloat(raw);
        if (Number.isFinite(n) && n > 0) {
          numericCaps[cat] = Math.round(n);
        }
      }
      await onSave({
        displayName: displayName.trim() || 'Account Holder',
        monthlyBudget: Math.max(0, Number.parseFloat(monthlyBudget) || 0),
        currency,
        categoryBudgets: numericCaps,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Budget Settings"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#1C221E] border border-[#2B352F] rounded-2xl overflow-hidden border border-[#3B4940] animate-modal-reveal max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#2B352F] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#EFEAE0]">Budget Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#949D96] hover:bg-[#262F29] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#CBC4B7]">Display Name</label>
              <input
                type="text"
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#CBC4B7]">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#CBC4B7]">
              Overall Monthly Budget ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="100"
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
            />
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#CBC4B7]">
              Monthly Category Limits <span className="font-normal text-[#949D96]">(leave blank to skip)</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {EXPENSE_CATEGORIES.map((cat) => (
                <div key={cat} className="space-y-1">
                  <label className="block text-[11px] text-[#949D96]">{cat}</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    placeholder="No limit"
                    value={categoryBudgets[cat] || ''}
                    onChange={(e) =>
                      setCategoryBudgets((prev) => ({ ...prev, [cat]: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-[#2B352F] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#CBC4B7] border border-[#38453D] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
