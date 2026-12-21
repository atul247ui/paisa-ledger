import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { format } from 'date-fns';
import {
  ArrowLeftRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  Settings,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signOutUser,
  testConnection,
} from '@/src/lib/firebase';
import {
  addFriend,
  addSavingsGoal,
  addSubscription,
  addTransaction,
  batchAddTransactions,
  contributeToGoal,
  deleteFriend,
  deleteSavingsGoal,
  deleteSplitEntry,
  deleteSubscription,
  deleteTransaction,
  ensureUserProfile,
  markSubscriptionPaid,
  recordSettlement,
  recordSplitBill,
  seedSampleMonth,
  toggleSubscriptionStatus,
  updateBudgetSettings,
  updateFriend,
  updateSavingsGoal,
  updateSubscription,
  updateTransaction,
  updateWalletSettings,
  type TransactionInput,
} from '@/src/lib/store';
import { formatMoney, formatMonthLabel, sanitizeTags, shiftMonthKey } from '@/src/lib/format';
import {
  loadCustomCategoryRules,
  parseUpiNotificationsDetailed,
} from '@/src/lib/upiParser';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { SignInScreen } from '@/src/components/SignInScreen';
import { QuickUpiModal } from '@/src/components/QuickUpiModal';
import { UpiImportModal } from '@/src/components/UpiImportModal';
import { TransactionModal } from '@/src/components/TransactionModal';
import { SettingsModal } from '@/src/components/SettingsModal';
import { ChannelMark } from '@/src/components/ChannelMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { OverviewView } from '@/src/components/OverviewView';
import { useTheme } from '@/src/lib/theme';
import { TransactionsView } from '@/src/components/TransactionsView';
import { UpiWalletsView } from '@/src/components/UpiWalletsView';
import { SubscriptionsView } from '@/src/components/SubscriptionsView';
import { SavingsGoalsView } from '@/src/components/SavingsGoalsView';
import { SplitBillsView } from '@/src/components/SplitBillsView';
import {
  DEFAULT_CATEGORY_BUDGETS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type Friend,
  type NavView,
  type ParsedUpiEntry,
  type SavingsGoal,
  type SplitEntry,
  type Subscription,
  type Transaction,
  type UserProfile,
} from '@/src/types';

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'upi', label: 'Paytm & PhonePe', icon: Smartphone },
  { id: 'splits', label: 'Split Bills', icon: Users },
  { id: 'subscriptions', label: 'Subscriptions', icon: CalendarClock },
  { id: 'savings', label: 'Savings Goals', icon: PiggyBank },
];

