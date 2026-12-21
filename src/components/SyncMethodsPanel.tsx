import { useState } from 'react';
import { Check, Copy, Mail, Play, Smartphone } from 'lucide-react';

interface SyncMethodsPanelProps {
  onTestCapture: (sampleAlert: string) => void;
}

export function SyncMethodsPanel({ onTestCapture }: SyncMethodsPanelProps) {
  const [platform, setPlatform] = useState<'android' | 'ios'>('android');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-app-url';
  const captureTemplateUrl =
    platform === 'android'
      ? `${origin}/?capture={notification_text}`
      : `${origin}/?capture=[Shortcut Input]`;

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      {/* Real-time Phone Auto-Capture Link */}
      <div className="card-elevated rounded-xl p-6 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[#1F382B] text-[#A5D882] flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                  Phone Auto-Capture Link
                </h2>
                <p className="text-xs text-[#949D96]">
                  Forward Paytm, PhonePe &amp; bank SMS alerts directly to PaisaLedger
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1 p-0.5 bg-[#232B26] rounded-md shrink-0">
              <button
                type="button"
                onClick={() => setPlatform('android')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer transition-colors ${
                  platform === 'android'
                    ? 'bg-[#1C221E] text-[#EFEAE0] border border-[#3B4940]'
                    : 'text-[#949D96] hover:text-[#EFEAE0]'
                }`}
              >
                Android
              </button>
              <button
                type="button"
                onClick={() => setPlatform('ios')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer transition-colors ${
                  platform === 'ios'
                    ? 'bg-[#1C221E] text-[#EFEAE0] border border-[#3B4940]'
                    : 'text-[#949D96] hover:text-[#EFEAE0]'
                }`}
              >
                iPhone
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#232B26] border border-[#2B352F] rounded-lg px-3 py-2">
            <code className="text-[11px] font-mono text-[#CBC4B7] truncate flex-1">
              {captureTemplateUrl}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(captureTemplateUrl)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A5D882] hover:underline shrink-0 cursor-pointer"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {platform === 'android' ? (
            <ol className="text-xs text-[#CBC4B7] space-y-1.5 leading-relaxed list-decimal list-inside">
              <li>Install <strong>MacroDroid</strong> or <strong>Tasker</strong> on your phone.</li>
              <li>Set trigger: <strong>Notification Received</strong> from Paytm, PhonePe, or your bank SMS app.</li>
              <li>Set action: <strong>Open URL</strong> with the link above (URL-encode the alert text).</li>
              <li>PaisaLedger opens with the parsed payment ready to confirm in one tap.</li>
            </ol>
          ) : (
            <ol className="text-xs text-[#CBC4B7] space-y-1.5 leading-relaxed list-decimal list-inside">
              <li>Open <strong>Shortcuts → Automation → Message</strong> on your iPhone.</li>
              <li>Match bank debit senders or text containing <strong>debited</strong> / <strong>Rs.</strong> / <strong>UPI</strong>.</li>
              <li>Add <strong>URL Encode</strong> → <strong>Open URLs</strong> using the link above.</li>
              <li>Note: iOS only automates SMS alerts, not Paytm/PhonePe app popups.</li>
            </ol>
          )}
        </div>

        <div className="pt-3 border-t border-[#262F29] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#949D96]">
            Runs privately in your browser — no external relay server. Silent UPI Lite spends are covered by the statement importer above.
          </p>
          <button
            type="button"
            onClick={() =>
              onTestCapture(
                'Paid Rs.340.00 to Swiggy via PhonePe UPI on 20-12-2026. Ref No 635412990011.'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#121A14] bg-[#9AD174] rounded-lg hover:bg-[#AEDB8D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3 h-3" />
            <span>Test Capture</span>
          </button>
        </div>
      </div>

      {/* Gmail Sync Status Card */}
      <div className="card-elevated rounded-xl p-6 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#2B2924] text-[#D8B26E] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[#EFEAE0]">
                Gmail Alert Sync
              </h2>
              <p className="text-xs text-[#949D96]">
                Scan emailed Paytm, PhonePe &amp; bank debit receipts (read-only)
              </p>
            </div>
          </div>

          <p className="text-xs text-[#CBC4B7] leading-relaxed">
            When Gmail permission is enabled for this app, PaisaLedger searches only for payment receipts and bank alert emails — it never sends, edits, or deletes messages.
          </p>

          <div className="rounded-lg bg-[#232B26] border border-[#2B352F] px-3.5 py-2.5 space-y-1">
            <p className="text-[11px] font-medium text-[#949D96]">Example Gmail filter query</p>
            <p className="text-[11px] font-mono text-[#CBC4B7] break-all">
              from:(paytm OR phonepe OR hdfcbank OR icicibank OR sbi OR axisbank) (debited OR paid OR receipt OR UPI)
            </p>
          </div>

          <p className="text-xs text-[#949D96] leading-relaxed">
            Since small QR scans and UPI Lite payments do not always send emails, pair this with the PDF, Excel, and CSV statement importer above for complete coverage.
          </p>
        </div>

        <div className="pt-3 border-t border-[#262F29] flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#D8B26E]">
            Awaiting Gmail permission in chat setup card
          </span>
        </div>
      </div>
    </section>
  );
}
