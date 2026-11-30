import { SPECIAL_MODES, isSpecialMode } from '../game/config';
import { getTodayInfo } from '../game/prng';
import { SHARED_TOWER_DEPTH, THEME_MILESTONE, type SharedTowerSnapshot } from '../game/services/SharedTower';
import type { GameMode } from '../game/types';

interface Props {
  active: GameMode;
  sharedTower: SharedTowerSnapshot;
  onSelect: (mode: GameMode) => void;
}

export function SpecialModesPanel({ active, sharedTower, onSelect }: Props) {
  const today = getTodayInfo();
  const day = Math.floor(Date.parse(today.iso) / 86_400_000);
  const index = day % SPECIAL_MODES.length;
  const featured = SPECIAL_MODES[index];
  const others = SPECIAL_MODES.filter((mode) => mode !== featured);
  const complete = sharedTower.dug >= SHARED_TOWER_DEPTH;
  const nextPalette = (Math.floor(sharedTower.dug / THEME_MILESTONE) + 1) * THEME_MILESTONE;

  return (
    <section className="space-y-3" aria-labelledby="special-mode-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="special-mode-title" className="text-xl font-black">特殊玩法</h2>
        {isSpecialMode(active) && (
          <button type="button" onClick={() => onSelect('endless')}
            className="cursor-pointer rounded-lg border border-black/15 px-2.5 py-1.5 text-xs font-bold hover:border-black/50">
            返回无尽
          </button>
        )}
      </div>
      {[featured, ...others].map((mode) => (
        <button key={mode.id} type="button" onClick={() => onSelect(mode.id)}
          className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-colors hover:border-black/50 ${mode === featured ? 'border-[#B4CAAE] bg-[#EDF4E8]' : 'border-black/15 bg-neutral-50'}`}>
          <img src={`${import.meta.env.BASE_URL}assets/special/${mode.id}.png`} alt="" width={40} height={40}
            className="h-10 w-10 shrink-0 [image-rendering:pixelated]" />
          <span className="min-w-0">
            {mode === featured && <span className="mb-0.5 block text-[11px] font-bold text-[#3F5F3C]">今日特供</span>}
            <span className="block text-sm font-extrabold">{mode.name}</span>
            <span className="mt-1 block text-xs leading-relaxed text-neutral-600">{mode.ruleSummary}</span>
          </span>
        </button>
      ))}
      <details className="rounded-xl border border-black/10 p-3 text-xs">
        <summary className="cursor-pointer font-bold">母塔碑文 · 本地赛季</summary>
        <p className="mt-2 text-neutral-600">剩余 {(SHARED_TOWER_DEPTH - sharedTower.dug).toLocaleString('zh-CN')} 层</p>
        <progress
          aria-label="母塔赛季总进度"
          value={sharedTower.dug}
          max={SHARED_TOWER_DEPTH}
          className="mt-1 block h-2 w-full accent-[#395B47]"
        />
        <p className="mt-1 text-neutral-600">
          {complete ? '本地赛季已完成' : `再凿 ${(nextPalette - sharedTower.dug).toLocaleString('zh-CN')} 层解锁下一款配色`}
        </p>
        {sharedTower.inscriptions.length === 0 ? (
          <p className="mt-1 text-neutral-600">首位尾刀者将在第 10,000 层刻名。</p>
        ) : (
          <ol className="mt-2 max-h-44 space-y-1.5 overflow-auto">
            {[...sharedTower.inscriptions].reverse().map(({ layer, playerId }) => (
              <li key={layer} className="flex flex-wrap justify-between gap-1">
                <span>{layer.toLocaleString('zh-CN')} 层</span>
                <span className="font-mono-num">{playerId}</span>
              </li>
            ))}
          </ol>
        )}
      </details>
    </section>
  );
}
