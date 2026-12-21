import { X } from 'lucide-react';
import { PaytmMark, PhonePeMark } from '@/src/components/ChannelMark';
import { UpiImportPanel } from '@/src/components/UpiImportPanel';
import type { CurrencyCode, Transaction } from '@/src/types';
import type { TransactionInput } from '@/src/lib/store';

interface UpiImportModalProps {
  open: boolean;
  onClose: () => void;
  existingTransactions: Transaction[];
  currency: CurrencyCode;
  onImportBatch: (inputs: TransactionInput[]) => Promise<number>;
}

export function UpiImportModal({
  open,
  onClose,
  existingTransactions,
  currency,
  onImportBatch,
}: UpiImportModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Import Paytm and PhonePe History"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#1C221E] border border-[#2B352F] rounded-2xl overflow-hidden border border-[#3B4940] animate-modal-reveal max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#2B352F] surface-hero-light flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center -space-x-1.5 shrink-0">
              <PaytmMark className="w-6 h-6 ring-2 ring-[#232B26] rounded-md" />
              <PhonePeMark className="w-6 h-6 ring-2 ring-[#232B26] rounded-md" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#EFEAE0] truncate">
                Import Paytm &amp; PhonePe History
              </h2>
              <p className="text-xs text-[#949D96] truncate">
                Upload PDF, Excel, or CSV statements (Paytm, PhonePe &amp; Indian banks) or paste SMS alerts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#949D96] hover:bg-[#262F29] hover:text-[#FFFFFF] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          <UpiImportPanel
            existingTransactions={existingTransactions}
            currency={currency}
            onImportBatch={onImportBatch}
            compact
            onImported={onClose}
          />
        </div>
      </div>
    </div>
  );
}
