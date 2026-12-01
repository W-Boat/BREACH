import { ArrowRight, Play, ScrollText } from 'lucide-react';
import { SPECIAL_MODES, isSpecialMode } from '../game/config';
import { getTodayInfo } from '../game/prng';
import { SHARED_TOWER_DEPTH, THEME_MILESTONE, type SharedTowerSnapshot } from '../game/services/SharedTower';
import { TowerSwatch } from './TowerSwatch';
import type { GameMode, SpecialMode } from '../game/types';

interface Props {
  active: GameMode;
  sharedTower: SharedTowerSnapshot;
  onSelect: (mode: GameMode) => void;
}

const quickRules: Record<SpecialMode, string> = {
  bank: '松手存分，撞斜纹清空',
  resonance: '同色五连，炸穿六层',
  rhythm: '踩准鼓点，一击破甲',
  freeze: '松手慢放，按下全速',
  needle: '瞄准绿口，一击穿三层',
  distortion: '每十层换一条法则',
  sonar: '轻点照亮下方五层',
  core: '瞄准弱点，打碎核心',
  community: '一起凿穿百万层母塔',
  heat: '高温得分 ×2.5，满温停砸',
  collapse: '连破震退塌方，撞斜纹会被追近',
};

export function ModeIcon({ mode, size, className = '' }: { mode: SpecialMode; size: number; className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}assets/special/${mode}.png`}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 [image-rendering:pixelated] ${className}`}
    />
  );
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
    <section className="space-y-4">
      <button
        type="button"
        onClick={() => onSelect(featured.id)}
        className="arcade-key group grid min-h-40 w-full cursor-pointer grid-cols-[minmax(0,1fr)_minmax(96px,36%)] items-stretch overflow-hidden border-[var(--inv-bg)] bg-[var(--inv-bg)] text-left text-[var(--inv-fg)]"
      >
        <span className="relative z-10 flex min-w-0 flex-col items-start justify-center px-4 py-3.5 sm:px-6 sm:py-5">
          <span className="text-xs font-bold">今日特供</span>
          <span className="mt-1 text-[clamp(21px,6.5vw,32px)] font-black leading-tight">{featured.name}</span>
          <span className="mt-1.5 text-xs font-medium leading-snug">{quickRules[featured.id]}</span>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[var(--inv-fg)] px-2.5 py-1.5 text-xs font-black text-[var(--inv-bg)]">
            <Play size={12} fill="currentColor" aria-hidden="true" />
            开玩
          </span>
        </span>
        <span className="arcade-preview relative flex min-w-0 flex-col items-center justify-center overflow-hidden" aria-hidden="true">
          <TowerSwatch className="!w-[80%]"
            ball={<ModeIcon mode={featured.id} size={64} className="mb-1 size-16 sm:size-20" />} />
        </span>
      </button>

      <div className="grid grid-cols-2 gap-x-2.5 gap-y-3" aria-label="全部其他玩法">
        {others.map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => onSelect(mode.id)}
            className="arcade-key flex min-h-[70px] min-w-0 cursor-pointer items-center gap-2 border-[var(--hairline)] bg-[var(--surface)] p-2 text-left text-[var(--fg)] sm:p-3"
          >
            <ModeIcon mode={mode.id} size={36} className="size-8 sm:size-10" />
            <span className="min-w-0 flex-1">
              <span className="block whitespace-nowrap text-xs font-black sm:text-sm">{mode.name}</span>
              <span className="mt-0.5 block text-[11px] font-semibold leading-snug text-[var(--muted)]">{quickRules[mode.id]}</span>
            </span>
            <ArrowRight size={13} aria-hidden="true" className="hidden shrink-0 sm:block" />
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3 pt-1">
        <details className="min-w-0 flex-1 text-xs text-[var(--fg)]">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 py-2 font-bold">
            <ScrollText size={15} aria-hidden="true" />
            查看母塔碑文
          </summary>
          <p className="mt-1 text-[var(--muted)]">本地赛季</p>
          <p className="mt-2 text-[var(--muted)]">剩余 {(SHARED_TOWER_DEPTH - sharedTower.dug).toLocaleString('zh-CN')} 层</p>
          <progress
            aria-label="母塔赛季总进度"
            value={sharedTower.dug}
            max={SHARED_TOWER_DEPTH}
            className="mt-1 block h-2 w-full accent-[var(--slab)]"
          />
          <p className="mt-1 text-[var(--muted)]">
            {complete ? '本地赛季已完成' : `再凿 ${(nextPalette - sharedTower.dug).toLocaleString('zh-CN')} 层解锁下一款配色`}
          </p>
          {sharedTower.inscriptions.length === 0 ? (
            <p className="mt-1 text-[var(--muted)]">首位尾刀者将在第 10,000 层刻名。</p>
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
        {isSpecialMode(active) && (
          <button type="button" onClick={() => onSelect('endless')}
            className="cursor-pointer py-2 text-xs font-bold text-[var(--fg)] underline-offset-2 hover:underline">
            返回无尽
          </button>
        )}
      </div>
    </section>
  );
}
