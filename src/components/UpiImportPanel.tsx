import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
  Lock,
  ScanText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ChannelMark } from '@/src/components/ChannelMark';
import {
  loadCustomCategoryRules,
  parseUpiCsvDetailed,
  parseUpiNotificationsDetailed,
  removeCustomCategoryRule,
  SAMPLE_CSV_CONTENT,
  SAMPLE_UPI_NOTIFICATIONS,
  saveCustomCategoryRule,
  type CustomCategoryRule,
} from '@/src/lib/upiParser';
import {
  parseCsvOrTsvStatement,
  parseStatementFile,
  SAMPLE_INDIAN_BANK_CSV,
  type StatementFormat,
} from '@/src/lib/statementParser';
import { formatMoney, sanitizeTags } from '@/src/lib/format';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type CurrencyCode,
  type ParsedUpiEntry,
  type PaymentMethod,
  type Transaction,
} from '@/src/types';
import type { TransactionInput } from '@/src/lib/store';

interface UpiImportPanelProps {
  existingTransactions: Transaction[];
  currency: CurrencyCode;
  onImportBatch: (inputs: TransactionInput[]) => Promise<number>;
  compact?: boolean;
  onImported?: () => void;
}

export function UpiImportPanel({
  existingTransactions,
  currency,
  onImportBatch,
  compact = false,
  onImported,
}: UpiImportPanelProps) {
  const [mode, setMode] = useState<'alerts' | 'csv'>('csv');
  const [rawText, setRawText] = useState('');
  const [parsed, setParsed] = useState<ParsedUpiEntry[]>([]);
  const [detectedFormat, setDetectedFormat] = useState<StatementFormat | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [lockedPdfFile, setLockedPdfFile] = useState<File | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [pdfPasswordError, setPdfPasswordError] = useState<string | null>(null);
  const [customRules, setCustomRules] = useState<CustomCategoryRule[]>(() =>
    loadCustomCategoryRules()
  );
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [dirtyRuleIds, setDirtyRuleIds] = useState<Record<string, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedEntries = useMemo(() => parsed.filter((p) => p.selected), [parsed]);
  const selectedCount = selectedEntries.length;

  const summary = useMemo(() => {
    let debit = 0;
    let credit = 0;
    const byCat = new Map<string, number>();
    for (const row of selectedEntries) {
      if (row.type === 'income') {
        credit += row.amount;
      } else {
        debit += row.amount;
        byCat.set(row.category, (byCat.get(row.category) || 0) + row.amount);
      }
    }
    const categories = Array.from(byCat.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
    return { debit, credit, categories };
  }, [selectedEntries]);

  const handleParseAlerts = (textOverride?: string, rulesOverride?: CustomCategoryRule[]) => {
    const source = textOverride ?? rawText;
    const activeRules = rulesOverride ?? customRules;
    setMessage(null);
    setDirtyRuleIds({});
    if (!source.trim()) {
      setMessage('Paste one or more Paytm or PhonePe SMS/notification lines first.');
      return;
    }
    const { entries, skippedCount } = parseUpiNotificationsDetailed(
      source,
      existingTransactions,
      activeRules
    );
    setParsed(entries);
    if (entries.length === 0) {
      setMessage(
        'No valid amounts found. Include lines with ₹ or Rs. amounts (for example: "Paid Rs.450 to Swiggy via Paytm UPI").'
      );
    } else {
      const dupes = entries.filter((e) => e.isDuplicate).length;
      const parts = [
        `Detected ${entries.length} ${entries.length === 1 ? 'transaction' : 'transactions'}`,
      ];
      if (dupes > 0) parts.push(`${dupes} possible ${dupes === 1 ? 'duplicate' : 'duplicates'} unchecked`);
      if (skippedCount > 0) parts.push(`${skippedCount} failed/declined skipped`);
      setMessage(`${parts.join(' · ')}. Review categories before importing.`);
    }
  };

  const processFile = async (file: File, passwordAttempt?: string) => {
    setMessage(null);
    setPdfPasswordError(null);
    setDirtyRuleIds({});
    setParsingFile(true);
    try {
      const ext = file.name.toLowerCase();
      if (ext.endsWith('.txt')) {
        const text = await file.text();
        setLockedPdfFile(null);
        setPdfPassword('');
        setMode('alerts');
        setRawText(text);
        setDetectedFormat('UPI Alerts');
        handleParseAlerts(text);
        return;
      }

      const result = await parseStatementFile(file, existingTransactions, customRules, passwordAttempt);
      if (result.needsPassword) {
        setLockedPdfFile(file);
        setPdfPasswordError(result.passwordError || 'Enter the PDF password to unlock this statement.');
        setDetectedFormat('PDF Statement');
        return;
      }

      setLockedPdfFile(null);
      setPdfPassword('');
      setDetectedFormat(result.detectedFormat);
      setParsed(result.entries);

      if (result.entries.length === 0) {
        setMessage(
          `Could not find transaction rows in ${file.name} (${result.detectedFormat}). Make sure it includes dates and debit/credit amounts.`
        );
      } else {
        const dupes = result.entries.filter((e) => e.isDuplicate).length;
        const parts = [`Parsed ${result.entries.length} rows from ${file.name} (${result.detectedFormat})`];
        if (result.pageCount && result.pageCount > 1) parts.push(`${result.pageCount} pages`);
        if (dupes > 0) parts.push(`${dupes} possible ${dupes === 1 ? 'duplicate' : 'duplicates'} unchecked`);
        if (result.skippedCount > 0) parts.push(`${result.skippedCount} failed/pending skipped`);
        setMessage(`${parts.join(' · ')}. Review categories before importing.`);
      }
    } catch {
      setMessage('Could not read the selected file. Check that the PDF, Excel, or CSV file is valid and not corrupted.');
    } finally {
      setParsingFile(false);
    }
  };

  const handleUnlockPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockedPdfFile) return;
    await processFile(lockedPdfFile, pdfPassword);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  };

  const downloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'paytm_phonepe_sample_statement.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const updateRow = (tempId: string, patch: Partial<ParsedUpiEntry>) => {
    setParsed((prev) => prev.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row)));
  };

  const handleCategoryChange = (row: ParsedUpiEntry, nextCategory: string) => {
    updateRow(row.tempId, {
      category: nextCategory,
      isCashback: nextCategory === 'Cashback & Rewards',
      matchedReason: 'Manual override',
      confidence: 'high',
    });
    setDirtyRuleIds((prev) => ({ ...prev, [row.tempId]: true }));
  };

  const handleSaveRuleForRow = (row: ParsedUpiEntry) => {
    const keyword = row.title
      .split(/\s+/)
      .slice(0, 2)
      .join(' ')
      .replace(/[^a-zA-Z0-9\s&.-]/g, '')
      .trim()
      .toLowerCase();
    if (keyword.length < 2) return;
    const nextRules = saveCustomCategoryRule({
      keyword,
      category: row.category,
      type: row.type,
    });
    setCustomRules(nextRules);
    setDirtyRuleIds((prev) => {
      const copy = { ...prev };
      delete copy[row.tempId];
      return copy;
    });
    updateRow(row.tempId, { matchedReason: `Custom rule "${keyword}"` });
    setMessage(`Saved rule: "${keyword}" will automatically categorize as ${row.category}.`);
  };

  const handleRemoveRule = (keyword: string) => {
    setCustomRules(removeCustomCategoryRule(keyword));
  };

  const removeRow = (tempId: string) => {
    setParsed((prev) => prev.filter((row) => row.tempId !== tempId));
  };

  const handleImport = async () => {
    if (selectedEntries.length === 0) return;
    setImporting(true);
    setMessage(null);
    try {
      const count = await onImportBatch(
        selectedEntries.map((entry) => ({
          type: entry.type,
          amount: entry.amount,
          title: entry.title,
          category: entry.category,
          paymentMethod: entry.paymentMethod,
          paymentSubType: entry.paymentSubType,
          referenceId: entry.referenceId,
          tags: sanitizeTags(entry.tags),
          date: entry.date,
          note: entry.note,
          isCashback: entry.isCashback,
        }))
      );
      setParsed([]);
      setRawText('');
      setDirtyRuleIds({});
      setMessage(`Imported ${count} ${count === 1 ? 'transaction' : 'transactions'} into your ledger.`);
      onImported?.();
    } catch {
      setMessage('Import failed. Please check your entries and try again.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode segmented switch + helper actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#232B26] rounded-lg">
          <button
            type="button"
            onClick={() => setMode('csv')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'csv'
                ? 'bg-[#1C221E] text-[#EFEAE0] border border-[#3B4940]'
                : 'text-[#949D96] hover:text-[#FFFFFF]'
            }`}
          >
            Statement (PDF / Excel / CSV)
          </button>
          <button
            type="button"
            onClick={() => setMode('alerts')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'alerts'
                ? 'bg-[#1C221E] text-[#EFEAE0] border border-[#3B4940]'
                : 'text-[#949D96] hover:text-[#FFFFFF]'
            }`}
          >
            Paste SMS / Notifications
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {mode === 'alerts' ? (
            <button
              type="button"
              onClick={() => {
                setRawText(SAMPLE_UPI_NOTIFICATIONS);
                setDetectedFormat('UPI Alerts');
                handleParseAlerts(SAMPLE_UPI_NOTIFICATIONS);
              }}
              className="text-[#A5D882] font-medium hover:underline cursor-pointer whitespace-nowrap"
            >
              Load sample alerts
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="inline-flex items-center gap-1.5 text-[#A5D882] font-medium hover:underline cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sample CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = parseCsvOrTsvStatement(
                    SAMPLE_INDIAN_BANK_CSV,
                    existingTransactions,
                    customRules
                  );
                  setDetectedFormat(res.detectedFormat);
                  setParsed(res.entries);
                  setMessage(
                    `Loaded ${res.entries.length} sample bank rows (${res.detectedFormat}) · UPI narrations cleaned and categorized.`
                  );
                }}
                className="text-[#CBC4B7] font-medium hover:text-[#EFEAE0] hover:underline cursor-pointer whitespace-nowrap"
              >
                Preview bank CSV
              </button>
            </>
          )}
        </div>
      </div>

      {mode === 'alerts' ? (
        <div className="space-y-3">
          <textarea
            rows={compact ? 4 : 5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`Paste Paytm or PhonePe payment alerts (single or multi-line):\nPaid Rs.485.00 to Swiggy via Paytm UPI on 18-12-2026. Ref No 435318902114.\nSent ₹1,240 to Blinkit via PhonePe UPI on 17/12/2026.\nUTR 628910445312`}
            className="w-full p-3.5 text-xs font-mono leading-relaxed text-[#EFEAE0] bg-[#232B26] border border-[#38453D] rounded-xl focus:outline-none focus:border-[#9AD174] focus:bg-[#232B26] transition-colors"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#949D96]">
              Parsed locally in your browser. Extracts channel, amount, UTR, date, skips failed alerts, and auto-categorizes merchants.
            </p>
            <button
              type="button"
              onClick={() => handleParseAlerts()}
              className="px-4 py-2 text-xs font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ScanText className="w-3.5 h-3.5" />
              <span>Parse &amp; Categorize</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div
            onClick={() => !parsingFile && fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`border border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer space-y-2 ${
              dragActive
                ? 'border-[#9AD174] bg-[#1F382B]'
                : 'border-[#38453D] hover:border-[#9AD174] bg-[#232B26] hover:bg-[#1E3328]'
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.xlsx,.xls,.csv,.tsv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
            {parsingFile ? (
              <Loader2 className="w-6 h-6 text-[#A5D882] mx-auto animate-spin" />
            ) : (
              <FileUp className="w-6 h-6 text-[#A5D882] mx-auto" />
            )}
            <p className="text-sm font-semibold text-[#EFEAE0]">
              {parsingFile
                ? 'Reading statement locally...'
                : 'Drop Paytm, PhonePe, or Bank Statement (PDF, Excel, CSV)'}
            </p>
            <p className="text-xs text-[#949D96] max-w-xl mx-auto">
              Auto-detects Paytm Passbook, PhonePe, HDFC, ICICI, SBI, Axis &amp; Kotak formats. Runs 100% in your browser — files never leave your device.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A5D882] border border-[#9AD174]/40 bg-[#1C221E] rounded-lg">
                <Upload className="w-3.5 h-3.5" />
                <span>Choose file</span>
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const { entries, skippedCount } = parseUpiCsvDetailed(
                    SAMPLE_CSV_CONTENT,
                    existingTransactions,
                    customRules
                  );
                  setDetectedFormat('Paytm Passbook');
                  setParsed(entries);
                  setMessage(
                    `Loaded ${entries.length} sample statement rows · ${skippedCount} failed row skipped automatically.`
                  );
                }}
                className="text-xs font-medium text-[#949D96] hover:text-[#EFEAE0] underline cursor-pointer"
              >
                Preview UPI CSV
              </button>
            </div>
          </div>

          {lockedPdfFile && (
            <form
              onSubmit={handleUnlockPdf}
              className="rounded-xl border border-[#3B4940] bg-[#232B26] p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Lock className="w-4 h-4 text-[#D8B26E] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#EFEAE0] truncate">
                    Unlock {lockedPdfFile.name}
                  </p>
                  <p className="text-xs text-[#949D96]">
                    {pdfPasswordError || 'Password is only used locally in memory to decrypt the PDF.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="password"
                  value={pdfPassword}
                  onChange={(e) => setPdfPassword(e.target.value)}
                  placeholder="PDF password"
                  aria-label="PDF password"
                  className="px-3 py-1.5 text-xs text-[#EFEAE0] bg-[#1C221E] border border-[#38453D] rounded-lg focus:outline-none focus:border-[#9AD174] w-40"
                />
                <button
                  type="submit"
                  disabled={parsingFile || !pdfPassword}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] cursor-pointer disabled:opacity-50"
                >
                  Unlock
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLockedPdfFile(null);
                    setPdfPassword('');
                    setPdfPasswordError(null);
                  }}
                  className="p-1.5 text-[#949D96] hover:text-[#EFEAE0] cursor-pointer"
                  aria-label="Cancel PDF unlock"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Saved custom auto-categorization rules */}
      {customRules.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#949D96]">
          <span className="font-medium text-[#CBC4B7]">Saved rules:</span>
          {customRules.map((rule) => (
            <button
              key={rule.keyword}
              type="button"
              onClick={() => handleRemoveRule(rule.keyword)}
              title="Click to remove rule"
              className="inline-flex items-center gap-1 text-xs text-[#CBC4B7] hover:text-[#E08365] transition-colors cursor-pointer"
            >
              <span>
                “{rule.keyword}” → {rule.category}
              </span>
              <X className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}

      {message && (
        <div className="flex items-center gap-2 text-xs text-[#CBC4B7] bg-[#232B26] border border-[#2B352F] rounded-lg px-3.5 py-2.5">
          <CheckCircle2 className="w-4 h-4 text-[#A5D882] shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Auto-categorized summary & editable preview table */}
      {parsed.length > 0 && (
        <div className="space-y-3">
          {/* Category breakdown strip */}
          <div className="rounded-xl bg-[#232B26] border border-[#2B352F] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#CBC4B7]">
              <span className="font-semibold text-[#EFEAE0]">
                {detectedFormat ? `${detectedFormat} · ` : ''}Auto-categorized:
              </span>
              {summary.categories.length === 0 && summary.credit === 0 ? (
                <span className="text-[#949D96]">Select rows to see category totals</span>
              ) : (
                <>
                  {summary.categories.map((cat, idx) => (
                    <span key={cat.name} className="inline-flex items-center gap-1">
                      {idx > 0 && <span className="text-[#CBC4B7] mr-2">·</span>}
                      <span>{cat.name}</span>
                      <span className="font-mono font-semibold tabular-nums text-[#EFEAE0]">
                        {formatMoney(cat.amount, currency)}
                      </span>
                    </span>
                  ))}
                </>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
              {summary.debit > 0 && (
                <span className="text-[#E08365] font-semibold">
                  -{formatMoney(summary.debit, currency)}
                </span>
              )}
              {summary.credit > 0 && (
                <span className="text-[#A5D882] font-semibold">
                  +{formatMoney(summary.credit, currency)}
                </span>
              )}
            </div>
          </div>

          <div className="border border-[#2B352F] rounded-xl overflow-hidden bg-[#1C221E]">
            <div className="px-4 py-3 bg-[#232B26] border-b border-[#2B352F] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#CBC4B7]">
                <input
                  type="checkbox"
                  checked={selectedCount === parsed.length && parsed.length > 0}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setParsed((prev) => prev.map((r) => ({ ...r, selected: checked })));
                  }}
                  className="rounded border-[#38453D] text-[#A5D882] cursor-pointer"
                  aria-label="Select all parsed rows"
                />
                <span className="font-semibold">
                  {selectedCount} of {parsed.length} selected
                </span>
                <span className="text-[#7E8880]">·</span>
                <span className="text-[#949D96]">Override categories or tags inline</span>
              </div>
              <button
                type="button"
                onClick={handleImport}
                disabled={importing || selectedCount === 0}
                className="px-4 py-1.5 text-xs font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {importing ? 'Importing...' : `Import ${selectedCount} Selected`}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2B352F] text-[12px] font-medium text-[#949D96]">
                    <th className="py-2.5 pl-4 pr-2 w-8" />
                    <th className="py-2.5 px-2">Merchant &amp; Match</th>
                    <th className="py-2.5 px-2">Channel</th>
                    <th className="py-2.5 px-2">Category</th>
                    <th className="py-2.5 px-2">Tags</th>
                    <th className="py-2.5 px-2">Date</th>
                    <th className="py-2.5 px-2 text-right">Amount</th>
                    <th className="py-2.5 pl-2 pr-4 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262F29]">
                  {parsed.map((row) => {
                    const catOptions =
                      row.type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
                    return (
                      <tr
                        key={row.tempId}
                        className={`text-xs transition-colors ${
                          row.isDuplicate ? 'bg-[#2F281C]' : 'hover:bg-[#232B26]'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 align-middle">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) => updateRow(row.tempId, { selected: e.target.checked })}
                            className="rounded border-[#38453D] cursor-pointer"
                            aria-label={`Select ${row.title}`}
                          />
                        </td>
                        <td className="py-2.5 px-2 min-w-[190px]">
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) => updateRow(row.tempId, { title: e.target.value })}
                            className="w-full font-medium text-[#EFEAE0] bg-transparent border border-transparent hover:border-[#38453D] focus:border-[#9AD174] rounded px-1.5 py-0.5 focus:outline-none"
                          />
                          <div className="px-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#949D96]">
                            <span>{row.type === 'income' ? 'Credit' : 'Debit'}</span>
                            {row.matchedReason && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    row.confidence === 'high' ? 'text-[#A5D882]' : 'text-[#949D96]'
                                  }
                                >
                                  {row.matchedReason}
                                </span>
                              </>
                            )}
                            {row.referenceId && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">{row.referenceId}</span>
                              </>
                            )}
                            {row.isDuplicate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#D8B26E] font-medium">Possible duplicate</span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <ChannelMark method={row.paymentMethod} className="w-4 h-4" />
                            <select
                              value={row.paymentMethod}
                              onChange={(e) => {
                                const next = e.target.value as PaymentMethod;
                                updateRow(row.tempId, {
                                  paymentMethod: next,
                                  paymentSubType:
                                    next === 'paytm'
                                      ? 'Paytm UPI'
                                      : next === 'phonepe'
                                      ? 'PhonePe UPI'
                                      : next === 'card'
                                      ? 'Credit Card'
                                      : next === 'bank'
                                      ? 'Bank Transfer'
                                      : 'Cash',
                                });
                              }}
                              className="text-xs text-[#CBC4B7] bg-transparent border border-[#2B352F] rounded px-1.5 py-1 focus:outline-none focus:border-[#9AD174]"
                            >
                              <option value="paytm">Paytm</option>
                              <option value="phonepe">PhonePe</option>
                              <option value="bank">Bank</option>
                              <option value="card">Card</option>
                              <option value="cash">Cash</option>
                            </select>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <select
                              value={row.category}
                              onChange={(e) => handleCategoryChange(row, e.target.value)}
                              className="text-xs text-[#EFEAE0] bg-[#1C221E] border border-[#2B352F] rounded px-2 py-1 focus:outline-none focus:border-[#9AD174]"
                            >
                              {catOptions.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            {dirtyRuleIds[row.tempId] && (
                              <button
                                type="button"
                                onClick={() => handleSaveRuleForRow(row)}
                                title="Remember this merchant category rule for future imports"
                                className="p-1 text-[#A5D882] hover:bg-[#9AD174]/15 rounded cursor-pointer"
                                aria-label="Save category rule"
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 min-w-[120px]">
                          <input
                            type="text"
                            value={row.tags.join(', ')}
                            onChange={(e) =>
                              updateRow(row.tempId, {
                                tags: e.target.value
                                  .split(',')
                                  .map((t) => t.trim())
                                  .filter(Boolean)
                                  .slice(0, 8),
                              })
                            }
                            placeholder="tag1, tag2"
                            aria-label={`Tags for ${row.title}`}
                            className="w-full text-xs text-[#CBC4B7] bg-transparent border border-[#2B352F] focus:border-[#9AD174] rounded px-1.5 py-1 focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <input
                            type="date"
                            value={row.date}
                            onChange={(e) => updateRow(row.tempId, { date: e.target.value })}
                            className="text-xs font-mono tabular-nums text-[#CBC4B7] bg-transparent border border-[#2B352F] rounded px-1.5 py-1 focus:outline-none focus:border-[#9AD174]"
                          />
                        </td>
                        <td
                          className={`py-2.5 px-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            row.type === 'income' ? 'text-[#A5D882]' : 'text-[#EFEAE0]'
                          }`}
                        >
                          {row.type === 'income' ? '+' : '-'}
                          {formatMoney(row.amount, currency)}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() => removeRow(row.tempId)}
                            aria-label={`Remove ${row.title}`}
                            className="text-[#7E8880] hover:text-[#E08365] p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
