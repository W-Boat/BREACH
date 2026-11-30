interface DifficultySignalProps {
  tier: number;
  color: string;
}

export function DifficultySignal({ tier, color }: DifficultySignalProps) {
  return (
    <span className="flex shrink-0 items-end gap-[2px]" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((bar) => (
        <span key={bar} className="w-[3px] rounded-[1px]" style={{
          height: `${5 + bar * 1.6}px`,
          backgroundColor: bar <= tier ? color : 'var(--fg)',
          opacity: bar <= tier ? 0.96 : 0.18,
        }} />
      ))}
    </span>
  );
}
