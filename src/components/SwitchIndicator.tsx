export function SwitchIndicator({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative h-6 w-11 shrink-0 rounded-full motion-safe:transition-colors ${checked ? 'bg-[var(--inv-bg)]' : 'bg-[var(--surface-subtle)]'}`}
    >
      <span
        className={`absolute top-[3px] left-[3px] size-4.5 rounded-full shadow-xs motion-safe:transition-transform ${checked ? 'translate-x-5 bg-[var(--inv-fg)]' : 'bg-[var(--fg)]'}`}
      />
    </span>
  );
}
