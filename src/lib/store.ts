import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { addDays, format } from 'date-fns';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  advanceRenewalDate,
  clampString,
  getMonthKeyFromDate,
  getTodayStr,
  sanitizeTags,
} from '@/src/lib/format';
import {
  DEFAULT_CATEGORY_BUDGETS,
  type BillingCycle,
  type CurrencyCode,
  type Friend,
  type PaymentMethod,
  type SavingsGoal,
  type SplitDirection,
  type SplitEntry,
  type Subscription,
  type SubscriptionStatus,
  type Transaction,
  type TransactionType,
  type UserProfile,
} from '@/src/types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export interface TransactionInput {
  type: TransactionType;
  amount: number;
  title: string;
  category: string;
  paymentMethod: PaymentMethod;
  paymentSubType: string;
  referenceId: string;
  tags: string[];
  date: string;
  note: string;
  isCashback: boolean;
}

export interface SubscriptionInput {
  name: string;
  amount: number;
  billingCycle: BillingCycle;
  nextRenewalDate: string;
  category: string;
  paymentMethod: PaymentMethod;
  isAutopay: boolean;
  status: SubscriptionStatus;
  note: string;
}

export interface SavingsGoalInput {
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  category: string;
  fundingSource: PaymentMethod;
  note: string;
}

function sanitizeTransactionPayload(input: TransactionInput) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : getTodayStr();
  return {
    type: input.type === 'income' ? 'income' : 'expense',
    amount: Math.max(0.01, Math.min(100000000, Number(input.amount) || 0)),
    title: clampString(input.title || 'Transaction', 120),
    category: clampString(input.category || 'Other', 40),
    paymentMethod: input.paymentMethod,
    paymentSubType: clampString(input.paymentSubType || '', 40),
    referenceId: clampString(input.referenceId || '', 64),
    tags: sanitizeTags(input.tags || []),
    date,
    monthKey: getMonthKeyFromDate(date),
    note: clampString(input.note || '', 300),
    isCashback: Boolean(input.isCashback),
  };
}

