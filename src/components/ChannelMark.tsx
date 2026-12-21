import { Banknote, Building2, CreditCard } from 'lucide-react';
import type { PaymentMethod } from '@/src/types';

export function PaytmMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-label="Paytm"
      role="img"
      fill="none"
    >
      <rect width="24" height="24" rx="6" fill="#002970" />
      <path d="M5.5 7.5H10.2C12 7.5 13 8.5 13 10.2C13 11.9 12 12.9 10.2 12.9H7.6V16.5H5.5V7.5ZM7.6 11.1H10C10.7 11.1 11 10.7 11 10.2C11 9.6 10.7 9.3 10 9.3H7.6V11.1Z" fill="#FFFFFF" />
      <rect x="14.2" y="7.5" width="4.4" height="9" rx="1" fill="#00BAF2" />
    </svg>
  );
}

export function PhonePeMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-label="PhonePe"
      role="img"
      fill="none"
    >
      <rect width="24" height="24" rx="6" fill="#5F259F" />
      <path
        d="M15.8 9.2H13.5L11.2 6.4L9.7 7.6L11 9.2H7.6V11H8.7V14.1C8.7 16.1 10 17.3 12 17.3C12.7 17.3 13.4 17.1 13.9 16.8V18.4H15.8V11H16.9V9.2H15.8ZM13.9 14.9C13.4 15.3 12.9 15.5 12.3 15.5C11.3 15.5 10.6 14.9 10.6 13.8V11H13.9V14.9Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function ChannelMark({
  method,
  className = 'w-5 h-5',
}: {
  method: PaymentMethod;
  className?: string;
}) {
  if (method === 'paytm') return <PaytmMark className={className} />;
  if (method === 'phonepe') return <PhonePeMark className={className} />;
  if (method === 'bank') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-[#2B2924] text-[#B8AFA0] shrink-0 ${className}`}
        aria-label="Bank Transfer"
      >
        <Building2 className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (method === 'card') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-[#1F382B] text-[#A5D882] shrink-0 ${className}`}
        aria-label="Card"
      >
        <CreditCard className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center justify-center rounded-md bg-[#2F281C] text-[#D8B26E] shrink-0 ${className}`}
      aria-label="Cash"
    >
      <Banknote className="w-3.5 h-3.5" />
    </span>
  );
}
