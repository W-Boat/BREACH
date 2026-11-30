import { Award, Gamepad2, BarChart3, Layers, Palette, SlidersHorizontal, SwatchBook, Trophy } from 'lucide-react';
import { APP_VERSION, SPECIAL_MODES } from '../game/config';
import type {
  EngineHudSnapshot,
  ProgressiveUnlockState,
} from '../game/types';

export type DrawerType =
  | 'themes'
  | 'skins'
  | 'achievements'
  | 'stats'
  | 'leaderboard'
  | 'special'
  | 'missions'
  | 'settings'
  | null;

interface BottomDockProps {
  hud: EngineHudSnapshot;
  unlockState: ProgressiveUnlockState;
  showReadyPrompt?: boolean;
  claimableAchievements: number;
  claimableMissions: number;
  onOpenDrawer: (drawer: Exclude<DrawerType, null>) => void;
}

export function BottomDock({
  hud,
  unlockState,
  showReadyPrompt = false,
  claimableAchievements,
  claimableMissions,
  onOpenDrawer,
}: BottomDockProps) {
  const visible =
    hud.tutorialStep === 'OFF' &&
    hud.phase === 'PLAYING' &&
    !hud.hasStartedAction;

  if (!visible) return null;

  // 渐进式底栏入口：纯图标高级感（2 -> 4 -> 6 键渐进展开）
  const dockItems: Array<{
    id: Exclude<DrawerType, null>;
    icon: React.ReactNode;
    label: string;
    badgeCount?: number;
  }> = [
    {
      id: 'missions',
      icon: <Layers strokeWidth={2} className="h-[19px] w-[19px]" />,
      label: '悬赏',
      badgeCount: claimableMissions,
    },
  ];

  dockItems.push({
    id: 'special',
    icon: <Gamepad2 strokeWidth={2} className="h-[19px] w-[19px]" />,
    label: '特殊玩法',
  });

  dockItems.push({
    id: 'themes',
    icon: <SwatchBook strokeWidth={2} className="h-[19px] w-[19px]" />,
    label: '主题',
  });

  if (unlockState.skinsUnlocked) {
    dockItems.push({
      id: 'skins',
      icon: <Palette strokeWidth={2} className="h-[19px] w-[19px]" />,
      label: '外观',
    });
  }
  if (unlockState.achievementsUnlocked) {
    dockItems.push({
      id: 'achievements',
      icon: <Award strokeWidth={2} className="h-[19px] w-[19px]" />,
      label: '成就',
      badgeCount: claimableAchievements,
    });
  }
  if (unlockState.statsAndLeaderboardUnlocked) {
    dockItems.push({
      id: 'stats',
      icon: <BarChart3 strokeWidth={2} className="h-[19px] w-[19px]" />,
      label: '战绩',
    });
    dockItems.push({
      id: 'leaderboard',
      icon: <Trophy strokeWidth={2} className="h-[19px] w-[19px]" />,
      label: '排行',
    });
  }

  dockItems.push({
    id: 'settings',
    icon: <SlidersHorizontal strokeWidth={2} className="h-[19px] w-[19px]" />,
    label: '设置',
  });

  const maxDockWidth =
    dockItems.length <= 2
      ? 'max-w-[168px]'
      : dockItems.length <= 4
      ? 'max-w-[300px]'
      : 'max-w-[488px]';

  const readyPromptText =
    hud.mode === 'stage'
      ? `按住屏幕任意处 · 挑战第 ${hud.stageNumber} 关`
      : hud.mode === 'bank' ? '轻点入账 · 长按滚分'
      : hud.mode === 'resonance' ? '瞄准同色安全块'
      : hud.mode === 'rhythm' ? '点一下开拍，跟着鼓点轻点'
      : SPECIAL_MODES.find((mode) => mode.id === hud.mode)?.subtitle ?? '轻点破一层 · 长按连续破层';

  // 若解锁提示包含前后两句，拆成清晰两行，每行都附带独立高对比度背景胶囊，在黑白塔身上也清晰易读
  const unlockHintLines = unlockState.nextMilestoneHint
    ? unlockState.nextMilestoneHint
        .split('，')
        .map((part) => part.trim())
        .filter(Boolean)
    : [];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-3.5 pb-[max(16px,env(safe-area-inset-bottom))]">
      {/* 开局轻盈呼吸引导 + 渐进式解锁双行小字提示（每一行均配备独立高对比度背景胶囊） */}
      {(showReadyPrompt || unlockHintLines.length > 0) && (
        <div className="pointer-events-none flex max-w-full flex-col items-center gap-1.5">
          {showReadyPrompt && (
            <div className="animate-pulse rounded-full border border-[var(--hairline)] bg-[var(--surface)]/95 px-3.5 py-1 text-xs font-bold tracking-[0.06em] text-[var(--fg)] shadow-[0_6px_18px_rgba(10,10,10,0.12)] backdrop-blur-md">
              {readyPromptText}
            </div>
          )}

          {unlockHintLines.length > 0 && (
            <div className="flex max-w-full flex-col items-center gap-1">
              {unlockHintLines.map((line, idx) => (
                <div
                  key={idx}
                  className="max-w-full rounded-full border border-[var(--hairline)] bg-[var(--surface)]/95 px-3 py-0.5 text-center text-[11px] font-semibold tracking-[0.02em] text-[var(--fg)] shadow-[0_4px_14px_rgba(10,10,10,0.12)] backdrop-blur-md"
                >
                  {line}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 纯图标悬浮圆角底栏（2 -> 4 -> 6 键渐进式展开） */}
      <div className={`animate-dock-up pointer-events-auto flex w-full flex-col items-center ${maxDockWidth}`}>
        <div
          className="grid w-full gap-1 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/95 p-1.5 shadow-[0_12px_36px_rgba(10,10,10,0.1)] backdrop-blur-md"
          style={{ gridTemplateColumns: `repeat(${dockItems.length}, minmax(0, 1fr))` }}
        >
          {dockItems.map((item) => (
            <DockButton
              key={item.id}
              icon={item.icon}
              label={item.label}
              badgeCount={item.badgeCount}
              onClick={() => onOpenDrawer(item.id)}
            />
          ))}
        </div>
      </div>

      {/* 局前待机页右下角极简版本号（开砸后随底栏同步退场，不遮挡对局视野） */}
      <div className="pointer-events-none fixed right-3 bottom-[max(8px,env(safe-area-inset-bottom))] z-10 rounded-md bg-[var(--surface)]/85 px-1.5 py-0.5 font-mono-num text-[10px] font-bold tracking-[0.04em] text-[var(--muted)] backdrop-blur-xs">
        {APP_VERSION}
      </div>
    </div>
  );
}

interface DockButtonProps {
  icon: React.ReactNode;
  label: string;
  badgeCount?: number;
  onClick: () => void;
}

function DockButton({ icon, label, badgeCount = 0, onClick }: DockButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className="relative flex h-11 items-center justify-center rounded-xl text-[var(--fg)] transition-all duration-150 hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] active:scale-[0.93] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--border)] cursor-pointer"
    >
      {icon}
      {badgeCount > 0 && (
        <span className="animate-status-pop font-mono-num absolute top-1 right-[calc(50%-18px)] min-w-[15px] rounded-full bg-[var(--inv-bg)] px-1 text-center text-[9px] leading-[15px] font-bold text-[var(--inv-fg)]">
          {badgeCount}
        </span>
      )}
    </button>
  );
}
