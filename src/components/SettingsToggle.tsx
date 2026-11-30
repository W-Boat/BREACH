import type { ReactNode } from 'react';
import { SwitchIndicator } from './SwitchIndicator';

interface SettingsToggleProps {
  label: string;
  icon: ReactNode;
  checked: boolean;
  onToggle: () => void;
  className?: string;
}

export function SettingsToggle({ label, icon, checked, onToggle, className = '' }: SettingsToggleProps) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={onToggle}
      className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 py-2 text-left text-xs font-extrabold hover:border-[var(--fg)]/45 focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}>
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0" aria-hidden="true">{icon}</span>
        {label}
      </span>
      <SwitchIndicator checked={checked} />
    </button>
  );
}