export async function ensureUserProfile(uid: string, displayName: string): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: Record<string, unknown> = {
      uid,
      displayName: clampString(displayName || 'Account Holder', 80),
      monthlyBudget: 65000,
      currency: 'INR' as CurrencyCode,
      paytmWalletBalance: 0,
      phonepeWalletBalance: 0,
      paytmUpiId: '',
      phonepeUpiId: '',
      categoryBudgets: { ...DEFAULT_CATEGORY_BUDGETS },
      seeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return {
      ...(profile as Omit<UserProfile, 'createdAt' | 'updatedAt'>),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateBudgetSettings(
  uid: string,
  updates: {
    displayName: string;
    monthlyBudget: number;
    currency: CurrencyCode;
    categoryBudgets: Record<string, number>;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const cleanedBudgets: Record<string, number> = {};
  Object.entries(updates.categoryBudgets)
    .slice(0, 20)
    .forEach(([k, v]) => {
      const num = Number(v);
      if (k.trim() && Number.isFinite(num) && num >= 0) {
        cleanedBudgets[clampString(k, 40)] = Math.min(100000000, Math.round(num));
      }
    });

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampString(updates.displayName, 80),
      monthlyBudget: Math.max(0, Math.min(100000000, Number(updates.monthlyBudget) || 0)),
      currency: updates.currency === 'USD' ? 'USD' : 'INR',
      categoryBudgets: cleanedBudgets,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWalletSettings(
  uid: string,
  updates: {
    paytmWalletBalance: number;
    phonepeWalletBalance: number;
    paytmUpiId: string;
    phonepeUpiId: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      paytmWalletBalance: Math.max(0, Math.min(10000000, Number(updates.paytmWalletBalance) || 0)),
      phonepeWalletBalance: Math.max(0, Math.min(10000000, Number(updates.phonepeWalletBalance) || 0)),
      paytmUpiId: clampString(updates.paytmUpiId, 80),
      phonepeUpiId: clampString(updates.phonepeUpiId, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addTransaction(uid: string, input: TransactionInput): Promise<string> {
  const id = makeId('tx');
  const path = `users/${uid}/transactions/${id}`;
  const clean = sanitizeTransactionPayload(input);
  try {
    await setDoc(doc(db, 'users', uid, 'transactions', id), {
      ownerId: uid,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function batchAddTransactions(uid: string, inputs: TransactionInput[]): Promise<number> {
  const limited = inputs.slice(0, 100);
  if (limited.length === 0) return 0;
  const path = `users/${uid}/transactions`;
  try {
    const batch = writeBatch(db);
    for (const input of limited) {
      const id = makeId('tx');
      const clean = sanitizeTransactionPayload(input);
      batch.set(doc(db, 'users', uid, 'transactions', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return limited.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateTransaction(
  uid: string,
  txId: string,
  input: TransactionInput
): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  const clean = sanitizeTransactionPayload(input);
  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', txId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addSubscription(uid: string, input: SubscriptionInput): Promise<string> {
  const id = makeId('sub');
  const path = `users/${uid}/subscriptions/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'subscriptions', id), {
      ownerId: uid,
      name: clampString(input.name || 'Subscription', 80),
      amount: Math.max(0.01, Math.min(10000000, Number(input.amount) || 0)),
      billingCycle: input.billingCycle,
      nextRenewalDate: /^\d{4}-\d{2}-\d{2}$/.test(input.nextRenewalDate)
        ? input.nextRenewalDate
        : getTodayStr(),
      category: clampString(input.category || 'Subscriptions', 40),
      paymentMethod: input.paymentMethod,
      isAutopay: Boolean(input.isAutopay),
      status: input.status === 'paused' ? 'paused' : 'active',
      note: clampString(input.note || '', 200),
      lastPaidDate: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubscription(
  uid: string,
  subId: string,
  input: SubscriptionInput
): Promise<void> {
  const path = `users/${uid}/subscriptions/${subId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'subscriptions', subId), {
      name: clampString(input.name || 'Subscription', 80),
      amount: Math.max(0.01, Math.min(10000000, Number(input.amount) || 0)),
      billingCycle: input.billingCycle,
      nextRenewalDate: /^\d{4}-\d{2}-\d{2}$/.test(input.nextRenewalDate)
        ? input.nextRenewalDate
        : getTodayStr(),
      category: clampString(input.category || 'Subscriptions', 40),
      paymentMethod: input.paymentMethod,
      isAutopay: Boolean(input.isAutopay),
      status: input.status === 'paused' ? 'paused' : 'active',
      note: clampString(input.note || '', 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSubscriptionStatus(
  uid: string,
  subId: string,
  nextStatus: SubscriptionStatus
): Promise<void> {
  const path = `users/${uid}/subscriptions/${subId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'subscriptions', subId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markSubscriptionPaid(uid: string, sub: Subscription): Promise<void> {
  const txId = makeId('tx');
  const today = getTodayStr();
  const nextDate = advanceRenewalDate(sub.nextRenewalDate, sub.billingCycle);
  const path = `users/${uid}/subscriptions/${sub.id}`;

  const subTypeMap: Record<PaymentMethod, string> = {
    paytm: sub.isAutopay ? 'Paytm UPI' : 'Paytm Wallet',
    phonepe: sub.isAutopay ? 'PhonePe UPI' : 'PhonePe Wallet',
    bank: 'Bank Transfer',
    card: 'Credit Card',
    cash: 'Cash',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'transactions', txId), {
      ownerId: uid,
      type: 'expense',
      amount: sub.amount,
      title: clampString(sub.name, 120),
      category: clampString(sub.category || 'Subscriptions', 40),
      paymentMethod: sub.paymentMethod,
      paymentSubType: subTypeMap[sub.paymentMethod],
      referenceId: '',
      tags: sanitizeTags(['subscription', sub.isAutopay ? 'autopay' : 'renewal', sub.paymentMethod]),
      date: today,
      monthKey: getMonthKeyFromDate(today),
      note: `Renewal logged (${sub.billingCycle})`,
      isCashback: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'subscriptions', sub.id), {
      nextRenewalDate: nextDate,
      lastPaidDate: today,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSubscription(uid: string, subId: string): Promise<void> {
  const path = `users/${uid}/subscriptions/${subId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'subscriptions', subId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addSavingsGoal(uid: string, input: SavingsGoalInput): Promise<string> {
  const id = makeId('goal');
  const path = `users/${uid}/savingsGoals/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savingsGoals', id), {
      ownerId: uid,
      name: clampString(input.name || 'Savings Goal', 80),
      targetAmount: Math.max(1, Math.min(1000000000, Number(input.targetAmount) || 0)),
      currentAmount: Math.max(0, Math.min(1000000000, Number(input.currentAmount) || 0)),
      targetDate: /^\d{4}-\d{2}-\d{2}$/.test(input.targetDate) ? input.targetDate : getTodayStr(),
      category: clampString(input.category || 'Personal', 40),
      fundingSource: input.fundingSource,
      note: clampString(input.note || '', 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSavingsGoal(
  uid: string,
  goalId: string,
  input: SavingsGoalInput
): Promise<void> {
  const path = `users/${uid}/savingsGoals/${goalId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'savingsGoals', goalId), {
      name: clampString(input.name || 'Savings Goal', 80),
      targetAmount: Math.max(1, Math.min(1000000000, Number(input.targetAmount) || 0)),
      currentAmount: Math.max(0, Math.min(1000000000, Number(input.currentAmount) || 0)),
      targetDate: /^\d{4}-\d{2}-\d{2}$/.test(input.targetDate) ? input.targetDate : getTodayStr(),
      category: clampString(input.category || 'Personal', 40),
      fundingSource: input.fundingSource,
      note: clampString(input.note || '', 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function contributeToGoal(
  uid: string,
  goal: SavingsGoal,
  delta: number
): Promise<void> {
  const nextAmount = Math.max(0, Math.min(1000000000, goal.currentAmount + delta));
  const path = `users/${uid}/savingsGoals/${goal.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'savingsGoals', goal.id), {
      currentAmount: nextAmount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavingsGoal(uid: string, goalId: string): Promise<void> {
  const path = `users/${uid}/savingsGoals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savingsGoals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicitly triggered by user button click — seeds a realistic starter month
 * (10 transactions, 5 subscriptions, 3 savings goals) strictly once.
 */
export async function seedSampleMonth(uid: string): Promise<void> {
  const now = new Date();
  const monthPrefix = format(now, 'yyyy-MM');
  const clampDay = (d: number) => `${monthPrefix}-${String(Math.min(d, now.getDate())).padStart(2, '0')}`;
  const futureDay = (offset: number) => format(addDays(now, offset), 'yyyy-MM-dd');

  const sampleTxs: TransactionInput[] = [
    {
      type: 'income',
      amount: 95000,
      title: 'Monthly Salary Credit',
      category: 'Salary',
      paymentMethod: 'bank',
      paymentSubType: 'NEFT / IMPS',
      referenceId: 'NEFT2612018821',
      tags: ['salary', 'primary'],
      date: clampDay(1),
      note: 'December payroll',
      isCashback: false,
    },
    {
      type: 'expense',
      amount: 21500,
      title: 'Apartment Rent — Indiranagar',
      category: 'Rent & Housing',
      paymentMethod: 'bank',
      paymentSubType: 'Direct UPI',
      referenceId: 'UPI633912041122',
      tags: ['housing', 'fixed'],
      date: clampDay(2),
      note: 'Monthly rent transfer',
      isCashback: false,
    },
    {
      type: 'expense',
      amount: 1420,
      title: 'Blinkit Groceries',
      category: 'Groceries',
      paymentMethod: 'phonepe',
      paymentSubType: 'PhonePe UPI',
      referenceId: '634189021145',
      tags: ['groceries', 'essential'],
      date: clampDay(4),
      note: 'Weekly produce and pantry',
      isCashback: false,
    },
    {
      type: 'expense',
      amount: 540,
      title: 'Swiggy Dinner',
      category: 'Food & Dining',
      paymentMethod: 'paytm',
      paymentSubType: 'Paytm UPI',
      referenceId: '435318900112',
      tags: ['food', 'weekend'],
      date: clampDay(6),
      note: 'Thai bowl order',
      isCashback: false,
    },
    {
      type: 'expense',
      amount: 1840,
      title: 'BESCOM Electricity Bill',
      category: 'Utilities & Bills',
      paymentMethod: 'phonepe',
      paymentSubType: 'PhonePe UPI',
      referenceId: '634510293847',
      tags: ['bills', 'essential'],
      date: clampDay(8),
      note: 'Monthly electricity',
      isCashback: false,
    },
    {
      type: 'expense',
      amount: 719,
      title: 'Jio Prepaid Recharge',
      category: 'Utilities & Bills',
      paymentMethod: 'paytm',
      paymentSubType: 'Paytm Wallet',
      referenceId: '435311223344',
      tags: ['recharge', 'mobile'],
      date: clampDay(10),
      note: '84-day 5G plan',
      isCashback: false,
    },
    {
      type: 'expense',
      amount: 2890,
      title: 'Amazon Household Essentials',
      category: 'Shopping',
      paymentMethod: 'card',
      paymentSubType: 'Credit Card',
      referenceId: 'AMZ99182210',
      tags: ['home', 'online'],
      date: clampDay(12),
      note: 'Desk lamp and cables',
      isCashback: false,
    },
    {
      type: 'expense',
      amount: 340,
      title: 'Uber Office Commute',
      category: 'Transport',
      paymentMethod: 'paytm',
      paymentSubType: 'Paytm UPI',
      referenceId: '435399881122',
      tags: ['commute', 'office'],
      date: clampDay(14),
      note: 'Rain surge ride',
      isCashback: false,
    },
    {
      type: 'expense',
      amount: 1120,
      title: 'Zepto Fresh Market',
      category: 'Groceries',
      paymentMethod: 'phonepe',
      paymentSubType: 'PhonePe UPI',
      referenceId: '634988776655',
      tags: ['groceries'],
      date: clampDay(16),
      note: 'Dairy, coffee beans, fruit',
      isCashback: false,
    },
    {
      type: 'income',
      amount: 85,
      title: 'Paytm UPI Cashback',
      category: 'Cashback & Rewards',
      paymentMethod: 'paytm',
      paymentSubType: 'Paytm Wallet',
      referenceId: 'PTMCB776611',
      tags: ['cashback', 'paytm'],
      date: clampDay(17),
      note: 'Recharge scratch reward',
      isCashback: true,
    },
  ];

  const sampleSubs: SubscriptionInput[] = [
    {
      name: 'Netflix Standard',
      amount: 499,
      billingCycle: 'monthly',
      nextRenewalDate: futureDay(2),
      category: 'Subscriptions',
      paymentMethod: 'phonepe',
      isAutopay: true,
      status: 'active',
      note: 'PhonePe UPI Autopay mandate',
    },
    {
      name: 'Spotify Premium',
      amount: 119,
      billingCycle: 'monthly',
      nextRenewalDate: futureDay(5),
      category: 'Subscriptions',
      paymentMethod: 'paytm',
      isAutopay: true,
      status: 'active',
      note: 'Paytm UPI Autopay',
    },
    {
      name: 'ACT Fibernet Broadband',
      amount: 1099,
      billingCycle: 'monthly',
      nextRenewalDate: futureDay(8),
      category: 'Utilities & Bills',
      paymentMethod: 'phonepe',
      isAutopay: true,
      status: 'active',
      note: '300 Mbps home plan',
    },
    {
      name: 'Cult.fit Elite',
      amount: 4500,
      billingCycle: 'quarterly',
      nextRenewalDate: futureDay(12),
      category: 'Health',
      paymentMethod: 'card',
      isAutopay: false,
      status: 'active',
      note: 'Quarterly renewal',
    },
    {
      name: 'Amazon Prime Annual',
      amount: 1499,
      billingCycle: 'yearly',
      nextRenewalDate: futureDay(24),
      category: 'Subscriptions',
      paymentMethod: 'paytm',
      isAutopay: true,
      status: 'active',
      note: 'Annual membership',
    },
  ];

  const sampleGoals: SavingsGoalInput[] = [
    {
      name: 'Emergency Reserve',
      targetAmount: 300000,
      currentAmount: 185000,
      targetDate: format(addDays(now, 240), 'yyyy-MM-dd'),
      category: 'Emergency Fund',
      fundingSource: 'bank',
      note: '6 months essential expenses',
    },
    {
      name: 'Kyoto Autumn Trip',
      targetAmount: 150000,
      currentAmount: 64000,
      targetDate: format(addDays(now, 290), 'yyyy-MM-dd'),
      category: 'Travel',
      fundingSource: 'phonepe',
      note: 'Flights and rail pass',
    },
    {
      name: 'Laptop Upgrade Fund',
      targetAmount: 110000,
      currentAmount: 42000,
      targetDate: format(addDays(now, 150), 'yyyy-MM-dd'),
      category: 'Gadgets',
      fundingSource: 'paytm',
      note: 'Next work machine',
    },
  ];

  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    sampleTxs.forEach((tx) => {
      const id = makeId('tx');
      const clean = sanitizeTransactionPayload(tx);
      batch.set(doc(db, 'users', uid, 'transactions', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    sampleSubs.forEach((sub) => {
      const id = makeId('sub');
      batch.set(doc(db, 'users', uid, 'subscriptions', id), {
        ownerId: uid,
        ...sub,
        lastPaidDate: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    sampleGoals.forEach((goal) => {
      const id = makeId('goal');
      batch.set(doc(db, 'users', uid, 'savingsGoals', id), {
        ownerId: uid,
        ...goal,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    batch.update(doc(db, 'users', uid), {
      paytmWalletBalance: 2450,
      phonepeWalletBalance: 1820,
      seeded: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface FriendInput {
  name: string;
  upiId: string;
  phone: string;
  note: string;
}

export interface SplitBillBatchParams {
  title: string;
  totalBillAmount: number;
  direction: SplitDirection; // 'they_owe' = I paid, friends owe me; 'i_owe' = friend paid / I owe friend
  category: string;
  paymentMethod: PaymentMethod;
  date: string;
  note: string;
  shares: Array<{
    friendId: string;
    friendName: string;
    amount: number;
  }>;
  logTransactionAmount?: number; // optional: log user's share or full bill into monthly ledger
  logTransactionNote?: string;
}

export interface SettlementParams {
  friendId: string;
  friendName: string;
  direction: SplitDirection; // 'they_owe' = friend paid me back; 'i_owe' = I paid friend back
  amount: number;
  paymentMethod: PaymentMethod;
  date: string;
  note: string;
  logToTransactions: boolean;
}

export async function addFriend(uid: string, input: FriendInput): Promise<string> {
  const id = makeId('fr');
  const path = `users/${uid}/friends/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'friends', id), {
      ownerId: uid,
      name: clampString(input.name || 'Friend', 60),
      upiId: clampString(input.upiId || '', 80),
      phone: clampString(input.phone || '', 20),
      note: clampString(input.note || '', 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFriend(
  uid: string,
  friendId: string,
  input: FriendInput
): Promise<void> {
  const path = `users/${uid}/friends/${friendId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'friends', friendId), {
      name: clampString(input.name || 'Friend', 60),
      upiId: clampString(input.upiId || '', 80),
      phone: clampString(input.phone || '', 20),
      note: clampString(input.note || '', 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFriend(
  uid: string,
  friendId: string,
  relatedEntryIds: string[]
): Promise<void> {
  const path = `users/${uid}/friends/${friendId}`;
  try {
    const batch = writeBatch(db);
    relatedEntryIds.slice(0, 200).forEach((entryId) => {
      batch.delete(doc(db, 'users', uid, 'splitEntries', entryId));
    });
    batch.delete(doc(db, 'users', uid, 'friends', friendId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordSplitBill(
  uid: string,
  params: SplitBillBatchParams
): Promise<number> {
  const validShares = params.shares.filter((s) => s.amount > 0).slice(0, 25);
  if (validShares.length === 0) return 0;

  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : getTodayStr();
  const safeTotal = Math.max(0, Math.min(100000000, Number(params.totalBillAmount) || 0));
  const title = clampString(params.title || 'Shared Bill', 120);
  const category = clampString(params.category || 'Food & Dining', 40);
  const note = clampString(params.note || '', 200);
  const path = `users/${uid}/splitEntries`;

  const subTypeMap: Record<PaymentMethod, string> = {
    paytm: 'Paytm UPI',
    phonepe: 'PhonePe UPI',
    bank: 'Bank Transfer',
    card: 'Credit Card',
    cash: 'Cash',
  };

  try {
    const batch = writeBatch(db);
    for (const share of validShares) {
      const entryId = makeId('sp');
      batch.set(doc(db, 'users', uid, 'splitEntries', entryId), {
        ownerId: uid,
        friendId: share.friendId,
        friendName: clampString(share.friendName || 'Friend', 60),
        direction: params.direction,
        entryKind: 'bill',
        amount: Math.max(0.01, Math.min(100000000, Math.round(share.amount * 100) / 100)),
        totalBillAmount: Math.round(safeTotal * 100) / 100,
        title,
        category,
        paymentMethod: params.paymentMethod,
        date,
        note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (params.logTransactionAmount && params.logTransactionAmount > 0) {
      const txId = makeId('tx');
      const txAmount = Math.max(
        0.01,
        Math.min(100000000, Math.round(params.logTransactionAmount * 100) / 100)
      );
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: 'expense',
        amount: txAmount,
        title,
        category,
        paymentMethod: params.paymentMethod,
        paymentSubType: subTypeMap[params.paymentMethod],
        referenceId: '',
        tags: sanitizeTags(['split', params.paymentMethod]),
        date,
        monthKey: getMonthKeyFromDate(date),
        note: clampString(
          params.logTransactionNote ||
            `Split with ${validShares.map((s) => s.friendName).join(', ')}`,
          300
        ),
        isCashback: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return validShares.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordSettlement(
  uid: string,
  params: SettlementParams
): Promise<void> {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : getTodayStr();
  const amount = Math.max(0.01, Math.min(100000000, Math.round(params.amount * 100) / 100));
  const entryId = makeId('sp');
  const path = `users/${uid}/splitEntries/${entryId}`;

  const subTypeMap: Record<PaymentMethod, string> = {
    paytm: 'Paytm UPI',
    phonepe: 'PhonePe UPI',
    bank: 'Bank Transfer',
    card: 'Credit Card',
    cash: 'Cash',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'splitEntries', entryId), {
      ownerId: uid,
      friendId: params.friendId,
      friendName: clampString(params.friendName || 'Friend', 60),
      direction: params.direction,
      entryKind: 'settlement',
      amount,
      totalBillAmount: amount,
      title:
        params.direction === 'they_owe'
          ? clampString(`${params.friendName} paid back`, 120)
          : clampString(`Paid back ${params.friendName}`, 120),
      category: 'Other',
      paymentMethod: params.paymentMethod,
      date,
      note: clampString(params.note || 'Settlement', 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.logToTransactions) {
      const txId = makeId('tx');
      const isIncome = params.direction === 'they_owe';
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: isIncome ? 'income' : 'expense',
        amount,
        title: clampString(
          isIncome
            ? `Split settlement from ${params.friendName}`
            : `Split settlement to ${params.friendName}`,
          120
        ),
        category: isIncome ? 'Refund' : 'Other',
        paymentMethod: params.paymentMethod,
        paymentSubType: subTypeMap[params.paymentMethod],
        referenceId: '',
        tags: sanitizeTags(['split', 'settled', params.paymentMethod]),
        date,
        monthKey: getMonthKeyFromDate(date),
        note: clampString(params.note || 'Friend balance settled', 300),
        isCashback: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSplitEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/splitEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'splitEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Positive net balance => friend owes the user.
 * Negative net balance => user owes the friend.
 */
export function computeFriendBalances(
  friends: Friend[],
  entries: SplitEntry[]
): {
  balances: Record<string, number>;
  totalOwedToYou: number;
  totalYouOwe: number;
  netBalance: number;
} {
  const balances: Record<string, number> = {};
  for (const f of friends) {
    balances[f.id] = 0;
  }

  for (const entry of entries) {
    let delta = 0;
    if (entry.direction === 'they_owe') {
      delta = entry.entryKind === 'bill' ? entry.amount : -entry.amount;
    } else {
      delta = entry.entryKind === 'bill' ? -entry.amount : entry.amount;
    }
    balances[entry.friendId] = (balances[entry.friendId] || 0) + delta;
  }

  let totalOwedToYou = 0;
  let totalYouOwe = 0;
  for (const val of Object.values(balances)) {
    const rounded = Math.round(val * 100) / 100;
    if (rounded > 0.009) totalOwedToYou += rounded;
    else if (rounded < -0.009) totalYouOwe += Math.abs(rounded);
  }

  return {
    balances,
    totalOwedToYou: Math.round(totalOwedToYou * 100) / 100,
    totalYouOwe: Math.round(totalYouOwe * 100) / 100,
    netBalance: Math.round((totalOwedToYou - totalYouOwe) * 100) / 100,
  };
}

// Re-export collection helper for reference
export { collection };
