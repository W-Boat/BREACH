import {
  Award,
  BarChart3,
  Gamepad2,
  Layers,
  Palette,
  SwatchBook,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isSpecialMode, SPECIAL_MODES } from '../game/config';
import { DEFAULT_TOWER_LENGTH, DEFAULT_TOWER_WIDTH } from '../game/engine/CanvasRenderer';
import type { ProgressionStore } from '../game/services/ProgressionStore';
import type {
  BackendAdapter,
  ThemeSelection,
  GameMode,
  HapticMode,
  HudBuffLayout,
  PerkClaimMode,
  PlayerProfile,
  ProgressiveUnlockState,
} from '../game/types';
import { AchievementsDrawer } from './AchievementsDrawer';
import type { DrawerType } from './BottomDock';
import { LeaderboardDrawer } from './LeaderboardDrawer';
import { MissionsDrawer } from './MissionsDrawer';
import { SettingsDrawer } from './SettingsDrawer';
import { SkinsDrawer } from './SkinsDrawer';
import { StatsDrawer } from './StatsDrawer';
import { ThemeDrawer } from './ThemeDrawer';

export type HubTab = Exclude<DrawerType, null>;

interface SecondaryHubProps {
  activeTab: HubTab;
  unlockState: ProgressiveUnlockState;
  onChangeTab: (tab: HubTab) => void;
  onSelectMode: (mode: GameMode) => void;
  onClose: () => void;
  profile: PlayerProfile;
  currentMode: GameMode;
  missionsInitialTab?: 'missions' | 'stages';
  store: ProgressionStore;
  backend: BackendAdapter;
  muted: boolean;
  claimableAchievements: number;
  claimableMissions: number;
  onBuyOrEquipSkin: (skinId: string) => void;
  onSelectTheme: (theme: ThemeSelection) => void;
  onUploadOrbImage: (dataUrl: string | null) => void;
  onClaimAchievement: (id: string) => void;
  onClaimAllAchievements: () => void;
  onClaimMission: (id: string) => void;
  onStartStage: (stageNumber: number) => void;
  onUpdateNickname: (name: string) => void;
  onToggleMute: () => void;
  onChangeHaptic: (mode: HapticMode) => void;
  onChangeTowerLength: (val: number) => void;
  onChangeTowerWidth: (val: number) => void;
  onChangePerkClaimMode: (mode: PerkClaimMode) => void;
  onChangeHudBuffLayout: (layout: HudBuffLayout) => void;
  osDarkMode: boolean;
  onToggleAutoNightTheme: (enabled: boolean) => void;
  onReplayTutorial: () => void;
}

const HUB_TABS: Array<{
  id: HubTab;
  label: string;
  icon: typeof Layers;
}> = [
  { id: 'special', label: '特殊玩法', icon: Gamepad2 },
  { id: 'missions', label: '悬赏', icon: Layers },
  { id: 'themes', label: '主题', icon: SwatchBook },
  { id: 'skins', label: '外观', icon: Palette },
  { id: 'achievements', label: '成就', icon: Award },
  { id: 'stats', label: '战绩', icon: BarChart3 },
  { id: 'leaderboard', label: '排行', icon: Trophy },
  { id: 'settings', label: '设置', icon: SlidersHorizontal },
];

/**
 * 极简无顶栏二级页面中心
 * - 移除顶栏，点击空白遮罩区域即可关闭（移动端顶部留出轻盈空白点击区，桌面端点击四周关闭）
 * - 底部常驻纯图标滑动胶囊导航栏，提升建筑级高级感
 */
