import React, { useMemo, useState } from 'react';
import { differenceInMonths, isValid, parseISO } from 'date-fns';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { ChannelMark } from '@/src/components/ChannelMark';
import { formatDisplayDate, formatMoney, getTodayStr } from '@/src/lib/format';
import {
  GOAL_CATEGORIES,
  PAYMENT_METHOD_MAP,
  PAYMENT_METHODS,
  type CurrencyCode,
  type PaymentMethod,
  type SavingsGoal,
} from '@/src/types';
import type { SavingsGoalInput } from '@/src/lib/store';

const HORIZON_IMAGE = '/src/assets/images/savings_horizon_1797704894889.jpg';

interface SavingsGoalsViewProps {
  goals: SavingsGoal[];
  currency: CurrencyCode;
  onAdd: (input: SavingsGoalInput) => Promise<void>;
  onUpdate: (goalId: string, input: SavingsGoalInput) => Promise<void>;
  onContribute: (goal: SavingsGoal, delta: number) => Promise<void>;
  onDelete: (goalId: string) => Promise<void>;
}

export function SavingsGoalsView({
  goals,
  currency,
  onAdd,
  onUpdate,
  onContribute,
  onDelete,
}: SavingsGoalsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [contribGoalId, setContribGoalId] = useState<string | null>(null);
  const [contribAmount, setContribAmount] = useState('');

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetDate, setTargetDate] = useState(getTodayStr());
  const [category, setCategory] = useState<string>('Emergency Fund');
  const [fundingSource, setFundingSource] = useState<PaymentMethod>('bank');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const { totalSaved, totalTarget, pct } = useMemo(() => {
    const saved = goals.reduce((acc, g) => acc + g.currentAmount, 0);
    const target = goals.reduce((acc, g) => acc + g.targetAmount, 0);
    return {
      totalSaved: saved,
      totalTarget: target,
      pct: target > 0 ? Math.min(100, (saved / target) * 100) : 0,
    };
  }, [goals]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    setTargetDate(getTodayStr());
    setCategory('Emergency Fund');
    setFundingSource('bank');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (g: SavingsGoal) => {
    setEditing(g);
    setName(g.name);
    setTargetAmount(String(g.targetAmount));
    setCurrentAmount(String(g.currentAmount));
    setTargetDate(g.targetDate);
    setCategory(g.category);
    setFundingSource(g.fundingSource);
    setNote(g.note || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number.parseFloat(targetAmount);
    const current = Number.parseFloat(currentAmount) || 0;
    if (!name.trim() || !Number.isFinite(target) || target <= 0) return;
    setSaving(true);
    try {
      const payload: SavingsGoalInput = {
        name: name.trim(),
        targetAmount: target,
        currentAmount: Math.max(0, current),
        targetDate,
        category,
        fundingSource,
        note: note.trim(),
      };
      if (editing) await onUpdate(editing.id, payload);
      else await onAdd(payload);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleContribute = async (goal: SavingsGoal) => {
    const num = Number.parseFloat(contribAmount);
    if (!Number.isFinite(num) || num === 0) return;
    await onContribute(goal, num);
    setContribAmount('');
    setContribGoalId(null);
  };

  return (
    <div className="space-y-6">
      {/* Editorial banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[#2B352F] min-h-[190px] flex flex-col justify-end">
        <img
          src={HORIZON_IMAGE}
          alt="Serene minimalist room overlooking calm ocean horizon"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 surface-scrim" />
        <div className="photo-overlay relative p-6 lg:p-8 flex flex-wrap items-end justify-between gap-6 text-white">
          <div className="space-y-2 max-w-lg">
            <p className="text-xs font-medium text-[#B8E19A]">Savings Milestones</p>
            <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
              {formatMoney(totalSaved, currency)} saved
            </h1>
            <p className="text-xs text-[#DDD7CB] tabular-nums">
              {totalTarget > 0
                ? `${Math.round(pct)}% of ${formatMoney(totalTarget, currency)} combined goal target`
                : 'Create your first savings target to track monthly progress'}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="btn-primary px-4 py-2.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Goal</span>
          </button>
        </div>
      </section>

      {goals.length === 0 ? (
        <section className="bg-[#1C221E] border border-[#2B352F] rounded-xl py-12 px-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#EFEAE0]">No savings goals yet</p>
          <p className="text-xs text-[#949D96] max-w-sm mx-auto">
            Set up targets for your emergency fund, travel plans, or upcoming purchases and log contributions over time.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 text-xs font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] cursor-pointer"
          >
            Create First Goal
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {goals.map((goal) => {
            const progress =
              goal.targetAmount > 0
                ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const parsedTarget = parseISO(goal.targetDate);
            const monthsLeft = isValid(parsedTarget)
              ? Math.max(1, differenceInMonths(parsedTarget, new Date()))
              : 1;
            const monthlyPace = remaining / monthsLeft;
            const isComplete = remaining <= 0;

            return (
              <div
                key={goal.id}
                className="card-elevated card-interactive rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[#949D96]">
                        {goal.category} · Target {formatDisplayDate(goal.targetDate, 'MMM yyyy')}
                      </p>
                      <h2 className="font-display text-base font-bold text-[#EFEAE0] truncate mt-0.5">
                        {goal.name}
                      </h2>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(goal)}
                        aria-label={`Edit ${goal.name}`}
                        className="p-1.5 text-[#7E8880] hover:text-[#FFFFFF] rounded-md cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(goal.id)}
                        aria-label={`Delete ${goal.name}`}
                        className="p-1.5 text-[#7E8880] hover:text-[#E08365] rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono text-xl font-bold tabular-nums text-[#EFEAE0]">
                        {formatMoney(goal.currentAmount, currency)}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#949D96]">
                        of {formatMoney(goal.targetAmount, currency)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#262F29] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bar-ok transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#949D96]">
                      <span className="font-medium text-[#A5D882] tabular-nums">
                        {isComplete ? 'Goal reached' : `${Math.round(progress)}% funded`}
                      </span>
                      {!isComplete && (
                        <span className="font-mono tabular-nums">
                          ~{formatMoney(Math.ceil(monthlyPace), currency)}/mo
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#262F29] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs text-[#949D96]">
                      <ChannelMark method={goal.fundingSource} className="w-4 h-4" />
                      <span>{PAYMENT_METHOD_MAP[goal.fundingSource].label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setContribGoalId(contribGoalId === goal.id ? null : goal.id);
                        setContribAmount('');
                      }}
                      className="text-xs font-semibold text-[#A5D882] hover:underline cursor-pointer"
                    >
                      {contribGoalId === goal.id ? 'Cancel' : '+ Add Funds'}
                    </button>
                  </div>

                  {contribGoalId === goal.id && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="1"
                        autoFocus
                        placeholder="Amount"
                        value={contribAmount}
                        onChange={(e) => setContribAmount(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleContribute(goal);
                        }}
                        className="flex-1 px-3 py-1.5 text-xs font-mono tabular-nums border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                      />
                      <button
                        type="button"
                        onClick={() => handleContribute(goal)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Goal modal */}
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
                {editing ? 'Edit Savings Goal' : 'New Savings Goal'}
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
                <label className="block text-xs font-semibold text-[#CBC4B7]">Goal Name</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Emergency Fund, Japan Trip"
                  className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Target ({currency})</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Saved So Far</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={currentAmount}
                    onChange={(e) => setCurrentAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Target Date</label>
                  <input
                    type="date"
                    required
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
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
                    {GOAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#CBC4B7]">Funding Source</label>
                <select
                  value={fundingSource}
                  onChange={(e) => setFundingSource(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#CBC4B7]">Note</label>
                <input
                  type="text"
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional"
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
                  {saving ? 'Saving...' : editing ? 'Save Goal' : 'Create Goal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
