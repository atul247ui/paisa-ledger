import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '@/src/lib/theme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  className?: string;
}

export function ThemeToggle({ theme, onToggle, className = '' }: ThemeToggleProps) {
  const isLight = theme === 'light';
  const label = isLight ? 'Switch to dark theme' : 'Switch to light theme';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      aria-pressed={isLight}
      className={`theme-toggle-btn inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${className}`}
    >
      {isLight ? (
        <>
          <Moon className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Dark</span>
        </>
      ) : (
        <>
          <Sun className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Light</span>
        </>
      )}
    </button>
  );
}
