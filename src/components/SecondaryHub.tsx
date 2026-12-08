import { ChevronLeft, ChevronRight, Pencil, Share2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ClassicMenuRail, GAME_MENU_ITEMS, getGameMenuItems, getMenuBadge } from './GameMenuNav';
import { SpecialModesPanel } from './SpecialModesPanel';
import { SpecialModeIntro } from './SpecialModeIntro';
import { APP_VERSION } from '../game/config';
import { DEFAULT_TOWER_LENGTH, DEFAULT_TOWER_WIDTH } from '../game/engine/CanvasRenderer';
import type { GameShareConfig } from '../game/services/GameShare';
import type { ProgressionStore } from '../game/services/ProgressionStore';
import type {
  BackendAdapter,
  CustomThemeConfig,
  MenuLayout,
  ThemeSelection,
  GameMode,
  HapticMode,
  HudBuffLayout,
  PerkClaimMode,
  PlayerProfile,
  ProgressiveUnlockState,
  SpecialMode,
} from '../game/types';
import { AchievementsDrawer } from './AchievementsDrawer';
import type { DrawerType } from './BottomDock';
import { LeaderboardDrawer } from './LeaderboardDrawer';
import { MissionsDrawer } from './MissionsDrawer';
import { PlayerAvatar } from './PlayerAvatar';
import { PlayerIdentityEditor } from './PlayerIdentityEditor';
import { SettingsDrawer } from './SettingsDrawer';
import { ShareConfigDrawer } from './ShareConfigDrawer';
import { EquipmentPackDrawer } from './EquipmentPackDrawer';
import type { GameAnnouncement } from '../game/services/GameplayContract';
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
  effectiveTheme: CustomThemeConfig;
  currentShare: GameShareConfig;
  pendingShare: GameShareConfig | null;
  onApplyShare: (config: GameShareConfig, total: number) => string | null;
  onCancelImport: () => void;
  specialIntroMode: SpecialMode | null;
  onConfirmSpecialIntro: () => void;
  reviveCost: number;
  onConfirmRevive: () => void;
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
  onResetSettings: () => void;
  onChangeHaptic: (mode: HapticMode) => void;
  onChangeTowerLength: (val: number) => void;
  onChangeTowerWidth: (val: number) => void;
  onChangePerkClaimMode: (mode: PerkClaimMode) => void;
  onChangeHudBuffLayout: (layout: HudBuffLayout) => void;
  onChangeMenuLayout: (layout: MenuLayout) => void;
  osDarkMode: boolean;
  onToggleAutoNightTheme: (enabled: boolean) => void;
  onReplayTutorial: () => void;
  onChooseGenius: (enabled: boolean) => void;
  onReplayGenius: () => void;
}

