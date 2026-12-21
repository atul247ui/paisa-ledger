import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  HandCoins,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ChannelMark } from '@/src/components/ChannelMark';
import { formatDisplayDate, formatMoney, getTodayStr } from '@/src/lib/format';
import {
  computeFriendBalances,
  type FriendInput,
  type SettlementParams,
  type SplitBillBatchParams,
} from '@/src/lib/store';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  type CurrencyCode,
  type Friend,
  type PaymentMethod,
  type SplitDirection,
  type SplitEntry,
} from '@/src/types';

interface SplitBillsViewProps {
  friends: Friend[];
  splitEntries: SplitEntry[];
  currency: CurrencyCode;
  onAddFriend: (input: FriendInput) => Promise<string>;
  onUpdateFriend: (friendId: string, input: FriendInput) => Promise<void>;
  onDeleteFriend: (friendId: string, relatedEntryIds: string[]) => Promise<void>;
  onRecordSplitBill: (params: SplitBillBatchParams) => Promise<number>;
  onRecordSettlement: (params: SettlementParams) => Promise<void>;
  onDeleteSplitEntry: (entryId: string) => Promise<void>;
}

export function SplitBillsView({
  friends,
  splitEntries,
  currency,
  onAddFriend,
  onUpdateFriend,
  onDeleteFriend,
  onRecordSplitBill,
  onRecordSettlement,
  onDeleteSplitEntry,
}: SplitBillsViewProps) {
  const [selectedFriendId, setSelectedFriendId] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Friend modal state
  const [friendModalOpen, setFriendModalOpen] = useState(false);
  const [editingFriend, setEditingFriend] = useState<Friend | null>(null);
  const [friendName, setFriendName] = useState('');
  const [friendUpi, setFriendUpi] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [friendNote, setFriendNote] = useState('');
  const [savingFriend, setSavingFriend] = useState(false);

  // Delete friend confirmation modal
  const [confirmDeleteFriend, setConfirmDeleteFriend] = useState<Friend | null>(null);

  // Split bill modal state
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [direction, setDirection] = useState<SplitDirection>('they_owe');
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billCategory, setBillCategory] = useState('Food & Dining');
  const [billMethod, setBillMethod] = useState<PaymentMethod>('paytm');
  const [billDate, setBillDate] = useState(getTodayStr());
  const [billNote, setBillNote] = useState('');
  const [splitMode, setSplitMode] = useState<'equal' | 'custom'>('equal');
  const [includeMe, setIncludeMe] = useState(true);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [customShares, setCustomShares] = useState<Record<string, string>>({});
  const [txLogMode, setTxLogMode] = useState<'my_share' | 'full' | 'none'>('my_share');
  const [inlineFriendName, setInlineFriendName] = useState('');
  const [addingInlineFriend, setAddingInlineFriend] = useState(false);
  const [savingSplit, setSavingSplit] = useState(false);
  const [splitError, setSplitError] = useState<string | null>(null);

  // Settle up modal state
  const [settleFriend, setSettleFriend] = useState<Friend | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('paytm');
  const [settleDate, setSettleDate] = useState(getTodayStr());
  const [settleNote, setSettleNote] = useState('');
  const [settleLogTx, setSettleLogTx] = useState(true);
  const [savingSettle, setSavingSettle] = useState(false);

  const { balances, totalOwedToYou, totalYouOwe, netBalance } = useMemo(
    () => computeFriendBalances(friends, splitEntries),
    [friends, splitEntries]
  );

  const sortedFriends = useMemo(
    () =>
      [...friends].sort((a, b) => {
        const diff = Math.abs(balances[b.id] || 0) - Math.abs(balances[a.id] || 0);
        if (Math.abs(diff) > 0.01) return diff;
        return a.name.localeCompare(b.name);
      }),
    [friends, balances]
  );

  const filteredEntries = useMemo(
    () =>
      splitEntries
        .filter((e) => selectedFriendId === 'all' || e.friendId === selectedFriendId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [splitEntries, selectedFriendId]
  );

  // Live preview of split calculations inside Split Bill modal
  const numericTotal = Math.max(0, Number.parseFloat(billAmount) || 0);
  const activeParticipantCount =
    pickedIds.length + (direction === 'they_owe' && includeMe ? 1 : 0);

  const computedShares = useMemo(() => {
    const out: Record<string, number> = {};
    if (pickedIds.length === 0) return out;
    if (splitMode === 'equal') {
      const divisor = Math.max(1, activeParticipantCount);
      const perPerson = Math.round((numericTotal / divisor) * 100) / 100;
      pickedIds.forEach((id) => {
        out[id] = perPerson;
      });
    } else {
      pickedIds.forEach((id) => {
        out[id] = Math.max(0, Math.round((Number.parseFloat(customShares[id] || '0') || 0) * 100) / 100);
      });
    }
    return out;
  }, [pickedIds, splitMode, numericTotal, activeParticipantCount, customShares]);

  const friendsSum = useMemo(
    () => Object.values(computedShares).reduce((sum, v) => sum + v, 0),
    [computedShares]
  );

  const mySharePreview = useMemo(() => {
    if (direction === 'i_owe') {
      return Math.round(friendsSum * 100) / 100;
    }
    if (!includeMe) return 0;
    return Math.max(0, Math.round((numericTotal - friendsSum) * 100) / 100);
  }, [direction, includeMe, numericTotal, friendsSum]);

  const openNewFriend = () => {
    setEditingFriend(null);
    setFriendName('');
    setFriendUpi('');
    setFriendPhone('');
    setFriendNote('');
    setFriendModalOpen(true);
  };

  const openEditFriend = (f: Friend) => {
    setEditingFriend(f);
    setFriendName(f.name);
    setFriendUpi(f.upiId);
    setFriendPhone(f.phone);
    setFriendNote(f.note);
    setFriendModalOpen(true);
  };

  const handleSaveFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendName.trim()) return;
    setSavingFriend(true);
    try {
      const payload: FriendInput = {
        name: friendName.trim(),
        upiId: friendUpi.trim(),
        phone: friendPhone.trim(),
        note: friendNote.trim(),
      };
      if (editingFriend) {
        await onUpdateFriend(editingFriend.id, payload);
      } else {
        await onAddFriend(payload);
      }
      setFriendModalOpen(false);
    } finally {
      setSavingFriend(false);
    }
  };

  const openSplitModal = (
    initialDirection: SplitDirection = 'they_owe',
    preselectFriendId?: string
  ) => {
    setDirection(initialDirection);
    setBillTitle('');
    setBillAmount('');
    setBillCategory('Food & Dining');
    setBillMethod('paytm');
    setBillDate(getTodayStr());
    setBillNote('');
    setSplitMode(initialDirection === 'i_owe' ? 'custom' : 'equal');
    setIncludeMe(initialDirection === 'they_owe');
    setPickedIds(
      preselectFriendId
        ? [preselectFriendId]
        : friends.length === 1
        ? [friends[0].id]
        : []
    );
    setCustomShares({});
    setTxLogMode('my_share');
    setInlineFriendName('');
    setSplitError(null);
    setSplitModalOpen(true);
  };

  const handleInlineAddFriend = async () => {
    const trimmed = inlineFriendName.trim();
    if (!trimmed) return;
    setAddingInlineFriend(true);
    try {
      const newId = await onAddFriend({ name: trimmed, upiId: '', phone: '', note: '' });
      setPickedIds((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
      setInlineFriendName('');
    } finally {
      setAddingInlineFriend(false);
    }
  };

  const handleToggleFriendPick = (friendId: string) => {
    setPickedIds((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId]
    );
  };

  const handleSaveSplitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setSplitError(null);

    if (!billTitle.trim()) {
      setSplitError('Enter a short bill name (for example, "Dinner at Toit").');
      return;
    }
    if (pickedIds.length === 0) {
      setSplitError('Select at least one friend to split with.');
      return;
    }

    const shares = pickedIds
      .map((id) => {
        const friend = friends.find((f) => f.id === id);
        return {
          friendId: id,
          friendName: friend?.name || 'Friend',
          amount: computedShares[id] || 0,
        };
      })
      .filter((s) => s.amount > 0);

    if (shares.length === 0) {
      setSplitError('Enter a valid amount greater than zero.');
      return;
    }

    let logTxAmount = 0;
    if (txLogMode === 'my_share') {
      logTxAmount = mySharePreview;
    } else if (txLogMode === 'full' && direction === 'they_owe') {
      logTxAmount = numericTotal;
    }

    setSavingSplit(true);
    try {
      await onRecordSplitBill({
        title: billTitle.trim(),
        totalBillAmount: direction === 'i_owe' ? friendsSum : numericTotal,
        direction,
        category: billCategory,
        paymentMethod: billMethod,
        date: billDate,
        note: billNote.trim(),
        shares,
        logTransactionAmount: logTxAmount > 0 ? logTxAmount : undefined,
      });
      setSplitModalOpen(false);
    } finally {
      setSavingSplit(false);
    }
  };

  const openSettleModal = (f: Friend) => {
    const bal = balances[f.id] || 0;
    setSettleFriend(f);
    setSettleAmount(String(Math.round(Math.abs(bal) * 100) / 100));
    setSettleMethod('paytm');
    setSettleDate(getTodayStr());
    setSettleNote('');
    setSettleLogTx(true);
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleFriend) return;
    const bal = balances[settleFriend.id] || 0;
    const amt = Number.parseFloat(settleAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    setSavingSettle(true);
    try {
      await onRecordSettlement({
        friendId: settleFriend.id,
        friendName: settleFriend.name,
        direction: bal >= 0 ? 'they_owe' : 'i_owe',
        amount: amt,
        paymentMethod: settleMethod,
        date: settleDate,
        note: settleNote.trim(),
        logToTransactions: settleLogTx,
      });
      setSettleFriend(null);
    } finally {
      setSavingSettle(false);
    }
  };

  const handleCopyReminder = async (f: Friend, amount: number) => {
    const msg = `Hi ${f.name}, quick reminder to settle ${formatMoney(amount, currency)} for our shared bills in PaisaLedger.`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(f.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === f.id ? null : prev)), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#EFEAE0]">
            Split Bills &amp; Friends
          </h1>
          <p className="text-sm text-[#949D96]">
            Split meals and shared bills, track who owes whom, and settle balances via UPI
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openNewFriend}
            className="px-3.5 py-2 text-xs font-semibold text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded-lg hover:bg-[#232B26] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add Friend</span>
          </button>
          <button
            type="button"
            onClick={() => openSplitModal('i_owe')}
            className="px-3.5 py-2 text-xs font-semibold text-[#E08365] bg-[#1C221E] border border-[#D97757]/45 rounded-lg hover:bg-[#2B221E] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <HandCoins className="w-3.5 h-3.5" />
            <span>Log I Owe</span>
          </button>
          <button
            type="button"
            onClick={() => openSplitModal('they_owe')}
            className="btn-primary px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Split Bill</span>
          </button>
        </div>
      </div>

      {/* Balance KPI strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-obsidian rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#C5D1C8]">Net Friend Balance</p>
          <p
            className={`font-display text-2xl font-bold tabular-nums tracking-tight ${
              netBalance > 0
                ? 'text-[#A5D882]'
                : netBalance < 0
                ? 'text-[#E69A82]'
                : 'text-[#EFEAE0]'
            }`}
          >
            {netBalance === 0
              ? formatMoney(0, currency)
              : formatMoney(netBalance, currency, netBalance > 0)}
          </p>
          <p className="text-xs text-[#C5D1C8]">
            {netBalance > 0.009
              ? 'Friends owe you more overall'
              : netBalance < -0.009
              ? 'You owe friends more overall'
              : 'All accounts are settled'}
          </p>
        </div>

        <div className="card-elevated rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#949D96]">Owed to You</p>
          <p className="font-display text-2xl font-bold tabular-nums tracking-tight text-[#A5D882]">
            {formatMoney(totalOwedToYou, currency)}
          </p>
          <p className="text-xs text-[#949D96]">
            {friends.filter((f) => (balances[f.id] || 0) > 0.009).length} friends to pay you back
          </p>
        </div>

        <div className="card-elevated rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#949D96]">You Owe</p>
          <p className="font-display text-2xl font-bold tabular-nums tracking-tight text-[#E08365]">
            {formatMoney(totalYouOwe, currency)}
          </p>
          <p className="text-xs text-[#949D96]">
            {friends.filter((f) => (balances[f.id] || 0) < -0.009).length} friends you owe
          </p>
        </div>
      </section>

      {/* Friends Accounts */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[#EFEAE0]">
            Friend Accounts ({friends.length})
          </h2>
          {friends.length > 0 && selectedFriendId !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedFriendId('all')}
              className="text-xs font-medium text-[#A5D882] hover:underline cursor-pointer"
            >
              Show all history
            </button>
          )}
        </div>

        {friends.length === 0 ? (
          <div className="card-elevated rounded-xl p-10 text-center space-y-3">
            <Users className="w-6 h-6 text-[#949D96] mx-auto" />
            <p className="text-sm font-semibold text-[#EFEAE0]">No friends added yet</p>
            <p className="text-xs text-[#949D96] max-w-md mx-auto">
              Add friends you share meals, rent, or trips with. Every split automatically updates their running balance and lets you track what you need to collect or pay back.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openNewFriend}
                className="btn-primary px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add First Friend</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sortedFriends.map((f) => {
              const bal = Math.round((balances[f.id] || 0) * 100) / 100;
              const theyOwe = bal > 0.009;
              const iOwe = bal < -0.009;
              const isSelected = selectedFriendId === f.id;
              const upiPayHref =
                iOwe && f.upiId
                  ? `upi://pay?pa=${encodeURIComponent(f.upiId)}&pn=${encodeURIComponent(f.name)}&am=${encodeURIComponent(String(Math.abs(bal)))}&cu=INR&tn=${encodeURIComponent('PaisaLedger Split Settlement')}`
                  : null;

              return (
                <div
                  key={f.id}
                  className={`rounded-xl p-5 flex flex-col justify-between gap-4 border transition-colors ${
                    isSelected
                      ? 'bg-[#212A24] border-[#9AD174]'
                      : 'bg-[#1C221E] border-[#2B352F] hover:border-[#415047]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedFriendId(isSelected ? 'all' : f.id)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <span className="w-9 h-9 rounded-lg bg-[#28332C] text-[#EFEAE0] font-display text-sm font-bold flex items-center justify-center shrink-0">
                          {f.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#EFEAE0] truncate">{f.name}</p>
                          <p className="text-xs text-[#949D96] truncate font-mono">
                            {f.upiId || f.phone || 'No UPI ID saved'}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditFriend(f)}
                          aria-label={`Edit ${f.name}`}
                          className="p-1.5 text-[#7E8880] hover:text-[#EFEAE0] rounded cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFriend(f)}
                          aria-label={`Remove ${f.name}`}
                          className="p-1.5 text-[#7E8880] hover:text-[#E08365] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 pt-1">
                      <span
                        className={`text-xs font-medium ${
                          theyOwe
                            ? 'text-[#A5D882]'
                            : iOwe
                            ? 'text-[#E08365]'
                            : 'text-[#949D96]'
                        }`}
                      >
                        {theyOwe ? 'Owes you' : iOwe ? 'You owe' : 'Settled up'}
                      </span>
                      <span
                        className={`font-display text-xl font-bold font-mono tabular-nums ${
                          theyOwe
                            ? 'text-[#A5D882]'
                            : iOwe
                            ? 'text-[#E08365]'
                            : 'text-[#CBC4B7]'
                        }`}
                      >
                        {formatMoney(Math.abs(bal), currency)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#262F29] flex flex-wrap items-center gap-2">
                    {theyOwe || iOwe ? (
                      <button
                        type="button"
                        onClick={() => openSettleModal(f)}
                        className="btn-primary px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Settle Up
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openSplitModal('they_owe', f.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#CBC4B7] border border-[#38453D] rounded-lg hover:bg-[#232B26] cursor-pointer whitespace-nowrap"
                      >
                        Split Bill
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openSplitModal('i_owe', f.id)}
                      className="px-2.5 py-1.5 text-xs font-medium text-[#CBC4B7] border border-[#2B352F] rounded-lg hover:bg-[#232B26] cursor-pointer whitespace-nowrap"
                    >
                      + I Owe
                    </button>

                    {theyOwe && (
                      <button
                        type="button"
                        onClick={() => handleCopyReminder(f, bal)}
                        className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-[#949D96] hover:text-[#EFEAE0] cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === f.id ? (
                          <Check className="w-3.5 h-3.5 text-[#A5D882]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === f.id ? 'Copied' : 'Remind'}</span>
                      </button>
                    )}

                    {upiPayHref && (
                      <a
                        href={upiPayHref}
                        className="ml-auto text-xs font-semibold text-[#84C0E2] hover:underline whitespace-nowrap"
                      >
                        Pay UPI
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Split & Settlement Activity Log */}
      <section className="bg-[#1C221E] border border-[#2B352F] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2B352F] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#EFEAE0]">
              Shared Bills &amp; Settlements
            </h2>
            <p className="text-xs text-[#949D96]">
              {selectedFriendId === 'all'
                ? 'All entries across every friend account'
                : `Filtered to ${friends.find((f) => f.id === selectedFriendId)?.name || 'Friend'}`}
            </p>
          </div>
          {friends.length > 0 && (
            <select
              value={selectedFriendId}
              onChange={(e) => setSelectedFriendId(e.target.value)}
              aria-label="Filter split history by friend"
              className="text-xs text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#9AD174]"
            >
              <option value="all">All Friends</option>
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {filteredEntries.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-[#949D96]">
            No shared bills or settlements recorded yet. Use <strong>Split Bill</strong> or{' '}
            <strong>Log I Owe</strong> to start tracking.
          </div>
        ) : (
          <div className="divide-y divide-[#262F29]">
            {filteredEntries.map((entry) => {
              const isSettlement = entry.entryKind === 'settlement';
              const positiveForMe = isSettlement
                ? entry.direction === 'i_owe'
                : entry.direction === 'they_owe';

              const statusLabel = isSettlement
                ? entry.direction === 'they_owe'
                  ? 'Paid you back'
                  : 'You paid back'
                : entry.direction === 'they_owe'
                ? 'Owes you'
                : 'You owe';

              return (
                <div
                  key={entry.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#232B26] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ChannelMark method={entry.paymentMethod} className="w-7 h-7 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#EFEAE0] truncate">
                        {entry.title}
                      </p>
                      <p className="text-xs text-[#949D96] truncate">
                        {entry.friendName} · {statusLabel} · {formatDisplayDate(entry.date, 'd MMM')}
                        {!isSettlement && entry.totalBillAmount > entry.amount
                          ? ` · Bill ${formatMoney(entry.totalBillAmount, currency)}`
                          : ''}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        isSettlement
                          ? 'text-[#CBC4B7]'
                          : positiveForMe
                          ? 'text-[#A5D882]'
                          : 'text-[#E08365]'
                      }`}
                    >
                      {isSettlement ? '' : positiveForMe ? '+' : '-'}
                      {formatMoney(entry.amount, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteSplitEntry(entry.id)}
                      aria-label={`Delete ${entry.title}`}
                      className="p-1.5 text-[#7E8880] hover:text-[#E08365] rounded cursor-pointer"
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

      {/* Add / Edit Friend Modal */}
      {friendModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingFriend ? 'Edit friend' : 'Add friend'}
          onClick={() => setFriendModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#1C221E] border border-[#3B4940] rounded-2xl overflow-hidden animate-modal-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#2B352F] flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                {editingFriend ? 'Edit Friend' : 'Add Friend'}
              </h2>
              <button
                type="button"
                onClick={() => setFriendModalOpen(false)}
                className="p-1.5 text-[#949D96] hover:text-[#EFEAE0] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFriend} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#CBC4B7]">Name</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  placeholder="e.g. Rohan Mehta"
                  className="w-full px-3 py-2 text-sm text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#CBC4B7]">
                  UPI ID (optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={friendUpi}
                  onChange={(e) => setFriendUpi(e.target.value)}
                  placeholder="rohan@ybl or rohan@paytm"
                  className="w-full px-3 py-2 text-sm font-mono text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#CBC4B7]">
                  Phone (optional)
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={friendPhone}
                  onChange={(e) => setFriendPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="w-full px-3 py-2 text-sm font-mono text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#CBC4B7]">
                  Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={friendNote}
                  onChange={(e) => setFriendNote(e.target.value)}
                  placeholder="Flatmate, college group, etc."
                  className="w-full px-3 py-2 text-sm text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFriendModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#CBC4B7] border border-[#38453D] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFriend}
                  className="btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {savingFriend ? 'Saving...' : editingFriend ? 'Save Changes' : 'Add Friend'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Split Bill / I Owe Modal */}
      {splitModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Split Bill"
          onClick={() => setSplitModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#1C221E] border border-[#3B4940] rounded-2xl overflow-hidden animate-modal-reveal max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#2B352F] flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                {direction === 'they_owe' ? 'Split a Bill' : 'Log Amount I Owe'}
              </h2>
              <button
                type="button"
                onClick={() => setSplitModalOpen(false)}
                className="p-1.5 text-[#949D96] hover:text-[#EFEAE0] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSplitBill} className="overflow-y-auto p-6 space-y-5">
              {/* Direction switch */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#232B26] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setDirection('they_owe');
                    setIncludeMe(true);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    direction === 'they_owe'
                      ? 'bg-[#1C221E] text-[#A5D882] border border-[#3B4940]'
                      : 'text-[#949D96] hover:text-[#EFEAE0]'
                  }`}
                >
                  I paid (they owe me)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirection('i_owe');
                    setSplitMode('custom');
                    setIncludeMe(false);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    direction === 'i_owe'
                      ? 'bg-[#1C221E] text-[#E08365] border border-[#3B4940]'
                      : 'text-[#949D96] hover:text-[#EFEAE0]'
                  }`}
                >
                  I owe a friend
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Description</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={billTitle}
                    onChange={(e) => setBillTitle(e.target.value)}
                    placeholder={direction === 'they_owe' ? 'Dinner at Toit' : 'Movie tickets'}
                    className="w-full px-3 py-2 text-sm text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
                {direction === 'they_owe' && (
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#CBC4B7]">
                      Total Bill ({currency})
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required={direction === 'they_owe'}
                      value={billAmount}
                      onChange={(e) => setBillAmount(e.target.value)}
                      placeholder="1800"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                    />
                  </div>
                )}
                {direction === 'i_owe' && (
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#CBC4B7]">Category</label>
                    <select
                      value={billCategory}
                      onChange={(e) => setBillCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Friend picker + quick inline add */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#CBC4B7]">
                    {direction === 'they_owe' ? 'Split with' : 'Which friend paid?'}
                  </label>
                  {direction === 'they_owe' && (
                    <div className="inline-flex items-center gap-1 p-0.5 bg-[#232B26] rounded-md">
                      <button
                        type="button"
                        onClick={() => setSplitMode('equal')}
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded cursor-pointer ${
                          splitMode === 'equal'
                            ? 'bg-[#1C221E] text-[#EFEAE0]'
                            : 'text-[#949D96]'
                        }`}
                      >
                        Equal
                      </button>
                      <button
                        type="button"
                        onClick={() => setSplitMode('custom')}
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded cursor-pointer ${
                          splitMode === 'custom'
                            ? 'bg-[#1C221E] text-[#EFEAE0]'
                            : 'text-[#949D96]'
                        }`}
                      >
                        Custom
                      </button>
                    </div>
                  )}
                </div>

                {friends.length > 0 && (
                  <div className="space-y-1.5">
                    {friends.map((f) => {
                      const picked = pickedIds.includes(f.id);
                      const shareVal = computedShares[f.id] || 0;
                      return (
                        <div
                          key={f.id}
                          className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border transition-colors ${
                            picked
                              ? 'border-[#9AD174] bg-[#212A24]'
                              : 'border-[#2B352F] bg-[#232B26]'
                          }`}
                        >
                          <label className="flex items-center gap-2.5 text-xs text-[#EFEAE0] cursor-pointer min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={picked}
                              onChange={() => handleToggleFriendPick(f.id)}
                              className="cursor-pointer"
                            />
                            <span className="truncate font-medium">{f.name}</span>
                          </label>
                          {picked &&
                            (splitMode === 'custom' || direction === 'i_owe' ? (
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={customShares[f.id] ?? ''}
                                onChange={(e) =>
                                  setCustomShares((prev) => ({
                                    ...prev,
                                    [f.id]: e.target.value,
                                  }))
                                }
                                placeholder="0"
                                aria-label={`Amount for ${f.name}`}
                                className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded focus:outline-none focus:border-[#9AD174]"
                              />
                            ) : (
                              <span className="text-xs font-mono font-semibold tabular-nums text-[#A5D882]">
                                {formatMoney(shareVal, currency)}
                              </span>
                            ))}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={60}
                    value={inlineFriendName}
                    onChange={(e) => setInlineFriendName(e.target.value)}
                    placeholder="Quick add a new friend..."
                    className="flex-1 px-3 py-1.5 text-xs text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                  <button
                    type="button"
                    disabled={addingInlineFriend || !inlineFriendName.trim()}
                    onClick={handleInlineAddFriend}
                    className="px-3 py-1.5 text-xs font-semibold text-[#A5D882] border border-[#9AD174]/40 rounded-lg hover:bg-[#1F382B] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    + Add
                  </button>
                </div>

                {direction === 'they_owe' && (
                  <label className="flex items-center justify-between gap-2 text-xs text-[#CBC4B7] pt-1 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeMe}
                        onChange={(e) => setIncludeMe(e.target.checked)}
                        className="cursor-pointer"
                      />
                      <span>Include myself in the split</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#EFEAE0]">
                      My share: {formatMoney(mySharePreview, currency)}
                    </span>
                  </label>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {direction === 'they_owe' && (
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#CBC4B7]">Category</label>
                    <select
                      value={billCategory}
                      onChange={(e) => setBillCategory(e.target.value)}
                      className="w-full px-3 py-2 text-xs text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Channel</label>
                  <select
                    value={billMethod}
                    onChange={(e) => setBillMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-xs text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {pm.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Date</label>
                  <input
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#CBC4B7]">
                  Monthly budget expense logging
                </label>
                <select
                  value={txLogMode}
                  onChange={(e) => setTxLogMode(e.target.value as 'my_share' | 'full' | 'none')}
                  className="w-full px-3 py-2 text-xs text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                >
                  <option value="my_share">
                    Log my share only ({formatMoney(mySharePreview, currency)})
                  </option>
                  {direction === 'they_owe' && (
                    <option value="full">
                      Log full bill amount ({formatMoney(numericTotal, currency)})
                    </option>
                  )}
                  <option value="none">Do not log in monthly transactions</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#CBC4B7]">
                  Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={billNote}
                  onChange={(e) => setBillNote(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full px-3 py-2 text-xs text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>

              {splitError && (
                <p className="text-xs font-medium text-[#E08365]" role="alert">
                  {splitError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSplitModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#CBC4B7] border border-[#38453D] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSplit}
                  className="btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {savingSplit ? 'Saving...' : 'Save Split'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settle Up Modal */}
      {settleFriend && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Settle up with ${settleFriend.name}`}
          onClick={() => setSettleFriend(null)}
        >
          <div
            className="w-full max-w-md bg-[#1C221E] border border-[#3B4940] rounded-2xl overflow-hidden animate-modal-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#2B352F] flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                Settle with {settleFriend.name}
              </h2>
              <button
                type="button"
                onClick={() => setSettleFriend(null)}
                className="p-1.5 text-[#949D96] hover:text-[#EFEAE0] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmSettle} className="p-6 space-y-4">
              <p className="text-xs text-[#CBC4B7]">
                {(balances[settleFriend.id] || 0) >= 0
                  ? `${settleFriend.name} owes you ${formatMoney(Math.abs(balances[settleFriend.id] || 0), currency)}. Record the repayment received.`
                  : `You owe ${settleFriend.name} ${formatMoney(Math.abs(balances[settleFriend.id] || 0), currency)}. Record your repayment.`}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">
                    Amount ({currency})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#CBC4B7]">Date</label>
                  <input
                    type="date"
                    value={settleDate}
                    onChange={(e) => setSettleDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#CBC4B7]">
                  Payment Channel
                </label>
                <select
                  value={settleMethod}
                  onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#CBC4B7]">
                  Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  placeholder="Paid via PhonePe / Paytm UPI"
                  className="w-full px-3 py-2 text-sm text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#CBC4B7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settleLogTx}
                  onChange={(e) => setSettleLogTx(e.target.checked)}
                  className="cursor-pointer"
                />
                <span>
                  Also record as monthly{' '}
                  {(balances[settleFriend.id] || 0) >= 0 ? 'income (repayment)' : 'expense'}
                </span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSettleFriend(null)}
                  className="px-4 py-2 text-xs font-medium text-[#CBC4B7] border border-[#38453D] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettle}
                  className="btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {savingSettle ? 'Recording...' : 'Confirm Settlement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Friend Modal */}
      {confirmDeleteFriend && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Delete ${confirmDeleteFriend.name}`}
          onClick={() => setConfirmDeleteFriend(null)}
        >
          <div
            className="w-full max-w-sm bg-[#1C221E] border border-[#3B4940] rounded-2xl p-6 space-y-4 animate-modal-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-bold text-[#EFEAE0]">
              Remove {confirmDeleteFriend.name}?
            </h3>
            <p className="text-xs text-[#CBC4B7] leading-relaxed">
              This will delete {confirmDeleteFriend.name} and any split entries linked to their account. Your monthly transactions will stay intact.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteFriend(null)}
                className="px-4 py-2 text-xs font-medium text-[#CBC4B7] border border-[#38453D] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const relatedIds = splitEntries
                    .filter((e) => e.friendId === confirmDeleteFriend.id)
                    .map((e) => e.id);
                  await onDeleteFriend(confirmDeleteFriend.id, relatedIds);
                  if (selectedFriendId === confirmDeleteFriend.id) setSelectedFriendId('all');
                  setConfirmDeleteFriend(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-[#141916] bg-[#D97757] rounded-lg hover:bg-[#E08365] cursor-pointer"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
