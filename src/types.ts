import type { Timestamp } from 'firebase/firestore';

export type PaymentMethod = 'paytm' | 'phonepe' | 'bank' | 'card' | 'cash';
export type TransactionType = 'income' | 'expense';
export type BillingCycle = 'monthly' | 'quarterly' | 'yearly';
export type SubscriptionStatus = 'active' | 'paused';
export type CurrencyCode = 'INR' | 'USD';
export type NavView = 'overview' | 'transactions' | 'upi' | 'splits' | 'subscriptions' | 'savings';
export type SplitDirection = 'they_owe' | 'i_owe';
export type SplitEntryKind = 'bill' | 'settlement';

export interface UserProfile {
  uid: string;
  displayName: string;
  monthlyBudget: number;
  currency: CurrencyCode;
  paytmWalletBalance: number;
  phonepeWalletBalance: number;
  paytmUpiId: string;
  phonepeUpiId: string;
  categoryBudgets: Record<string, number>;
  seeded: boolean;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface Transaction {
  id: string;
  ownerId: string;
  type: TransactionType;
  amount: number;
  title: string;
  category: string;
  paymentMethod: PaymentMethod;
  paymentSubType: string;
  referenceId: string;
  tags: string[];
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  note: string;
  isCashback: boolean;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface Subscription {
  id: string;
  ownerId: string;
  name: string;
  amount: number;
  billingCycle: BillingCycle;
  nextRenewalDate: string; // YYYY-MM-DD
  category: string;
  paymentMethod: PaymentMethod;
  isAutopay: boolean;
  status: SubscriptionStatus;
  note: string;
  lastPaidDate: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface SavingsGoal {
  id: string;
  ownerId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  category: string;
  fundingSource: PaymentMethod;
  note: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface Friend {
  id: string;
  ownerId: string;
  name: string;
  upiId: string;
  phone: string;
  note: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface SplitEntry {
  id: string;
  ownerId: string;
  friendId: string;
  friendName: string;
  direction: SplitDirection;
  entryKind: SplitEntryKind;
  amount: number;
  totalBillAmount: number;
  title: string;
  category: string;
  paymentMethod: PaymentMethod;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface ParsedUpiEntry {
  tempId: string;
  selected: boolean;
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
  confidence: 'high' | 'medium' | 'low';
  matchedReason?: string;
  sourceLine: string;
  isDuplicate?: boolean;
}

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Utilities & Bills',
  'Shopping',
  'Rent & Housing',
  'Subscriptions',
  'Health',
  'Entertainment',
  'Travel',
  'Education',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Cashback & Rewards',
  'Refund',
  'Investments',
  'Gift',
  'Other Income',
] as const;

export const GOAL_CATEGORIES = [
  'Emergency Fund',
  'Travel',
  'Home & Rent',
  'Gadgets',
  'Education',
  'Investments',
  'Vehicle',
  'Personal',
] as const;

export const CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': '#9AD174',
  Groceries: '#5FA67F',
  Transport: '#6E9EC1',
  'Utilities & Bills': '#D8B26E',
  Shopping: '#D97757',
  'Rent & Housing': '#A89F91',
  Subscriptions: '#9F86C0',
  Health: '#E0917B',
  Entertainment: '#78B3A8',
  Travel: '#5FA8D3',
  Education: '#C9B58C',
  Other: '#7C877F',
  Salary: '#9AD174',
  Freelance: '#6E9EC1',
  'Cashback & Rewards': '#5FA67F',
  Refund: '#78B3A8',
  Investments: '#A89F91',
  Gift: '#D8B26E',
  'Other Income': '#7C877F',
};

export const PAYMENT_METHODS: Array<{
  id: PaymentMethod;
  label: string;
  shortLabel: string;
  color: string;
  subTypes: string[];
}> = [
  {
    id: 'paytm',
    label: 'Paytm',
    shortLabel: 'Paytm',
    color: '#5FA8D3',
    subTypes: ['Paytm UPI', 'Paytm Wallet', 'Paytm Postpaid'],
  },
  {
    id: 'phonepe',
    label: 'PhonePe',
    shortLabel: 'PhonePe',
    color: '#A48BC7',
    subTypes: ['PhonePe UPI', 'PhonePe Wallet', 'PhonePe Lite', 'PhonePe Credit'],
  },
  {
    id: 'bank',
    label: 'Bank Transfer',
    shortLabel: 'Bank',
    color: '#A89F91',
    subTypes: ['NEFT / IMPS', 'NetBanking', 'Direct UPI'],
  },
  {
    id: 'card',
    label: 'Card',
    shortLabel: 'Card',
    color: '#9AD174',
    subTypes: ['Credit Card', 'Debit Card'],
  },
  {
    id: 'cash',
    label: 'Cash',
    shortLabel: 'Cash',
    color: '#D8B26E',
    subTypes: ['Cash'],
  },
];

export const PAYMENT_METHOD_MAP: Record<PaymentMethod, (typeof PAYMENT_METHODS)[number]> = {
  paytm: PAYMENT_METHODS[0],
  phonepe: PAYMENT_METHODS[1],
  bank: PAYMENT_METHODS[2],
  card: PAYMENT_METHODS[3],
  cash: PAYMENT_METHODS[4],
};

export const DEFAULT_CATEGORY_BUDGETS: Record<string, number> = {
  'Food & Dining': 8000,
  Groceries: 10000,
  Transport: 4500,
  'Utilities & Bills': 5000,
  Shopping: 6000,
  'Rent & Housing': 22000,
  Subscriptions: 2500,
  Health: 3000,
  Entertainment: 3500,
};

export const QUICK_UPI_MERCHANTS: Array<{
  name: string;
  category: string;
  defaultTag: string;
  defaultType?: TransactionType;
  isCashback?: boolean;
}> = [
  { name: 'Swiggy', category: 'Food & Dining', defaultTag: 'food' },
  { name: 'Zomato', category: 'Food & Dining', defaultTag: 'food' },
  { name: 'Blinkit', category: 'Groceries', defaultTag: 'groceries' },
  { name: 'Zepto', category: 'Groceries', defaultTag: 'groceries' },
  { name: 'Uber', category: 'Transport', defaultTag: 'commute' },
  { name: 'Metro Card', category: 'Transport', defaultTag: 'commute' },
  { name: 'Jio Prepaid', category: 'Utilities & Bills', defaultTag: 'recharge' },
  { name: 'Electricity Bill', category: 'Utilities & Bills', defaultTag: 'bills' },
  { name: 'Amazon Pay', category: 'Shopping', defaultTag: 'online' },
  { name: 'Cashback Reward', category: 'Cashback & Rewards', defaultTag: 'cashback', defaultType: 'income', isCashback: true },
];

export const SUGGESTED_TAGS = [
  'essential',
  'office',
  'split',
  'weekend',
  'bills',
  'recharge',
  'groceries',
  'coffee',
  'commute',
  'cashback',
];