function Workspace() {
  const { theme, isLight, toggleTheme } = useTheme();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [splitEntries, setSplitEntries] = useState<SplitEntry[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [activeView, setActiveView] = useState<NavView>('overview');
  const [monthKey, setMonthKey] = useState<string>(format(new Date(), 'yyyy-MM'));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [quickUpiOpen, setQuickUpiOpen] = useState(false);
  const [quickUpiChannel, setQuickUpiChannel] = useState<'paytm' | 'phonepe'>('paytm');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [capturedEntry, setCapturedEntry] = useState<ParsedUpiEntry | null>(null);
  const [savingCaptured, setSavingCaptured] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Initial Firestore connectivity probe
  useEffect(() => {
    testConnection();
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const prof = await ensureUserProfile(
            nextUser.uid,
            nextUser.displayName || nextUser.email?.split('@')[0] || 'Account Holder'
          );
          setProfile(prof);
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfile(null);
        setTransactions([]);
        setSubscriptions([]);
        setGoals([]);
        setFriends([]);
        setSplitEntries([]);
        setLoadingData(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;

  // Keyboard shortcut Alt+U opens Quick UPI Entry
  useEffect(() => {
    if (!uid) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setQuickUpiOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [uid]);

  const handleCaptureAlertText = (alertText: string) => {
    const trimmed = alertText.trim();
    if (!trimmed) return;
    const { entries } = parseUpiNotificationsDetailed(
      trimmed,
      transactions,
      loadCustomCategoryRules()
    );
    if (entries.length > 0) {
      setCapturedEntry(entries[0]);
    } else {
      showToast('Could not detect a payment amount in that forwarded alert');
    }
  };

  // Receive forwarded payment alerts opened via ?capture=<alert text>
  useEffect(() => {
    if (!authReady || !uid || loadingData) return;
    const params = new URLSearchParams(window.location.search);
    const incoming = params.get('capture');
    if (!incoming) return;
    handleCaptureAlertText(incoming);
    params.delete('capture');
    const cleanQuery = params.toString();
    const nextUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', nextUrl);
  }, [authReady, uid, loadingData]);

  // Live Firestore subscriptions gated strictly on authReady && uid
  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingData(true);

    const txPath = `users/${uid}/transactions`;
    const txQuery = query(
      collection(db, 'users', uid, 'transactions'),
      where('ownerId', '==', uid),
      limit(300)
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }));
        setTransactions(list);
        setLoadingData(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, txPath);
      }
    );

    const subPath = `users/${uid}/subscriptions`;
    const subQuery = query(
      collection(db, 'users', uid, 'subscriptions'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubSub = onSnapshot(
      subQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Subscription, 'id'>),
        }));
        setSubscriptions(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, subPath);
      }
    );

    const goalPath = `users/${uid}/savingsGoals`;
    const goalQuery = query(
      collection(db, 'users', uid, 'savingsGoals'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubGoal = onSnapshot(
      goalQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SavingsGoal, 'id'>),
        }));
        setGoals(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, goalPath);
      }
    );

    const friendPath = `users/${uid}/friends`;
    const friendQuery = query(
      collection(db, 'users', uid, 'friends'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubFriends = onSnapshot(
      friendQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Friend, 'id'>),
        }));
        setFriends(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, friendPath);
      }
    );

    const splitPath = `users/${uid}/splitEntries`;
    const splitQuery = query(
      collection(db, 'users', uid, 'splitEntries'),
      where('ownerId', '==', uid),
      limit(300)
    );
    const unsubSplits = onSnapshot(
      splitQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SplitEntry, 'id'>),
        }));
        setSplitEntries(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, splitPath);
      }
    );

    return () => {
      unsubTx();
      unsubSub();
      unsubGoal();
      unsubFriends();
      unsubSplits();
    };
  }, [authReady, uid]);

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.monthKey === monthKey)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions, monthKey]
  );

  const currentMonthExpense = useMemo(
    () =>
      monthTransactions
        .filter((tx) => tx.type === 'expense')
        .reduce((acc, tx) => acc + tx.amount, 0),
    [monthTransactions]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#141916] flex items-center justify-center">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 border-2 border-[#9AD174] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-[#949D96]">Loading PaisaLedger...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <SignInScreen theme={theme} onToggleTheme={toggleTheme} />;
  }

  const activeProfile: UserProfile = profile || {
    uid: user.uid,
    displayName: user.displayName || 'Account Holder',
    monthlyBudget: 65000,
    currency: 'INR',
    paytmWalletBalance: 0,
    phonepeWalletBalance: 0,
    paytmUpiId: '',
    phonepeUpiId: '',
    categoryBudgets: DEFAULT_CATEGORY_BUDGETS,
    seeded: false,
  };

  const currency = activeProfile.currency;

  const openQuickUpi = (channel: 'paytm' | 'phonepe' = 'paytm') => {
    setQuickUpiChannel(channel);
    setQuickUpiOpen(true);
  };

  const handleSaveTransaction = async (input: TransactionInput, editId?: string) => {
    if (editId) {
      await updateTransaction(user.uid, editId, input);
      showToast('Transaction updated');
    } else {
      await addTransaction(user.uid, input);
      showToast(`${input.paymentMethod === 'paytm' ? 'Paytm' : input.paymentMethod === 'phonepe' ? 'PhonePe' : 'Entry'} saved`);
    }
  };

  const handleDeleteTransaction = async (txId: string) => {
    await deleteTransaction(user.uid, txId);
    showToast('Transaction removed');
  };

  const handleImportBatch = async (inputs: TransactionInput[]) => {
    const count = await batchAddTransactions(user.uid, inputs);
    showToast(`Imported ${count} UPI ${count === 1 ? 'entry' : 'entries'}`);
    return count;
  };

  const handleSeedSample = async () => {
    setSeeding(true);
    try {
      await seedSampleMonth(user.uid);
      setProfile((prev) =>
        prev
          ? { ...prev, paytmWalletBalance: 2450, phonepeWalletBalance: 1820, seeded: true }
          : prev
      );
      showToast('Loaded sample month with Paytm & PhonePe data');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveSettings = async (updates: {
    displayName: string;
    monthlyBudget: number;
    currency: 'INR' | 'USD';
    categoryBudgets: Record<string, number>;
  }) => {
    await updateBudgetSettings(user.uid, updates);
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    showToast('Budget settings saved');
  };

  const handleSaveWallets = async (updates: {
    paytmWalletBalance: number;
    phonepeWalletBalance: number;
    paytmUpiId: string;
    phonepeUpiId: string;
  }) => {
    await updateWalletSettings(user.uid, updates);
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    showToast('Wallet balances updated');
  };

  const handleMarkSubPaid = async (sub: Subscription) => {
    await markSubscriptionPaid(user.uid, sub);
    showToast(`Logged ${sub.name} and advanced renewal`);
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeView)?.label || 'Overview';

  const SidebarContent = (
    <div className="h-full flex flex-col justify-between bg-[#0F1311] border-r border-[#2B352F]">
      <div>
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#2B352F]">
          <span className="font-display text-lg font-bold tracking-tight text-[#EFEAE0] whitespace-nowrap">
            PaisaLedger
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 text-[#949D96] hover:text-[#FFFFFF] cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-3 text-sm font-medium transition-all duration-150 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'nav-active-surface text-[#FFFFFF] font-semibold'
                    : 'text-[#949D96] hover:bg-[#232B26] hover:text-[#FFFFFF]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#A5D882]' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-[#2B352F] space-y-1">
        <button
          type="button"
          onClick={() => {
            setSettingsOpen(true);
            setMobileNavOpen(false);
          }}
          className="w-full px-3 py-2 rounded-lg flex items-center gap-3 text-xs font-medium text-[#949D96] hover:bg-[#232B26] hover:text-[#FFFFFF] transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Budget Settings</span>
        </button>

        <div className="px-3 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt=""
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#2B352F]"
              />
            ) : (
              <span className="w-8 h-8 rounded-lg bg-[#9AD174]/15 text-[#B8E19A] font-display text-xs font-bold flex items-center justify-center shrink-0">
                {(activeProfile.displayName || 'U').slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#EFEAE0] truncate">
                {activeProfile.displayName}
              </p>
              <p className="text-[11px] text-[#949D96] truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 text-[#949D96] hover:text-[#E08365] rounded-md cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen canvas-ambient flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-black/70 flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="w-[260px] h-full animate-drawer-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#0F1311] border-b border-[#2B352F] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-[#949D96] hover:text-[#FFFFFF] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#949D96] hidden sm:inline">Workspace</span>
              <span className="text-[#CBC4B7] hidden sm:inline">/</span>
              <span className="font-display font-bold text-[#EFEAE0] truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          {/* Month switcher */}
          <div className="flex items-center gap-1 border border-[#2B352F] rounded-lg px-1 py-1 bg-[#232B26] shrink-0">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              aria-label="Previous month"
              className="p-1 text-[#949D96] hover:text-[#FFFFFF] rounded cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-semibold text-[#EFEAE0] tabular-nums whitespace-nowrap min-w-[96px] text-center">
              {formatMonthLabel(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              aria-label="Next month"
              className="p-1 text-[#949D96] hover:text-[#FFFFFF] rounded cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <button
              type="button"
              onClick={() => openQuickUpi('paytm')}
              className="btn-primary px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              title="Shortcut: Alt+U"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quick UPI</span>
            </button>
          </div>
        </header>

        {/* Main viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto space-y-6">
          {capturedEntry && (
            <section className="surface-obsidian rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <ChannelMark method={capturedEntry.paymentMethod} className="w-8 h-8 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#A5D882]">
                    Captured payment alert · {capturedEntry.isDuplicate ? 'Possible duplicate' : 'Ready to log'}
                  </p>
                  <p className="text-sm font-semibold text-[#EFEAE0] truncate">
                    {capturedEntry.title} ·{' '}
                    <span className="font-mono tabular-nums">
                      {capturedEntry.type === 'income' ? '+' : '-'}
                      {formatMoney(capturedEntry.amount, currency)}
                    </span>
                  </p>
                  <p className="text-[11px] text-[#CBC4B7] truncate">
                    {capturedEntry.date}
                    {capturedEntry.referenceId ? ` · Ref ${capturedEntry.referenceId}` : ''}
                    {capturedEntry.matchedReason ? ` · ${capturedEntry.matchedReason}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={capturedEntry.category}
                  onChange={(e) =>
                    setCapturedEntry((prev) =>
                      prev ? { ...prev, category: e.target.value, isCashback: e.target.value === 'Cashback & Rewards' } : prev
                    )
                  }
                  aria-label="Category for captured payment"
                  className="text-xs text-[#EFEAE0] bg-[#1C221E] border border-[#315844] rounded-lg px-2.5 py-2 focus:outline-none focus:border-[#9AD174]"
                >
                  {(capturedEntry.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={savingCaptured}
                  onClick={async () => {
                    setSavingCaptured(true);
                    try {
                      await handleSaveTransaction({
                        type: capturedEntry.type,
                        amount: capturedEntry.amount,
                        title: capturedEntry.title,
                        category: capturedEntry.category,
                        paymentMethod: capturedEntry.paymentMethod,
                        paymentSubType: capturedEntry.paymentSubType,
                        referenceId: capturedEntry.referenceId,
                        tags: sanitizeTags(capturedEntry.tags),
                        date: capturedEntry.date,
                        note: 'Captured via Phone Auto-Capture Link',
                        isCashback: capturedEntry.isCashback,
                      });
                      setCapturedEntry(null);
                    } finally {
                      setSavingCaptured(false);
                    }
                  }}
                  className="btn-primary px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {savingCaptured ? 'Saving...' : 'Save to Ledger'}
                </button>
                <button
                  type="button"
                  onClick={() => setCapturedEntry(null)}
                  className="px-2.5 py-2 text-xs font-medium text-[#CBC4B7] hover:text-[#EFEAE0] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </section>
          )}
          {loadingData && transactions.length === 0 && subscriptions.length === 0 ? (
            <div className="space-y-6 animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-28 bg-[#1C221E] border border-[#2B352F] rounded-xl" />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 h-72 bg-[#1C221E] border border-[#2B352F] rounded-xl" />
                <div className="lg:col-span-7 h-72 bg-[#1C221E] border border-[#2B352F] rounded-xl" />
              </div>
            </div>
          ) : (
            <>
              {activeView === 'overview' && (
                <OverviewView
                  profile={activeProfile}
                  monthKey={monthKey}
                  monthTransactions={monthTransactions}
                  subscriptions={subscriptions}
                  currency={currency}
                  onNavigate={setActiveView}
                  onOpenQuickUpi={openQuickUpi}
                  onOpenImport={() => setImportModalOpen(true)}
                  onOpenNewTransaction={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onEditTransaction={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onDeleteTransaction={handleDeleteTransaction}
                  onMarkSubPaid={handleMarkSubPaid}
                  onSeedSample={handleSeedSample}
                  seeding={seeding}
                  isLight={isLight}
                />
              )}

              {activeView === 'transactions' && (
                <TransactionsView
                  monthKey={monthKey}
                  transactions={monthTransactions}
                  currency={currency}
                  onOpenNew={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onOpenQuickUpi={openQuickUpi}
                  onOpenImport={() => setImportModalOpen(true)}
                  onEdit={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onDelete={handleDeleteTransaction}
                />
              )}

              {activeView === 'upi' && (
                <UpiWalletsView
                  profile={activeProfile}
                  monthTransactions={monthTransactions}
                  allTransactions={transactions}
                  subscriptions={subscriptions}
                  currency={currency}
                  onOpenQuickUpi={openQuickUpi}
                  onImportBatch={handleImportBatch}
                  onTestCapture={handleCaptureAlertText}
                  onSaveWallets={handleSaveWallets}
                  isLight={isLight}
                />
              )}

              {activeView === 'splits' && (
                <SplitBillsView
                  friends={friends}
                  splitEntries={splitEntries}
                  currency={currency}
                  onAddFriend={async (input) => {
                    const id = await addFriend(user.uid, input);
                    showToast('Friend added');
                    return id;
                  }}
                  onUpdateFriend={async (friendId, input) => {
                    await updateFriend(user.uid, friendId, input);
                    showToast('Friend updated');
                  }}
                  onDeleteFriend={async (friendId, relatedEntryIds) => {
                    await deleteFriend(user.uid, friendId, relatedEntryIds);
                    showToast('Friend removed');
                  }}
                  onRecordSplitBill={async (params) => {
                    const count = await recordSplitBill(user.uid, params);
                    showToast('Split bill saved');
                    return count;
                  }}
                  onRecordSettlement={async (params) => {
                    await recordSettlement(user.uid, params);
                    showToast('Settlement recorded');
                  }}
                  onDeleteSplitEntry={async (entryId) => {
                    await deleteSplitEntry(user.uid, entryId);
                    showToast('Split entry removed');
                  }}
                />
              )}

              {activeView === 'subscriptions' && (
                <SubscriptionsView
                  subscriptions={subscriptions}
                  currency={currency}
                  onAdd={async (input) => {
                    await addSubscription(user.uid, input);
                    showToast('Subscription added');
                  }}
                  onUpdate={async (subId, input) => {
                    await updateSubscription(user.uid, subId, input);
                    showToast('Subscription updated');
                  }}
                  onToggleStatus={async (subId, status) => {
                    await toggleSubscriptionStatus(user.uid, subId, status);
                    showToast(status === 'paused' ? 'Subscription paused' : 'Subscription resumed');
                  }}
                  onMarkPaid={handleMarkSubPaid}
                  onDelete={async (subId) => {
                    await deleteSubscription(user.uid, subId);
                    showToast('Subscription removed');
                  }}
                />
              )}

              {activeView === 'savings' && (
                <SavingsGoalsView
                  goals={goals}
                  currency={currency}
                  onAdd={async (input) => {
                    await addSavingsGoal(user.uid, input);
                    showToast('Savings goal created');
                  }}
                  onUpdate={async (goalId, input) => {
                    await updateSavingsGoal(user.uid, goalId, input);
                    showToast('Savings goal updated');
                  }}
                  onContribute={async (goal, delta) => {
                    await contributeToGoal(user.uid, goal, delta);
                    showToast(`Updated ${goal.name}`);
                  }}
                  onDelete={async (goalId) => {
                    await deleteSavingsGoal(user.uid, goalId);
                    showToast('Savings goal removed');
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      <QuickUpiModal
        open={quickUpiOpen}
        onClose={() => setQuickUpiOpen(false)}
        onSubmit={handleSaveTransaction}
        currency={currency}
        currentMonthExpense={currentMonthExpense}
        monthlyBudget={activeProfile.monthlyBudget}
        defaultChannel={quickUpiChannel}
      />

      <UpiImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        existingTransactions={transactions}
        currency={currency}
        onImportBatch={handleImportBatch}
      />

      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        onSubmit={handleSaveTransaction}
        currency={currency}
        editing={editingTx}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        profile={activeProfile}
        onSave={handleSaveSettings}
      />

      {/* Toast confirmation */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#262F29] text-[#FFFFFF] text-xs font-medium rounded-lg border border-[#3B4940] animate-modal-reveal"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Workspace />
    </ErrorBoundary>
  );
}