export function SecondaryHub({
  activeTab,
  unlockState,
  onChangeTab,
  onSelectMode,
  onClose,
  profile,
  currentMode,
  effectiveTheme,
  currentShare,
  pendingShare,
  onApplyShare,
  onCancelImport,
  specialIntroMode,
  onConfirmSpecialIntro,
  reviveCost,
  onConfirmRevive,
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
  onResetSettings,
  onChangeHaptic,
  onChangeTowerLength,
  onChangeTowerWidth,
  onChangePerkClaimMode,
  onChangeHudBuffLayout,
  onChangeMenuLayout,
  osDarkMode,
  onToggleAutoNightTheme,
  onReplayTutorial, onChooseGenius, onReplayGenius,
}: SecondaryHubProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const isMenu = activeTab === 'menu';
  const isSpecial = activeTab === 'special';
  const isSpecialIntro = activeTab === 'special-intro';
  const isSpecialInvite = activeTab === 'special-invite';
  const isReviveOffer = activeTab === 'revive-offer';
  const isProfile = activeTab === 'profile';
  const classic = profile.menuLayout === 'classic' && !isSpecial && !isSpecialIntro && !isSpecialInvite && !isReviveOffer;
  const profileReturnTab = classic ? 'settings' : 'menu';
  const [closing, setClosing] = useState(false);
  const title = isMenu ? '游戏菜单' : isProfile ? '编辑玩家资料' : isSpecial ? '特殊玩法' : isSpecialIntro ? '特殊玩法教学'
    : isSpecialInvite ? '要不要试试特殊模式？' : isReviveOffer ? '点击复活' : activeTab === 'share' ? '分享配置' : activeTab === 'packs' ? '碎晶卡池'
    : GAME_MENU_ITEMS.find((item) => item.id === activeTab)?.label;

  const counts = { missions: claimableMissions, achievements: claimableAchievements };
  const requestClose = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) onClose();
    else setClosing(true);
  };

  useEffect(() => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const previousFocus = previousFocusRef.current;
      if (previousFocus?.isConnected && !previousFocus.closest('[aria-hidden="true"]')) {
        previousFocus.focus();
      }
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    headingRef.current?.focus({ preventScroll: true });
  }, [activeTab]);

  const { orb, customOrbImage } = currentShare.appearance;
  const ballAvatar = { orb, image: customOrbImage, theme: effectiveTheme };
  const showIdentity = isMenu || (classic && activeTab === 'settings');
  const [announcements, setAnnouncements] = useState<GameAnnouncement[]>([]);
  useEffect(() => {
    if (!showIdentity || !backend.fetchAnnouncements) return;
    const request = new AbortController();
    setAnnouncements([]);
    void backend.fetchAnnouncements(request.signal).then((notices) => {
      if (!request.signal.aborted && Array.isArray(notices)) setAnnouncements(notices);
    }).catch(() => undefined);
    return () => request.abort();
  }, [showIdentity, backend]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-panel-title"
      onClick={(event) => {
        if (closing) return;
        if (isReviveOffer) {
          if (event.target instanceof Element && !event.target.closest('button')) onConfirmRevive();
        } else if (event.target === event.currentTarget) requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          requestClose();
          return;
        }
        if (event.key !== 'Tab') return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]'
        )).filter((element) => element.getClientRects().length > 0);
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      data-closing={closing}
      className={`fixed inset-0 z-50 flex justify-center px-2 pt-[max(12px,env(safe-area-inset-top))] pb-[max(8px,env(safe-area-inset-bottom))] sm:items-center sm:p-5 ${isReviveOffer
        ? 'game-hub-backdrop cursor-pointer items-center'
        : 'game-hub-backdrop items-end bg-black/48'}`}
    >
      <div
        className={`game-hub-panel relative flex max-h-[calc(100%-46px)] w-full flex-col rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] shadow-[0_8px_0_rgba(0,0,0,0.18),0_26px_64px_rgba(0,0,0,0.24)] sm:max-h-[82dvh] ${classic ? 'h-full sm:h-[min(82dvh,680px)] sm:max-w-[640px]' : 'sm:max-w-[560px]'}`}
        onAnimationEnd={(event) => {
          if (closing && event.target === event.currentTarget) onClose();
        }}
      >
        <h2 id="game-panel-title" ref={headingRef} tabIndex={-1} className="sr-only">{title}</h2>
        <div className="absolute right-0 bottom-full mb-2 flex items-center gap-1.5 text-[var(--fg)]">
          {!isMenu && !isSpecial && !isSpecialInvite && !isReviveOffer && (!classic || isProfile) && (
            <button type="button" onClick={() => onChangeTab(isSpecialIntro ? 'special' : isProfile ? profileReturnTab : 'menu')}
              aria-label={isSpecialIntro ? '返回特殊玩法' : isProfile && classic ? '返回设置' : '返回游戏菜单'}
              className="arcade-key inline-flex h-9 cursor-pointer items-center gap-1 border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-xs font-bold">
              <ChevronLeft size={16} aria-hidden="true" />
              {isSpecialIntro ? '特殊' : isProfile && classic ? '设置' : '菜单'}
            </button>
          )}
          {!isReviveOffer && (
            <button type="button" onClick={requestClose} aria-label="关闭面板"
              className="arcade-key grid size-9 cursor-pointer place-items-center border-[var(--hairline)] bg-[var(--surface)]">
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        <div key={activeTab} ref={scrollRef} className="game-hub-content mono-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[inherit] p-3 sm:p-5">
          {showIdentity && (
            <div className="mb-3 flex items-center justify-between gap-2">
              <button type="button" onClick={() => onChangeTab('profile')} aria-label={`编辑 ${profile.nickname} 的昵称和头像`}
                className="flex min-w-0 cursor-pointer items-center gap-2 rounded-xl pr-2 text-left hover:bg-[var(--surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2">
                <PlayerAvatar {...ballAvatar} image={profile.avatarImage ?? ballAvatar.image} />
                <span className="truncate text-sm font-black" title={profile.nickname}>{profile.nickname}</span>
                <Pencil size={12} aria-hidden="true" className="shrink-0 text-[var(--muted)]" />
              </button>
              {isMenu && (
                <button type="button" onClick={() => onChangeTab('share')}
                  className="arcade-key inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-xs font-bold">
                  <Share2 size={15} aria-hidden="true" /> 分享配置
                </button>
              )}
            </div>
          )}

          {showIdentity && announcements.length > 0 && (
            <section aria-label="游戏公告" className="mb-3 space-y-2">
              {announcements.map(({ id, title, message }) => (
                <details key={id} className="rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 py-2 text-sm">
                  <summary className="cursor-pointer font-bold">{title}</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed">{message}</p>
                </details>
              ))}
            </section>
          )}

          {isMenu && (
              <nav className="grid grid-cols-2 gap-x-2.5 gap-y-3" aria-label="游戏菜单">
                {getGameMenuItems(unlockState).map(({ id, label, icon: Icon, tint }) => {
                  const count = getMenuBadge(id, counts);
                  return (
                    <button key={id} type="button" onClick={() => onChangeTab(id)}
                      style={{
                        backgroundColor: `color-mix(in srgb, ${tint} 33%, var(--surface))`,
                        borderColor: `color-mix(in srgb, ${tint} 53%, var(--hairline))`,
                      }}
                      className="arcade-key flex min-h-14 min-w-0 cursor-pointer items-center gap-2 px-3 text-left text-sm font-black text-[var(--fg)]">
                      <Icon size={19} aria-hidden="true" className="shrink-0" />
                      <span className="flex-1">{label}</span>
                      {count > 0 ? (
                        <span className="font-mono-num rounded bg-[var(--inv-bg)] px-1 text-[10px] text-[var(--inv-fg)]"
                          aria-label={`${count} 项可领`}>{count}</span>
                      ) : <ChevronRight size={14} aria-hidden="true" className="shrink-0 opacity-65" />}
                    </button>
                  );
                })}
              </nav>
          )}

          {isProfile && (
            <PlayerIdentityEditor nickname={profile.nickname} avatarImage={profile.avatarImage} ballAvatar={ballAvatar}
              onSave={(nickname, avatarImage) => {
                if (store.updatePlayerIdentity(nickname, avatarImage)) onChangeTab(profileReturnTab);
              }} />
          )}

          {activeTab === 'share' && (
            <ShareConfigDrawer current={currentShare} initialImport={pendingShare}
              getQuote={(config) => store.getShareUnlockQuote(config)} onApply={onApplyShare} onCancel={onCancelImport} />
          )}

          {activeTab === 'about' && (
            <div className="breach-serif space-y-3 border-l-4 border-[var(--slab)] px-4 py-4 sm:px-6">
              <div className="space-y-2 text-[clamp(15px,4.6vw,26px)] leading-snug">
                <p>屏息，蓄力，一砸到底<br />看准，切入，碎尽万重</p>
                <p>无惧深渊，无畏合围，无问归途<br />一念下坠，一击破壁，一路生风</p>
              </div>
              <p className="text-xs text-[var(--muted)] sm:text-sm">「始于心墙合围，成于孤身破局」</p>
              <p className="text-xs text-[var(--muted)]">破层 {APP_VERSION}</p>
            </div>
          )}

          {activeTab === 'special' && (
            <SpecialModesPanel
              active={currentMode}
              sharedTower={store.getSharedTower()}
              onSelect={(mode) => {
                onClose();
                onSelectMode(mode);
              }}
            />
          )}

          {isSpecialInvite && (
            <div className="space-y-4 px-1 py-2">
              <p aria-hidden="true" className="text-center text-xl font-black">{title}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={requestClose}
                  className="arcade-key min-h-11 cursor-pointer border-[var(--hairline)] bg-[var(--surface)] text-sm font-bold">
                  暂时不用
                </button>
                <button type="button" onClick={() => onChangeTab('special')}
                  className="arcade-key min-h-11 cursor-pointer border-[var(--inv-bg)] bg-[var(--inv-bg)] text-sm font-black text-[var(--inv-fg)]">
                  是，试试
                </button>
              </div>
            </div>
          )}

          {isReviveOffer && (
            <div className="space-y-3 px-2 py-3 text-center sm:px-6">
              <button type="button" onClick={onConfirmRevive} disabled={closing}
                className="arcade-key grid min-h-16 w-full cursor-pointer place-content-center gap-1 border-[var(--inv-bg)] bg-[var(--inv-bg)] px-4 text-[var(--inv-fg)]">
                <strong className="text-xl font-black">点击复活</strong>
                <span className="font-mono-num text-sm font-bold">消耗 {reviveCost} 碎晶</span>
              </button>
              <button type="button" onClick={requestClose}
                className="min-h-10 w-full cursor-pointer rounded-lg px-4 text-sm font-bold text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]">
                不了，谢谢
              </button>
            </div>
          )}

          {isSpecialIntro && specialIntroMode && <SpecialModeIntro mode={specialIntroMode} onStart={onConfirmSpecialIntro} />}

          {activeTab === 'missions' && (
            <MissionsDrawer
              embedded
              initialTab={missionsInitialTab}
              profile={profile}
              onClose={onClose}
              onClaimMission={onClaimMission}
              onStartStage={onStartStage}
              onOpenSpecial={() => onChangeTab('special')}
            />
          )}

          {activeTab === 'packs' && <EquipmentPackDrawer profile={profile} store={store} backend={backend} />}
          {(activeTab === 'themes' || activeTab === 'skins') && <button type="button" onClick={() => onChangeTab('packs')}
            className="arcade-key mb-3 min-h-11 px-3 text-sm font-black">碎晶卡池</button>}
          {activeTab === 'themes' && (
            <ThemeDrawer
              profile={profile}
              effectiveTheme={effectiveTheme}
              osDarkMode={osDarkMode}
              onSelect={onSelectTheme}
              onToggleAutoNightTheme={onToggleAutoNightTheme}
              onOpenShare={() => onChangeTab('share')}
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
              menuLayout={profile.menuLayout}
              gameplayKeys={profile.gameplayKeys}
              achievementMode={profile.achievementMode}
              towerEventsEnabled={profile.towerEventsEnabled}
              promptForRevive={profile.promptForRevive}
              performanceMode={profile.performanceMode}
              onChangeKeys={(keys) => store.setGameplayKeys(keys)}
              onChangeAchievementMode={(mode) => store.setAchievementMode(mode)}
              onToggleTowerEvents={() => store.setTowerEventsEnabled(!profile.towerEventsEnabled)}
              onToggleRevivePrompt={() => store.setPromptForRevive(!profile.promptForRevive)}
              onTogglePerformanceMode={() => store.setPerformanceMode(!profile.performanceMode)}
              onResetSettings={onResetSettings}
              hudBuffLayout={profile.hudBuffLayout === 'split' ? 'split' : 'merged'}
              onToggleMute={onToggleMute}
              onChangeHaptic={onChangeHaptic}
              onChangeTowerLength={onChangeTowerLength}
              onChangeTowerWidth={onChangeTowerWidth}
              onChangePerkClaimMode={onChangePerkClaimMode}
              onChangeHudBuffLayout={onChangeHudBuffLayout}
              onChangeMenuLayout={onChangeMenuLayout}
              onReplayTutorial={onReplayTutorial}
              profile={profile}
              onChooseGenius={onChooseGenius}
              onReplayGenius={onReplayGenius}
              onClose={onClose}
            />
          )}
        </div>
        {classic && (
          <div className="shrink-0 rounded-b-[inherit] border-t border-[var(--hairline)] bg-[var(--surface)] px-3 py-1.5">
            <ClassicMenuRail unlockState={unlockState} counts={counts} active={activeTab} onSelect={onChangeTab} />
          </div>
        )}
      </div>
    </div>
  );
}
