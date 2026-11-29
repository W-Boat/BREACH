import { Award, BarChart3, Layers, Palette, SlidersHorizontal, Trophy } from 'lucide-react';
import type {
  EngineHudSnapshot,
  ProgressiveUnlockState,
} from '../game/types';

export type DrawerType =
  | 'skins'
  | 'achievements'
  | 'stats'
  | 'leaderboard'
  | 'missions'
  | 'settings'
  | null;

interface BottomDockProps {
  hud: EngineHudSnapshot;
  unlockState: ProgressiveUnlockState;
  claimableAchievements: number;
  claimableMissions: number;
  onOpenDrawer: (drawer: Exclude<DrawerType, null>) => void;
}

export function BottomDock({
  hud,
  unlockState,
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
      : 'max-w-[408px]';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3.5 pb-[max(16px,env(safe-area-inset-bottom))]">
      <div className={`animate-dock-up pointer-events-auto flex w-full flex-col items-center gap-2 ${maxDockWidth}`}>
        {/* 渐进式解锁里程碑轻提示（仅 Stage 0–1 展示） */}
        {unlockState.nextMilestoneHint && (
          <div className="text-center text-[11px] font-semibold tracking-[0.02em] text-[var(--muted)]">
            {unlockState.nextMilestoneHint}
          </div>
        )}

        {/* 纯图标悬浮圆角底栏（2 -> 4 -> 6 键渐进式展开） */}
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
