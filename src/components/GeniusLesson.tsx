import { TOWER_MECHANICS } from '../game/engine/TowerMechanics';
import type { EngineHudSnapshot, PerkClaimMode } from '../game/types';
import { MechanicIcon } from './MechanicIcon';

export function GeniusLesson({ drill, claimMode, onSkip }: {
  drill: NonNullable<EngineHudSnapshot['geniusDrill']>;
  claimMode: PerkClaimMode;
  onSkip: () => void;
}) {
  const lesson = drill.id === 'choice'
    ? { name: '三选一强化', cue: claimMode === 'auto'
      ? '等想要的编号转到球下，砸穿就能领取强化。'
      : '等想要的编号转到球下，再长按蓄力砸穿。' }
    : TOWER_MECHANICS[drill.id];
  return (
    <section aria-label="天才教学" className="grid gap-1.5 px-2 py-1.5">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--inv-bg)] text-[var(--inv-fg)]">
          <MechanicIcon id={drill.id} size={21} />
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="font-mono-num text-[10px] font-bold">天才训练 {drill.step}/{drill.count}</p>
          <h2 className="text-sm leading-tight font-black">{lesson.name}</h2>
        </div>
        <button type="button" onClick={onSkip} className="arcade-key pointer-events-auto min-h-9 shrink-0 cursor-pointer border-[var(--hairline)] bg-[var(--surface)] px-2 text-xs font-bold">跳过</button>
      </div>
      <p className="text-xs leading-snug font-semibold">{lesson.cue}</p>
      <div aria-hidden="true" className="flex gap-1">
        {Array.from({ length: drill.count }, (_, index) => <span key={index} className={`h-0.5 flex-1 rounded-full
          ${index < drill.step ? 'bg-[var(--fg)]' : 'bg-[var(--hairline)]'}`} />)}
      </div>
    </section>
  );
}
