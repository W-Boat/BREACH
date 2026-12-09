import { Menu } from 'lucide-react';
import { ClassicMenuRail } from './GameMenuNav';
import type { EngineHudSnapshot, MenuLayout, ProgressiveUnlockState } from '../game/types';

export type DrawerType =
  | 'menu'
  | 'modes'
  | 'profile'
  | 'about'
  | 'share'
  | 'themes'
  | 'skins'
  | 'packs'
  | 'achievements'
  | 'stats'
  | 'leaderboard'
  | 'special'
  | 'special-invite'
  | 'genius-invite'
  | 'revive-offer'
  | 'special-intro'
  | 'missions'
  | 'settings'
  | null;

interface BottomDockProps {
  hud: EngineHudSnapshot;
  showReadyPrompt: boolean;
  layout: MenuLayout;
  unlockState: ProgressiveUnlockState;
  counts: { missions: number; achievements: number };
  onOpenDrawer: (drawer: Exclude<DrawerType, null>) => void;
}

function getReadyPrompt(hud: EngineHudSnapshot): string {
  switch (hud.mode) {
    case 'stage': return `按住画面，挑战第 ${hud.stageNumber} 关`;
    case 'bank': return '轻点入账，长按滚分';
    case 'resonance': return '瞄准同色安全块';
    case 'rhythm': return '点一下开拍，跟着鼓点轻点';
    case 'freeze': return '松手观察，按住破层';
    case 'needle': return '瞄准绿口，轻点穿针';
    case 'distortion': return '看清当前法则，再出手';
    case 'sonar': return '轻点破层，发出回声';
    case 'core': return '先破 15 层，找到核心';
    case 'community': return '破一层，母塔就少一层';
    case 'heat': return '长按升温，松手散热';
    case 'collapse': return '第一击开始追赶，连破甩开塌方线';
    default: return '轻点破一层，长按连续破层';
  }
}

export function BottomDock({ hud, showReadyPrompt, layout, unlockState, counts, onOpenDrawer }: BottomDockProps) {
  if (hud.tutorialStep !== 'OFF' || hud.phase !== 'PLAYING' || hud.hasStartedAction) return null;

  const hasRewards = counts.missions + counts.achievements > 0;
  const prompt = showReadyPrompt && (
    <p className="motion-safe:animate-pulse rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-3 py-1.5 text-center text-xs font-extrabold text-[var(--fg)]">
      {getReadyPrompt(hud)}
    </p>
  );

  if (layout === 'classic') {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-3.5 pb-[max(16px,env(safe-area-inset-bottom))]">
        {prompt}
        <div className="pointer-events-auto w-full max-w-[410px] rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-1.5 shadow-lg">
          <ClassicMenuRail unlockState={unlockState} counts={counts} onSelect={onOpenDrawer} />
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-5">
      <div className="relative mx-auto min-h-12 max-w-[960px]">
        <div className="flex min-h-12 items-end justify-center px-12 pb-2">
          {prompt}
        </div>

        <button
          type="button"
          aria-label="游戏菜单"
          aria-description={hasRewards ? '有奖励可领' : undefined}
          title="游戏菜单"
          onClick={() => onOpenDrawer('menu')}
          className="arcade-key pointer-events-auto absolute right-0 bottom-0.5 grid size-11 cursor-pointer place-items-center border-[var(--hairline)] bg-[var(--surface)] text-[var(--fg)]"
        >
          <Menu size={20} strokeWidth={2.5} aria-hidden="true" />
          {hasRewards && <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[var(--hazard)]" />}
        </button>
      </div>
    </div>
  );
}
