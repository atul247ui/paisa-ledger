import { useState } from 'react';
import { ArrowRight, CalendarDays, PieChart, ShieldCheck, Wallet } from 'lucide-react';
import { signInWithGoogle } from '@/src/lib/firebase';
import { PaytmMark, PhonePeMark } from '@/src/components/ChannelMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import type { ThemeMode } from '@/src/lib/theme';

const DESK_IMAGE = '/src/assets/images/signin_desk_editorial_1797704893076.jpg';

interface SignInScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function SignInScreen({ theme, onToggleTheme }: SignInScreenProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Sign-in could not be completed. Please allow popups and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen canvas-ambient flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="h-16 px-6 lg:px-10 bg-[#0F1311] border-b border-[#2B352F] flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-[#EFEAE0] whitespace-nowrap shrink-0">
          PaisaLedger
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#949D96]">
          <a href="#features" className="hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0">
            Features
          </a>
          <a href="#upi" className="hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0">
            Paytm &amp; PhonePe
          </a>
          <a href="#privacy" className="hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0">
            Security
          </a>
        </nav>
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="btn-primary px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Continue with Google'}
          </button>
        </div>
      </header>

      {/* Main editorial two-column split */}
      <main className="flex-1 flex items-center justify-center px-6 py-10 lg:py-16">
        <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left column: clear copy & primary CTA */}
          <section className="lg:col-span-6 card-elevated rounded-2xl p-8 lg:p-12 flex flex-col justify-between gap-10">
            <div className="space-y-6">
              <div className="flex items-center gap-2 text-xs font-medium text-[#949D96]">
                <span>Monthly Budget</span>
                <span aria-hidden="true">·</span>
                <span>Subscriptions</span>
                <span aria-hidden="true">·</span>
                <span>UPI Tracker</span>
              </div>

              <h1
                className="font-display text-3xl lg:text-5xl font-bold tracking-tight text-[#EFEAE0] leading-[1.1]"
                style={{ textWrap: 'balance' }}
              >
                Every rupee, renewal, and UPI payment in one clear ledger.
              </h1>

              <p className="text-[15px] leading-relaxed text-[#949D96] max-w-[52ch]">
                Track monthly income and expenses by category, visualize cash flow with clean charts, monitor Paytm and PhonePe payments, stay ahead of recurring renewals, and reach your savings goals.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={loading}
                  className="btn-primary inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <span>{loading ? 'Connecting account...' : 'Sign in with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {error && (
                <p className="text-sm text-[#E08365] font-medium" role="alert">
                  {error}
                </p>
              )}
            </div>

            <div
              id="upi"
              className="pt-6 border-t border-[#2B352F] flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <PaytmMark className="w-6 h-6" />
                  <span className="text-sm font-semibold text-[#EFEAE0]">Paytm</span>
                </div>
                <span className="text-[#CBC4B7]" aria-hidden="true">/</span>
                <div className="flex items-center gap-1.5">
                  <PhonePeMark className="w-6 h-6" />
                  <span className="text-sm font-semibold text-[#EFEAE0]">PhonePe</span>
                </div>
              </div>
              <p className="text-xs text-[#949D96]">
                Quick-entry logging &amp; statement parsing
              </p>
            </div>
          </section>

          {/* Right column: editorial photography + restrained overlay */}
          <section className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#2B352F] bg-[#202A24] min-h-[340px] flex flex-col justify-end">
            <img
              src={DESK_IMAGE}
              alt="Calm minimalist finance workspace with ledger notebook, pen, and phone"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 surface-scrim" />
            <div id="features" className="photo-overlay relative p-8 lg:p-10 text-white space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <PieChart className="w-4 h-4 text-[#5FA8D3]" />
                    <span>Category Charts</span>
                  </div>
                  <p className="text-xs text-[#DDD7CB] leading-relaxed">
                    Monthly breakdowns, daily cash flow, and budget caps.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Wallet className="w-4 h-4 text-[#A48BC7]" />
                    <span>UPI Import</span>
                  </div>
                  <p className="text-xs text-[#DDD7CB] leading-relaxed">
                    Auto-categorize Paytm &amp; PhonePe SMS alerts or CSV exports.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <CalendarDays className="w-4 h-4 text-[#D8B26E]" />
                    <span>Renewal Strip</span>
                  </div>
                  <p className="text-xs text-[#DDD7CB] leading-relaxed">
                    See upcoming autopay mandates and log renewals in one click.
                  </p>
                </div>
                <div id="privacy" className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <ShieldCheck className="w-4 h-4 text-[#A5D882]" />
                    <span>Private by Design</span>
                  </div>
                  <p className="text-xs text-[#DDD7CB] leading-relaxed">
                    Each ledger is strictly isolated to your signed-in account.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
