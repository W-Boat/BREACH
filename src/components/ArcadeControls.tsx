export const ARCADE_CONTROL = 'arcade-key arcade-control';
export const ARCADE_PRIMARY = `${ARCADE_CONTROL} arcade-control-primary`;

export function ArcadeSegments<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T | null;
  onChange: (option: T) => void;
}) {
  const selected = options.findIndex(([id]) => id === value);
  return (
    <div role="group" aria-label={label} className="relative grid rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {selected >= 0 && <span aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 left-1 rounded-lg bg-[var(--inv-bg)] motion-safe:transition-transform motion-safe:duration-200"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${selected * 100}%)` }} />}
      {options.map(([id, text]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
        className="relative z-10 min-h-9 cursor-pointer rounded-lg px-1 text-xs leading-tight font-bold text-[var(--fg)] focus-visible:z-20 focus-visible:outline-2 aria-pressed:text-[var(--inv-fg)]">
        {text}
      </button>)}
    </div>
  );
}