export function SecondaryHub({
  activeTab,
  unlockState,
  onChangeTab,
  onSelectMode,
  onClose,
  profile,
  currentMode,
  missionsInitialTab = 'missions',
  store,
  backend,
  muted,
  claimableAchievements,
  claimableMissions,
  onBuyOrEquipSkin,
  onSelectTheme,
  onUploadOrbImage,
  onClaimAchievement,
  onClaimAllAchievements,
  onClaimMission,
  onStartStage,
  onUpdateNickname,
  onToggleMute,
  onChangeHaptic,
  onChangeTowerLength,
  onChangeTowerWidth,
  onChangePerkClaimMode,
  onChangeHudBuffLayout,
  osDarkMode,
  onToggleAutoNightTheme,
  onReplayTutorial,
}: SecondaryHubProps) {
  const visibleTabs = HUB_TABS.filter((tab) => {
    if (tab.id === activeTab) return true;
    if (tab.id === 'special' || tab.id === 'missions' || tab.id === 'themes' || tab.id === 'settings') return true;
    if (tab.id === 'skins') return unlockState.skinsUnlocked;
    if (tab.id === 'achievements') return unlockState.achievementsUnlocked;
    if (tab.id === 'stats' || tab.id === 'leaderboard') {
      return unlockState.statsAndLeaderboardUnlocked;
    }
    return true;
  });

  const prevIdxRef = useRef<number>(
    Math.max(
      0,
      visibleTabs.findIndex((t) => t.id === activeTab)
    )
  );
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [direction, setDirection] = useState<'right' | 'left'>('right');

  const activeIdx = Math.max(
    0,
    visibleTabs.findIndex((t) => t.id === activeTab)
  );

  const handleSelectTab = (next: HubTab) => {
    if (next === activeTab) return;
    const prevIdx = visibleTabs.findIndex((t) => t.id === activeTab);
    const nextIdx = visibleTabs.findIndex((t) => t.id === next);
    setDirection(nextIdx >= prevIdx ? 'right' : 'left');
    prevIdxRef.current = nextIdx;
    onChangeTab(next);
  };

  const isSwipeBlockedTarget = (
    target: EventTarget | null,
    boundary: HTMLElement
  ): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    if (
      target.closest(
        'input, textarea, select, [role="slider"], [data-no-tab-swipe]'
      )
    ) {
      return true;
    }
    let node: HTMLElement | null = target;
    while (node && node !== boundary) {
      if (node.scrollWidth > node.clientWidth + 2) {
        const style = window.getComputedStyle(node);
        if (
          style.overflowX === 'auto' ||
          style.overflowX === 'scroll'
        ) {
          return true;
        }
      }
      node = node.parentElement;
    }
    return false;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    if (isSwipeBlockedTarget(e.target, e.currentTarget)) {
      touchStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchCancel = () => {
    touchStartRef.current = null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    if (isSwipeBlockedTarget(e.target, e.currentTarget)) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.45) {
      if (dx < 0 && activeIdx < visibleTabs.length - 1) {
        handleSelectTab(visibleTabs[activeIdx + 1].id);
      } else if (dx > 0 && activeIdx > 0) {
        handleSelectTab(visibleTabs[activeIdx - 1].id);
      }
    }
  };

  useEffect(() => {
    const nextIdx = visibleTabs.findIndex((t) => t.id === activeTab);
    if (nextIdx !== -1 && nextIdx !== prevIdxRef.current) {
      setDirection(nextIdx >= prevIdxRef.current ? 'right' : 'left');
      prevIdxRef.current = nextIdx;
    }
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [activeTab, visibleTabs]);

  const tabAriaLabel = HUB_TABS.find((t) => t.id === activeTab)?.label || '功能面板';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tabAriaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-hub-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/42 pt-[max(48px,calc(env(safe-area-inset-top)+24px))] backdrop-blur-[4px] sm:items-center sm:p-5"
    >
      <div className="animate-hub-sheet flex h-full w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#0A0A0A] shadow-[0_24px_64px_rgba(10,10,10,0.24)] sm:h-[min(86dvh,780px)] sm:max-w-[680px] sm:rounded-3xl sm:border sm:border-black/12">
        {/* 中部带方向滑入动画与左右手势切页的内容视口（无顶栏，留白呼吸感） */}
        <div
          ref={scrollRef}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
          className="mono-scroll flex-1 overflow-x-hidden overflow-y-auto px-5 py-5 sm:px-6 sm:py-6"
        >
          <div
            key={activeTab}
            className={direction === 'right' ? 'animate-tab-right' : 'animate-tab-left'}
          >
            {activeTab === 'special' && (
              <section className="space-y-3" aria-labelledby="special-mode-title">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="special-mode-title" className="text-xl font-black">特殊玩法</h2>
                  {isSpecialMode(currentMode) && (
                    <button type="button" onClick={() => {
                      onClose();
                      onSelectMode('endless');
                    }} className="cursor-pointer rounded-lg border border-black/15 px-2.5 py-1.5 text-xs font-bold hover:border-black/50">
                      返回无尽
                    </button>
                  )}
                </div>
                {SPECIAL_MODES.map((mode) => (
                  <button key={mode.id} type="button" onClick={() => {
                    onClose();
                    onSelectMode(mode.id);
                  }} className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-black/15 bg-neutral-50 p-3 text-left transition-colors hover:border-black/50">
                    <img src={`${import.meta.env.BASE_URL}assets/special/${mode.id}.png`} alt="" width={40} height={40} className="h-10 w-10 shrink-0 [image-rendering:pixelated]" />
                    <span className="min-w-0">
                      <span className="block text-sm font-extrabold">{mode.name}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-neutral-600">{mode.ruleSummary}</span>
                    </span>
                  </button>
                ))}
              </section>
            )}

            {activeTab === 'missions' && (
              <MissionsDrawer
                embedded
                initialTab={missionsInitialTab}
                profile={profile}
                onClose={onClose}
                onClaimMission={onClaimMission}
                onStartStage={onStartStage}
              />
            )}

            {activeTab === 'themes' && (
              <ThemeDrawer
                profile={profile}
                osDarkMode={osDarkMode}
                onSelect={onSelectTheme}
                onToggleAutoNightTheme={onToggleAutoNightTheme}
                onClose={onClose}
              />
            )}

            {activeTab === 'skins' && (
              <SkinsDrawer
                embedded
                profile={profile}
                onClose={onClose}
                onBuyOrEquip={onBuyOrEquipSkin}
                onUploadOrbImage={onUploadOrbImage}
                onOpenThemes={() => onChangeTab('themes')}
              />
            )}

            {activeTab === 'achievements' && (
              <AchievementsDrawer
                embedded
                profile={profile}
                store={store}
                onClose={onClose}
                onClaim={onClaimAchievement}
                onClaimAll={onClaimAllAchievements}
              />
            )}

            {activeTab === 'stats' && (
              <StatsDrawer embedded profile={profile} onClose={onClose} />
            )}

            {activeTab === 'leaderboard' && (
              <LeaderboardDrawer
                embedded
                initialMode={currentMode}
                profile={profile}
                backend={backend}
                onClose={onClose}
                onUpdateNickname={onUpdateNickname}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsDrawer
                embedded
                muted={muted}
                hapticMode={profile.hapticMode}
                towerLength={profile.towerLength ?? DEFAULT_TOWER_LENGTH}
                towerWidth={profile.towerWidth ?? DEFAULT_TOWER_WIDTH}
                perkClaimMode={profile.perkClaimMode || 'manual'}
                hudBuffLayout={profile.hudBuffLayout === 'split' ? 'split' : 'merged'}
                onToggleMute={onToggleMute}
                onChangeHaptic={onChangeHaptic}
                onChangeTowerLength={onChangeTowerLength}
                onChangeTowerWidth={onChangeTowerWidth}
                onChangePerkClaimMode={onChangePerkClaimMode}
                onChangeHudBuffLayout={onChangeHudBuffLayout}
                onReplayTutorial={onReplayTutorial}
                onClose={onClose}
              />
            )}
          </div>
        </div>

        {/* 底部纯图标高级感导航栏（带 GPU 丝滑滑动胶囊，悬浮显示提示与角标） */}
        <nav
          role="tablist"
          aria-label="二级页面导航"
          className="shrink-0 border-t border-black/8 bg-neutral-50/95 px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-5 sm:py-2.5"
        >
          <div
            className="relative grid"
            style={{ gridTemplateColumns: `repeat(${visibleTabs.length}, minmax(0, 1fr))` }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-2xl bg-[#0A0A0A] shadow-[0_6px_16px_rgba(10,10,10,0.2)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `calc(100% / ${visibleTabs.length})`,
                transform: `translateX(${activeIdx * 100}%)`,
              }}
            />
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              const badgeCount =
                tab.id === 'missions'
                  ? claimableMissions
                  : tab.id === 'achievements'
                  ? claimableAchievements
                  : 0;

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-label={tab.label}
                  title={tab.label}
                  aria-selected={active}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`relative z-10 flex h-11 items-center justify-center rounded-2xl transition-colors duration-200 active:scale-[0.94] cursor-pointer ${
                    active ? 'text-white' : 'text-neutral-500 hover:text-[#0A0A0A]'
                  }`}
                >
                  <Icon
                    strokeWidth={active ? 2.2 : 1.9}
                    className={`h-[19px] w-[19px] transition-transform duration-200 ${
                      active ? 'scale-105' : 'scale-100'
                    }`}
                  />
                  {badgeCount > 0 && (
                    <span
                      className={`font-mono-num absolute top-1.5 right-[calc(50%-18px)] min-w-[15px] rounded-full px-1 text-center text-[9px] leading-[15px] font-bold transition-colors ${
                        active ? 'bg-white text-[#0A0A0A]' : 'bg-[#0A0A0A] text-white'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

