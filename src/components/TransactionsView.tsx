import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { ChannelMark } from '@/src/components/ChannelMark';
import { exportTransactionsCsv, formatDisplayDate, formatMoney } from '@/src/lib/format';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHOD_MAP,
  PAYMENT_METHODS,
  type CurrencyCode,
  type PaymentMethod,
  type Transaction,
} from '@/src/types';

interface TransactionsViewProps {
  monthKey: string;
  transactions: Transaction[];
  currency: CurrencyCode;
  onOpenNew: () => void;
  onOpenQuickUpi: (channel?: 'paytm' | 'phonepe') => void;
  onOpenImport: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (txId: string) => void;
}

export function TransactionsView({
  monthKey,
  transactions,
  currency,
  onOpenNew,
  onOpenQuickUpi,
  onOpenImport,
  onEdit,
  onDelete,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | PaymentMethod>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');

  const allCategories = useMemo(
    () => Array.from(new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES])),
    []
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      for (const t of tx.tags || []) set.add(t);
    }
    return Array.from(set).sort();
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (channelFilter !== 'all' && tx.paymentMethod !== channelFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (tagFilter !== 'all' && !(tx.tags || []).includes(tagFilter)) return false;
      if (!q) return true;
      return (
        tx.title.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.referenceId.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        tx.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [transactions, search, typeFilter, channelFilter, categoryFilter, tagFilter]);

  const totals = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') inc += tx.amount;
      else exp += tx.amount;
    }
    return { inc, exp, net: inc - exp };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#EFEAE0]">
            Transactions Ledger
          </h1>
          <p className="text-sm text-[#949D96]">
            Filter by category, payment channel, or custom tag
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportTransactionsCsv(filtered, `paisaledger-${monthKey}.csv`)}
            disabled={filtered.length === 0}
            className="px-3.5 py-2 text-xs font-semibold text-[#CBC4B7] bg-[#1C221E] border border-[#38453D] rounded-lg hover:bg-[#232B26] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="px-3.5 py-2 text-xs font-semibold text-[#A5D882] bg-[#1C221E] border border-[#9AD174]/45 rounded-lg hover:bg-[#1F382B] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import UPI</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenQuickUpi('paytm')}
            className="btn-paytm px-3.5 py-2 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Quick UPI</span>
          </button>
          <button
            type="button"
            onClick={onOpenNew}
            className="btn-primary px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Entry</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="card-elevated rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#7E8880] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, UTR, tag, or note"
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
            />
          </div>

          <div className="md:col-span-3 grid grid-cols-3 gap-1 p-1 bg-[#232B26] rounded-lg">
            {(['all', 'expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  typeFilter === t
                    ? 'bg-[#1C221E] text-[#EFEAE0] border border-[#3B4940]'
                    : 'text-[#949D96] hover:text-[#FFFFFF]'
                }`}
              >
                {t === 'all' ? 'All' : t === 'expense' ? 'Expenses' : 'Income'}
              </button>
            ))}
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'all' | PaymentMethod)}
            aria-label="Filter by payment channel"
            className="md:col-span-2 px-3 py-2 text-xs font-medium border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
          >
            <option value="all">All Channels</option>
            {PAYMENT_METHODS.map((pm) => (
              <option key={pm.id} value={pm.id}>
                {pm.label}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="md:col-span-3 px-3 py-2 text-xs font-medium border border-[#38453D] rounded-lg bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
          >
            <option value="all">All Categories</option>
            {allCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#262F29]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#949D96]">Filtered:</span>
            <span className="font-mono font-semibold tabular-nums text-[#EFEAE0]">
              {filtered.length} rows
            </span>
            <span className="text-[#CBC4B7]">·</span>
            <span className="font-mono tabular-nums text-[#A5D882]">
              +{formatMoney(totals.inc, currency)}
            </span>
            <span className="text-[#CBC4B7]">·</span>
            <span className="font-mono tabular-nums text-[#E08365]">
              -{formatMoney(totals.exp, currency)}
            </span>
          </div>

          {allTags.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="tag-filter-select" className="text-xs text-[#949D96]">
                Tag:
              </label>
              <select
                id="tag-filter-select"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="px-2 py-1 text-xs border border-[#2B352F] rounded-md bg-[#1C221E] focus:outline-none focus:border-[#9AD174]"
              >
                <option value="all">All Tags</option>
                {allTags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* High-density table */}
      <section className="bg-[#1C221E] border border-[#2B352F] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[#CBC4B7]">No matching transactions</p>
            <p className="text-xs text-[#949D96]">
              Try adjusting your filters or log a new Paytm, PhonePe, bank, or cash entry.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#232B26] border-b border-[#2B352F] text-xs font-semibold text-[#949D96]">
                  <th className="py-3 pl-5 pr-3">Merchant / Description</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Channel</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 pl-3 pr-5 text-right w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262F29]">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#232B26] transition-colors text-sm">
                    <td className="py-3 pl-5 pr-3 min-w-[220px]">
                      <p className="font-semibold text-[#EFEAE0]">{tx.title}</p>
                      <p className="text-xs text-[#949D96]">
                        {tx.referenceId && (
                          <span className="font-mono mr-1.5">Ref {tx.referenceId}</span>
                        )}
                        {tx.tags.length > 0 && (
                          <span className="text-[#A5D882]">
                            {tx.tags.map((t) => `#${t}`).join(' ')}
                          </span>
                        )}
                        {!tx.referenceId && tx.tags.length === 0 && (tx.note || '—')}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#CBC4B7] whitespace-nowrap">
                      {tx.category}
                      {tx.isCashback && ' · Cashback'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 text-xs text-[#CBC4B7]">
                        <ChannelMark method={tx.paymentMethod} className="w-5 h-5" />
                        <span>{tx.paymentSubType || PAYMENT_METHOD_MAP[tx.paymentMethod].label}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs font-mono tabular-nums text-[#949D96] whitespace-nowrap">
                      {formatDisplayDate(tx.date, 'd MMM yyyy')}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        tx.type === 'income' ? 'text-[#A5D882]' : 'text-[#EFEAE0]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatMoney(tx.amount, currency)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          aria-label={`Edit ${tx.title}`}
                          className="p-1.5 text-[#7E8880] hover:text-[#FFFFFF] rounded-md cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(tx.id)}
                          aria-label={`Delete ${tx.title}`}
                          className="p-1.5 text-[#7E8880] hover:text-[#E08365] rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
