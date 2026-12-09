import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomDock, type DrawerType } from './components/BottomDock';
import { ComboFeedbackLayer } from './components/ComboFeedbackLayer';
import { GameOverModal } from './components/GameOverModal';
import { PerkSideLegend } from './components/PerkSideLegend';
import { GeniusLesson } from './components/GeniusLesson';
import { SecondaryHub } from './components/SecondaryHub';
import { TopHud } from './components/TopHud';
import { TutorialOverlay } from './components/TutorialOverlay';
import { LEVEL_SIX } from './game/engine/TowerMechanics';
import { DefenseHud, getDetailedStatuses } from './components/DefenseHud';
import { TowerEventBanner } from './components/TowerEventBanner';
import { SoundEngine } from './game/audio/SoundEngine';
import { useBackgroundMusic } from './game/audio/useBackgroundMusic';
import { ARCADE_CONTROL, ARCADE_PRIMARY } from './components/ArcadeControls';
import {
  ALL_SKINS,
  computeProgressiveUnlock,
  DAILY_CLEAR_DEPTH,
  DEFAULT_THEME,
  getDifficultyProfile,
  getThemeLoadout,
  isDarkHexColor,
  isSpecialMode,
  MINT_DARK_THEME,
  MODE_LIST,
  NAIWA_DARK_THEME,
  NAIWA_THEME,
  NIGHT_THEME,
  MONO_THEME,
  PHYSICS,
  resolveThemePalette,
  SOFT_DARK_THEME,
  SOFT_LIGHT_THEME,
} from './game/config';
import { DEFAULT_TOWER_LENGTH, DEFAULT_TOWER_WIDTH } from './game/engine/CanvasRenderer';
import { GameEngine } from './game/engine/GameEngine';
import { createBackendService } from './game/services/BackendService';
import { BLITZ_GHOST_PARAM, buildBlitzGhostUrl, parseBlitzTrace } from './game/services/BlitzGhost';
import { createGameShare, parseGameShare, SHARE_PARAMETER, type GameShareConfig, type SharedAppearance } from './game/services/GameShare';
import { buildNaiwaUrl, isNaiwaEntry, NAIWA_TITLE } from './game/services/NaiwaEntry';
import { defaultPlatformBridge } from './game/services/PlatformBridge';
import { ProgressionStore } from './game/services/ProgressionStore';
import type {
  CustomThemeConfig,
  ThemeSelection,
  EngineHudSnapshot,
  EquippedLoadout,
  GameMode,
  SpecialMode,
  HapticMode,
  HudBuffLayout,
  MenuLayout,
  PerkClaimMode,
  PlayerProfile,
  RunSummary,
} from './game/types';
import { buildShareText, exportPoster } from './game/utils/PosterGenerator';

const INITIAL_HUD: EngineHudSnapshot = {
  mode: 'endless',
  phase: 'READY',
  tutorialStep: 'OFF',
  stageNumber: 1,
  stageTarget: 0,
  stageName: '',
  depth: 0,
  score: 0,
  combo: 0,
  maxCombo: 0,
  bestDepth: 0,
  isOverdrive: false,
  overdriveCharge: 0,
  overdriveTimer: 0,
  overdriveDuration: 0,
  overdriveLayersRemaining: 0,
  overdriveLayerLimit: 0,
  overdriveCooldown: 0,
  shieldCharges: 0,
  timedShieldRemaining: 0,
  slowMoTimer: 0,
  blitzTimeLeft: 60,
  waveBanner: null,
  hasStartedAction: false,
  isHolding: false,
  runSeed: 0,
  difficulty: 25,
  activePerks: [],
  pendingPerkChoices: [],
  activePerkChoices: [],
  focusedPerkIndex: -1,
  perkSlabDistance: -1,
  perkChargeProgress: 0,
  lastStandReady: false,
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [10, 10, 10];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g)
    .toString(16)
    .padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

function withNaiwaPreset(profile: PlayerProfile, appearance: Partial<SharedAppearance> | null): PlayerProfile {
  return appearance ? { ...profile, naiwaMode: true, softMode: false, appearanceOverrides: appearance } : profile;
}

function resolveEffectiveLoadout(
  profile: PlayerProfile,
  osDarkMode: boolean
): EquippedLoadout {
  const loadout = getThemeLoadout(profile);
  const autoNightActive = profile.autoNightTheme !== false && osDarkMode;
  if (profile.naiwaMode) {
    return {
      ...loadout,
      theme: autoNightActive ? NAIWA_DARK_THEME : NAIWA_THEME,
    };
  }
  if (profile.softMode) {
    return {
      ...loadout,
      theme: autoNightActive ? SOFT_DARK_THEME : SOFT_LIGHT_THEME,
    };
  }
  const userTheme = loadout.theme || DEFAULT_THEME;
  const nightTheme = userTheme.id === DEFAULT_THEME.id ? MINT_DARK_THEME : NIGHT_THEME;
  return {
    ...loadout,
    theme: autoNightActive && !isDarkHexColor(userTheme.bg) && userTheme.id !== MONO_THEME.id && userTheme.id !== 'custom'
      ? nightTheme
      : userTheme,
  };
}

function applyThemeCssVars(
  theme: CustomThemeConfig,
  isOverdrive: boolean,
  softMode: boolean
) {
  const root = document.documentElement;
  const { bg, fg, slab, slabAlt, hazard, hazardBg } = resolveThemePalette(theme, isOverdrive, softMode);
  const [br, bgG, bb] = hexToRgb(bg);
  const [fr, fgG, fb] = hexToRgb(fg);
  const bgLum = (0.299 * br + 0.587 * bgG + 0.114 * bb) / 255;
  const isDark = bgLum < 0.45;

  // 深色/黑色背景下自动抬升浮层表面色与深灰子表面色，彻底解决难度下拉框纯白或文字不可见问题
  const surface = isDark ? rgbToHex(br + 14, bgG + 16, bb + 22) : bg;
  const surfaceSubtle = isDark
    ? `rgba(${fr}, ${fgG}, ${fb}, 0.12)`
    : `rgba(${fr}, ${fgG}, ${fb}, 0.065)`;

  root.style.setProperty('--bg', bg);
  root.style.setProperty('--surface', surface);
  root.style.setProperty('--surface-subtle', surfaceSubtle);
  root.style.setProperty('--fg', fg);
  root.style.setProperty('--slab', slab);
  root.style.setProperty('--slab-alt', slabAlt);
  root.style.setProperty('--hazard', hazard);
  root.style.setProperty('--hazard-bg', hazardBg);
  root.style.setProperty('--border', isDark ? `rgba(${fr}, ${fgG}, ${fb}, 0.36)` : fg);
  root.style.setProperty('--inv-bg', fg);
  root.style.setProperty('--inv-fg', bg);
  root.style.setProperty(
    '--muted',
    isDark ? `rgba(${fr}, ${fgG}, ${fb}, 0.66)` : `rgba(${fr}, ${fgG}, ${fb}, 0.56)`
  );
  root.style.setProperty(
    '--hairline',
    isDark ? `rgba(${fr}, ${fgG}, ${fb}, 0.22)` : `rgba(${fr}, ${fgG}, ${fb}, 0.16)`
  );
}

export default function App() {
  const services = useMemo(() => {
    const platform = defaultPlatformBridge;
    const backend = createBackendService(import.meta.env.VITE_BREACH_API_URL);
    const sound = new SoundEngine(platform);
    const store = new ProgressionStore(platform, backend);
    return { platform, backend, sound, store };
  }, []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const activePointersRef = useRef<Set<number>>(new Set());
  const activeKeysRef = useRef<Set<string>>(new Set());
  const modalReadyAtRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const offeredOnSettlement = useRef(false);
  const lastDiffTierRef = useRef<number>(
    getDifficultyProfile(services.store.getProfile().difficulty ?? 25).tierIndex
  );

  const [naiwaEntry, setNaiwaEntry] = useState(() => isNaiwaEntry(new URL(window.location.href)));
  const [naiwaAppearance, setNaiwaAppearance] = useState<Partial<SharedAppearance> | null>(() => naiwaEntry ? {} : null);
  const [savedProfile, setProfile] = useState<PlayerProfile>(() => services.store.getProfile());
  const profile = useMemo(() => withNaiwaPreset(savedProfile, naiwaAppearance), [savedProfile, naiwaAppearance]);
  const gameTitle = naiwaEntry ? NAIWA_TITLE : '破层';
  const [osDarkMode, setOsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [hud, setHud] = useState<EngineHudSnapshot>(INITIAL_HUD);
  const music = useBackgroundMusic(profile.naiwaMode, hud.mode === 'rhythm');
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<DrawerType>(null);
  const [packAnimations, setPackAnimations] = useState(true);
  const [pendingShare, setPendingShare] = useState<GameShareConfig | null>(null);
  const [specialIntroMode, setSpecialIntroMode] = useState<SpecialMode | null>(null);
  const [missionsInitialTab, setMissionsInitialTab] = useState<'missions' | 'stages'>('missions');
  const [muted, setMuted] = useState<boolean>(() => services.sound.isMuted());
  const [toast, setToast] = useState<string | null>(null);
  const [rulerRequest, setRulerRequest] = useState(0);

  const softModeRef = useRef<boolean>(profile.softMode === true);
  softModeRef.current = profile.softMode === true;

  const effectiveLoadout = useMemo(
    () => resolveEffectiveLoadout(profile, osDarkMode),
    [profile, osDarkMode]
  );
  const effectiveTheme = effectiveLoadout.theme;
  const isDarkTheme = useMemo(
    () => isDarkHexColor(effectiveTheme.bg),
    [effectiveTheme.bg]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  const leaveNaiwaEntry = useCallback(() => {
    setNaiwaAppearance(null);
    setNaiwaEntry(false);
    const url = new URL(window.location.href);
    if (isNaiwaEntry(url)) {
      url.searchParams.delete('mode');
      window.history.replaceState(window.history.state, '', url);
    }
  }, []);

  useEffect(() => {
    document.title = gameTitle;
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', gameTitle);
  }, [gameTitle]);

  const openSpecialIntro = useCallback((mode: GameMode) => {
    if (mode === 'freeze') {
      const player = services.store.getProfile();
      if (!player.geniusEnabled || player.difficulty < LEVEL_SIX) {
        showToast('时停破层需要天才模式 Lv.6');
        return true;
      }
    }
    if (!isSpecialMode(mode) || services.store.hasSeenSpecialMode(mode)) return false;
    setSpecialIntroMode(mode);
    setActiveDrawer('special-intro');
    return true;
  }, [services.store, showToast]);

  // 实时监听系统深浅色切换：夜间模式自动进入夜间皮肤
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setOsDarkMode(e.matches);
    setOsDarkMode(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    applyThemeCssVars(effectiveTheme, hud.isOverdrive, profile.softMode === true);
    document.body.classList.toggle('overdrive-active', hud.isOverdrive && !profile.softMode);
  }, [effectiveTheme, hud.isOverdrive, profile.softMode]);

  useEffect(() => {
    engineRef.current?.setLoadout(effectiveLoadout);
    engineRef.current?.setSoftMode(profile.softMode === true);
  }, [profile.softMode, effectiveLoadout]);

  useEffect(() => {
    services.platform.setHapticMode(services.store.getProfile().hapticMode);
    const unsubscribe = services.store.subscribe((next) => {
      setProfile(next);
      services.platform.setHapticMode(next.hapticMode);
      engineRef.current?.setDifficulty(next.difficulty ?? 25);
      engineRef.current?.setTowerGeometry(
        next.towerLength ?? DEFAULT_TOWER_LENGTH,
        next.towerWidth ?? DEFAULT_TOWER_WIDTH
      );
      engineRef.current?.setPerkClaimMode(next.perkClaimMode === 'auto' ? 'auto' : 'manual');
      engineRef.current?.setTowerEventsEnabled(next.towerEventsEnabled);
      engineRef.current?.setPerformanceMode(next.performanceMode);
    });
    return unsubscribe;
  }, [services.store, services.platform]);

  useEffect(() => {
    if (services.backend.isRemote) void services.backend.syncProfile(services.store.getProfile());
  }, [services]);

  useEffect(() => {
    const fetchSettings = services.backend.fetchGameplaySettings?.bind(services.backend);
    if (!fetchSettings) return;
    let request: AbortController | undefined;
    const refresh = () => {
      request?.abort();
      const current = new AbortController();
      request = current;
      const timeout = window.setTimeout(() => current.abort(), 5000);
      void fetchSettings(current.signal).then(settings => {
        if (current.signal.aborted) return;
        setPackAnimations(settings.packAnimations);
        engineRef.current?.setDisabledMechanics(settings.disabledMechanics);
      }).catch(() => undefined).finally(() => window.clearTimeout(timeout));
    };
    refresh();
    window.addEventListener('focus', refresh);
    const interval = window.setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    return () => {
      request?.abort();
      window.removeEventListener('focus', refresh);
      window.clearInterval(interval);
    };
  }, [services.backend]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(
      canvas,
      services.sound,
      services.platform,
      services.store,
      {
        onHudChange: (snapshot) => setHud(snapshot),
        onReviveOffer: () => setActiveDrawer('revive-offer'),
        onRunFinished: (runSummary) => {
          modalReadyAtRef.current = performance.now() + 400;
          setSummary(runSummary);
          if (runSummary.dailyDate) {
            void services.backend.fetchDailyClearRate?.(runSummary.dailyDate, DAILY_CLEAR_DEPTH).then((dailyClearRate) =>
              setSummary((current) => current === runSummary ? { ...current, dailyClearRate } : current));
          }
        },
        onOverdriveChange: (active) => {
          document.body.classList.toggle('overdrive-active', active && !softModeRef.current);
        },
        onTutorialComplete: (goalScore) => {
          showToast(
            goalScore > 0
              ? `热身达 ${goalScore} 分自动停止 · 已锁定将来目标`
              : '已跳过引导，奖励 +20 碎晶'
          );
        },
        onToast: showToast,
      }
    );

    engineRef.current = engine;

    const url = new URL(window.location.href);
    const ghostCode = url.searchParams.get(BLITZ_GHOST_PARAM);
    const ghost = ghostCode ? parseBlitzTrace(ghostCode) : null;
    if (ghost) engine.setBlitzGhost(ghost);
    const shared = url.searchParams.has(SHARE_PARAMETER);
    const imported = shared ? parseGameShare(window.location.href) : null;
    let importedMode: GameMode | undefined;
    if (shared) {
      if (imported) {
        if (services.store.getShareUnlockQuote(imported).items.length > 0) {
          setPendingShare(imported);
          setActiveDrawer('share');
        } else {
          services.store.applyGameShare(imported, 0);
          importedMode = imported.mode;
          showToast('已应用分享配置');
        }
      } else {
        showToast('分享链接无效');
      }
      if (!imported || importedMode) {
        url.searchParams.delete(SHARE_PARAMETER);
        window.history.replaceState(window.history.state, '', url);
      }
    }
    if (importedMode) {
      if (imported?.themeStyle !== 'naiwa') {
        setNaiwaEntry(false);
        if (isNaiwaEntry(url)) {
          url.searchParams.delete('mode');
          window.history.replaceState(window.history.state, '', url);
        }
      }
      setNaiwaAppearance(null);
    }
    const initialProfile = withNaiwaPreset(services.store.getProfile(), !importedMode && isNaiwaEntry(url) ? {} : null);
    const initDark =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    engine.setLoadout(resolveEffectiveLoadout(initialProfile, initDark));
    engine.setSoftMode(initialProfile.softMode === true);

    if (importedMode) {
      const showIntro = openSpecialIntro(importedMode);
      engine.startRun(showIntro ? 'endless' : importedMode);
    } else if (ghost) {
      engine.startRun('blitz');
    } else if (!initialProfile.tutorialDone) {
      engine.startInteractiveTutorial();
    } else {
      engine.startRun('endless');
    }
    engine.startLoop();

    const handleResize = () => engine.resize();
    const handlePointerUp = (e: PointerEvent) => {
      if (!activePointersRef.current.has(e.pointerId)) return;
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size === 0 && activeKeysRef.current.size === 0) {
        engine.endHold({ cancelled: e.type === 'pointercancel' });
      }
    };
    const handleReleaseAll = () => {
      activePointersRef.current.clear();
      activeKeysRef.current.clear();
      engine.endHold({ cancelled: true });
    };
    const handleVisibility = () => {
      if (document.hidden) handleReleaseAll();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handleReleaseAll);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handleReleaseAll);
      document.removeEventListener('visibilitychange', handleVisibility);
      document.body.classList.remove('overdrive-active');
      activePointersRef.current.clear();
      activeKeysRef.current.clear();
      engine.destroy();
      engineRef.current = null;
    };
  }, [services, showToast, openSpecialIntro]);

  const modalOpen = activeDrawer !== null || summary !== null;
  useEffect(() => {
    engineRef.current?.setPausedByModal(modalOpen);
  }, [modalOpen]);

  useEffect(() => {
    if (!summary) { offeredOnSettlement.current = false; return; }
    if (summary.isTutorialRun || activeDrawer !== null || offeredOnSettlement.current) return;
    offeredOnSettlement.current = true;
    if (services.store.takeGeniusInvitation()) setActiveDrawer('genius-invite');
    else if (services.store.takeSpecialInvitation()) setActiveDrawer('special-invite');
  }, [activeDrawer, services.store, summary]);

  const handleRestart = useCallback(() => {
    setSummary(null);
    engineRef.current?.startRun(hud.mode, hud.stageNumber);
  }, [hud.mode, hud.stageNumber]);

  const handleNextStage = useCallback(() => {
    const nextStage = (summary?.stageNumber ?? hud.stageNumber) + 1;
    setSummary(null);
    engineRef.current?.startRun('stage', nextStage);
  }, [summary?.stageNumber, hud.stageNumber]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeDrawer !== null) return;

      if (e.target instanceof HTMLElement && (e.target.isContentEditable ||
        e.target.closest('button, a, input, textarea, select, [role="slider"]'))) {
        return;
      }

      if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      if (profile.gameplayKeys.includes(e.code) || (summary && e.code === 'Space')) {
        e.preventDefault();
        if (e.repeat) return;

        if (summary !== null) {
          if (performance.now() >= modalReadyAtRef.current) {
            if (summary.stageCleared) handleNextStage();
            else handleRestart();
          }
          return;
        }
        activeKeysRef.current.add(e.code);
        engineRef.current?.beginHold();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (activeKeysRef.current.delete(e.code)) {
        e.preventDefault();
        if (activeKeysRef.current.size === 0 && activePointersRef.current.size === 0) {
          engineRef.current?.endHold();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeDrawer, summary, handleNextStage, handleRestart, profile.gameplayKeys]);

  const handleSelectMode = useCallback(
    (mode: GameMode) => {
      if (openSpecialIntro(mode)) return;
      if (mode === hud.mode && summary === null) return;
      setSummary(null);
      engineRef.current?.startRun(mode);
      const meta = MODE_LIST.find((m) => m.id === mode);
      if (meta) showToast(`已切换：${meta.name}`);
    },
    [hud.mode, summary, openSpecialIntro, showToast]
  );

  const handleConfirmSpecialIntro = useCallback(() => {
    if (!specialIntroMode) return;
    services.store.markSpecialModeSeen(specialIntroMode);
    setActiveDrawer(null);
    setSpecialIntroMode(null);
    handleSelectMode(specialIntroMode);
  }, [services.store, specialIntroMode, handleSelectMode]);

  const handleChangeDifficulty = useCallback(
    (level: number) => {
      if (services.store.getProfile().difficulty !== level && hud.mode === 'stage') {
        setSummary(null);
      }
      services.store.setDifficulty(level);
      const tier = getDifficultyProfile(level).tierIndex;
      if (tier !== lastDiffTierRef.current) {
        lastDiffTierRef.current = tier;
        services.platform.vibrate('light');
      }
    },
    [services.store, services.platform, hud.mode]
  );

  const clearPendingShare = useCallback(() => {
    setPendingShare(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has(SHARE_PARAMETER)) {
      url.searchParams.delete(SHARE_PARAMETER);
      window.history.replaceState(window.history.state, '', url);
    }
  }, []);

  const handleApplyShare = useCallback((config: GameShareConfig, total: number) => {
    const error = services.store.applyGameShare(config, total);
    if (error) return error;
    clearPendingShare();
    if (config.themeStyle === 'naiwa') setNaiwaAppearance(null);
    else leaveNaiwaEntry();
    setSummary(null);
    setActiveDrawer(null);
    if (!openSpecialIntro(config.mode)) engineRef.current?.startRun(config.mode);
    showToast('已应用分享配置');
    return null;
  }, [services.store, clearPendingShare, leaveNaiwaEntry, showToast, openSpecialIntro]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = services.sound.toggleMute();
    setMuted(nextMuted);
    showToast(nextMuted ? '已关闭音效' : '已开启音效');
  }, [services.sound, showToast]);

  const handleChangeHaptic = useCallback(
    (mode: HapticMode) => {
      services.store.setHapticMode(mode);
      services.platform.setHapticMode(mode);
      if (mode !== 'off') {
        services.platform.vibrate('medium');
      }
      const label = mode === 'strong' ? '强震动' : mode === 'normal' ? '标准震动' : '已关闭震动';
      showToast(`触感反馈：${label}`);
    },
    [services.store, services.platform, showToast]
  );

  const handleChangeTowerLength = useCallback(
    (val: number) => {
      services.store.setTowerLength(val);
    },
    [services.store]
  );

  const handleChangeTowerWidth = useCallback(
    (val: number) => {
      services.store.setTowerWidth(val);
    },
    [services.store]
  );

  const handleChangePerkClaimMode = useCallback(
    (mode: PerkClaimMode) => {
      services.store.setPerkClaimMode(mode);
      showToast(
        mode === 'auto'
          ? '强化已切为自动领取：砸穿即生效，不打断进程'
          : '强化已切为手动自选：长按刺破 1 / 2 / 3 分区'
      );
    },
    [services.store, showToast]
  );

  const handleTogglePerkClaimMode = useCallback(() => {
    const next: PerkClaimMode = profile.perkClaimMode === 'auto' ? 'manual' : 'auto';
    handleChangePerkClaimMode(next);
  }, [profile.perkClaimMode, handleChangePerkClaimMode]);

  const handleChangeMenuLayout = useCallback(
    (layout: MenuLayout) => services.store.setMenuLayout(layout),
    [services.store]
  );

  const handleChangeHudBuffLayout = useCallback(
    (layout: HudBuffLayout) => {
      services.store.setHudBuffLayout(layout);
      showToast(
        layout === 'merged'
          ? '已切换为单栏'
          : '已切换为双栏'
      );
    },
    [services.store, showToast]
  );

  const handleToggleAutoNightTheme = useCallback(
    (enabled: boolean) => {
      services.store.setAutoNightTheme(enabled);
      showToast(
        enabled
          ? '已开启夜间自动暗黑皮肤'
          : '已关闭夜间自动切换，保留手动皮肤'
      );
    },
    [services.store, showToast]
  );

  const handleReplayGenius = () => {
    setSummary(null);
    setActiveDrawer(null);
    engineRef.current?.startGeniusTraining();
  };
  const handleChooseGenius = (enabled: boolean) => {
    const before = services.store.getProfile();
    if (!services.store.setGenius(enabled)) return;
    setSummary(null);
    setActiveDrawer(null);
    if (enabled) setRulerRequest((value) => value + 1);
    if (enabled && !before.geniusTutorialDone) engineRef.current?.startGeniusTraining();
    else engineRef.current?.startRun(hud.mode, hud.stageNumber);
  };
  const handleReplayTutorial = useCallback(() => {
    setSummary(null);
    setActiveDrawer(null);
    engineRef.current?.startInteractiveTutorial();
  }, []);

  const handleSkipTutorial = useCallback(() => {
    engineRef.current?.skipTutorial();
  }, []);

  const handleRevive = useCallback(() => {
    const ok = engineRef.current?.reviveWithCrystals();
    if (ok) {
      setSummary(null);
      setActiveDrawer(null);
      showToast('碎晶续关成功，短暂无敌');
    } else {
      showToast('碎晶不足，无法续关');
    }
  }, [showToast]);

  const handleShare = useCallback(() => {
    if (!summary) return;
    const naiwa = profile.naiwaMode;
    const text = buildShareText(summary, profile.nickname, naiwa);
    const options = naiwa ? { title: `${NAIWA_TITLE} · 战报`, url: buildNaiwaUrl(window.location.href) } : undefined;
    void services.platform.shareText(text, options).then((ok) => {
      showToast(ok ? '战绩已分享，文案已就绪' : '分享暂不可用，请截屏保存');
    });
  }, [summary, profile.nickname, profile.naiwaMode, services.platform, showToast]);

  const handleShareGhost = useCallback(async () => {
    if (!summary?.blitzTrace) return;
    const link = buildBlitzGhostUrl(summary.blitzTrace, window.location.href);
    if (await services.platform.copyText(link) || await services.platform.shareText(link)) showToast('竞速链接已分享');
    else showToast('暂时无法复制竞速链接');
  }, [summary, services.platform, showToast]);

  const handleResultBackground = useCallback(() => {
    if (activeDrawer !== null || !summary || performance.now() < modalReadyAtRef.current) return;
    if (summary.stageCleared) handleNextStage();
    else handleRestart();
  }, [activeDrawer, summary, handleNextStage, handleRestart]);

  const handleExportPoster = useCallback(async () => {
    if (!summary) return;
    const ok = await exportPoster(summary, profile.nickname, profile.naiwaMode);
    showToast(ok ? (profile.naiwaMode ? '奶蛙战报海报已导出' : '黑白战报海报已导出') : '导出受限，请截屏保存');
  }, [summary, profile.nickname, profile.naiwaMode, showToast]);

  const handleBuyOrEquipSkin = useCallback(
    (skinId: string) => {
      const res = services.store.buyAndEquipSkin(skinId);
      if (res.ok) {
        const item = ALL_SKINS.find(({ id }) => id === skinId);
        if (item) setNaiwaAppearance(current => current ? { ...current, [item.category]: skinId } : current);
        showToast('外观已装备');
      } else if (res.reason) {
        showToast(res.reason);
      }
    },
    [services.store, showToast]
  );

  const handleSelectTheme = useCallback(
    (theme: ThemeSelection) => {
      if (theme === 'naiwa' && naiwaEntry) return;
      services.store.selectTheme(theme);
      if (naiwaEntry) leaveNaiwaEntry();
    },
    [services.store, naiwaEntry, leaveNaiwaEntry]
  );

  const handleUploadOrbImage = useCallback(
    (dataUrl: string | null) => {
      services.store.setCustomOrbImage(dataUrl);
      setNaiwaAppearance(current => current ? { ...current, orb: dataUrl ? 'custom_image' : 'naiwa', customOrbImage: dataUrl } : current);
      showToast(dataUrl ? '自定义球体图片已应用' : '已清除自定义图片');
    },
    [services.store, showToast]
  );

  const handleClaimAchievement = useCallback(
    (id: string) => {
      const reward = services.store.claimAchievement(id);
      if (reward > 0) {
        services.sound.playStarHit();
        showToast(`已领取成就奖励 +${reward} 碎晶`);
      }
    },
    [services, showToast]
  );

  const handleClaimAllAchievements = useCallback(() => {
    const total = services.store.claimAllAchievements();
    if (total > 0) {
      services.sound.playStarHit();
      showToast(`已一键领取全部成就奖励 +${total} 碎晶`);
    }
  }, [services, showToast]);

  const handleClaimMission = useCallback(
    (id: string) => {
      const reward = services.store.claimMission(id);
      if (reward > 0) {
        services.sound.playStarHit();
        showToast(`悬赏完成，获得 +${reward} 碎晶`);
      }
    },
    [services, showToast]
  );

  const handleStartStage = useCallback(
    (stageNumber: number) => {
      setActiveDrawer(null);
      setSummary(null);
      engineRef.current?.startRun('stage', stageNumber);
      showToast(`开始挑战第 ${stageNumber} 关`);
    },
    [showToast]
  );

  const handleUpdateNickname = useCallback(
    (name: string) => {
      if (services.store.updateNickname(name)) {
        showToast(`挑战者代号已更新为「${name}」`);
      }
    },
    [services.store, showToast]
  );

  const claimable = useMemo(() => services.store.getClaimableCount(), [services.store, profile]);
  const claimableTotal = claimable.missions + claimable.achievements;
  const unlockState = useMemo(() => computeProgressiveUnlock(profile), [profile]);
  const showPerkLegend = !modalOpen && hud.phase === 'PLAYING' && hud.tutorialStep === 'OFF' && hud.activePerkChoices.length > 0;
  const statusHudVisible = !modalOpen && hud.phase === 'PLAYING' && (hud.statuses?.length ?? 0) > 0;
  const compactStatusHud = profile.hudBuffLayout !== 'split';
  const detailedStatusIds = new Set(statusHudVisible
    ? getDetailedStatuses(hud.statuses ?? [], compactStatusHud).map(({ id }) => id) : []);
  const geniusLesson = hud.geniusDrill && !modalOpen ? <GeniusLesson drill={hud.geniusDrill}
    claimMode={profile.perkClaimMode || 'manual'} onSkip={() => {
    services.store.completeGeniusTraining();
    engineRef.current?.startRun('endless');
  }} /> : null;
  const showReadyPrompt =
    !hud.hasStartedAction &&
    hud.tutorialStep === 'OFF' &&
    hud.phase === 'PLAYING' &&
    summary === null &&
    activeDrawer === null;

  return (
    <main className="relative h-full w-full overflow-hidden">
      {/* 全屏高刷 2.5D 建筑塔柱画布 */}
      <canvas
        ref={canvasRef}
        aria-label="破层游戏主画布"
        className="game-canvas"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          activePointersRef.current.add(e.pointerId);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic or unsupported pointer capture
          }
          engineRef.current?.beginHold();
        }}
        onPointerUp={(e) => {
          if (!activePointersRef.current.has(e.pointerId)) return;
          activePointersRef.current.delete(e.pointerId);
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // Ignore
          }
          if (activePointersRef.current.size === 0 && activeKeysRef.current.size === 0) {
            engineRef.current?.endHold();
          }
        }}
        onPointerCancel={(e) => {
          if (!activePointersRef.current.has(e.pointerId)) return;
          activePointersRef.current.delete(e.pointerId);
          if (activePointersRef.current.size === 0 && activeKeysRef.current.size === 0) {
            engineRef.current?.endHold({ cancelled: true });
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      <DefenseHud hud={hud} visible={statusHudVisible} compact={compactStatusHud} reduceMotion={profile.performanceMode} />
      {geniusLesson && !showPerkLegend && <aside className="pointer-events-none fixed inset-x-3 bottom-[max(14px,env(safe-area-inset-bottom))] z-30 mx-auto max-w-sm rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-1.5">
        {geniusLesson}
      </aside>}

      {/* 高连击（>10）屏幕边缘微震动与缩放节奏光效层 */}
      <ComboFeedbackLayer
        combo={hud.combo}
        isOverdrive={hud.isOverdrive}
        active={hud.phase === 'PLAYING' && summary === null && activeDrawer === null}
        softMode={profile.softMode === true}
        performanceMode={profile.performanceMode}
      />

      {/* 顶部卡片化数值栏 + 点击切换模式条 + 渐进式解锁的剪辑风格难度滑杆 */}
      <TopHud
        gameTitle={gameTitle}
        hud={hud}
        detailedStatusIds={detailedStatusIds}
        profile={profile}
        unlockState={unlockState}
        modalOpen={modalOpen}
        isDarkTheme={isDarkTheme}
        onSelectMode={handleSelectMode}
        onChangeDifficulty={handleChangeDifficulty}
        onOpenSpecial={() => setActiveDrawer('special')}
        onOpenAbout={() => setActiveDrawer('about')}
        rulerRequest={rulerRequest}
        onOpenStages={() => {
          setMissionsInitialTab('stages');
          setActiveDrawer('missions');
        }}
      />

      {showReadyPrompt && !hud.geniusDrill && music.enabled === null && (
        <aside aria-label="背景音乐" className="pointer-events-none fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 flex justify-center">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-3 py-2 shadow-lg">
            <span className="whitespace-nowrap text-sm font-black">开启背景音乐？</span>
            <div className="flex gap-1.5">
              <button type="button" className={`${ARCADE_CONTROL} min-h-9 px-2.5 text-xs`} onClick={() => music.choose(false)}>先不开</button>
              <button type="button" className={`${ARCADE_PRIMARY} min-h-9 px-2.5 text-xs`} onClick={() => music.choose(true)}>开启音乐</button>
            </div>
          </div>
        </aside>
      )}

      {/* 首次上手引导 */}
      <TutorialOverlay
        hud={hud}
        towerEventsEnabled={profile.towerEventsEnabled}
        onToggleTowerEvents={() => services.store.setTowerEventsEnabled(!profile.towerEventsEnabled)}
        onShowPerformancePrompt={() => engineRef.current?.showTutorialPerformancePrompt()}
        onStartWarmup={(enablePerformanceMode) => engineRef.current?.startTutorialWarmup(enablePerformanceMode)}
        onOpenThemes={() => setActiveDrawer('themes')}
        onSkip={handleSkipTutorial}
      />

      {/* 无尽模式非阻塞三等分强化侧边说明（支持局内即时切换 自动/手动 领取，全程绝不暂停） */}
      {showPerkLegend && (
          <PerkSideLegend
            choices={hud.activePerkChoices}
            focusedIndex={hud.focusedPerkIndex}
            distance={hud.perkSlabDistance}
            chargeProgress={hud.perkChargeProgress}
            claimMode={profile.perkClaimMode || 'manual'}
            full={profile.hudBuffLayout === 'split'}
            training={geniusLesson}
            onToggleClaimMode={handleTogglePerkClaimMode}
          />
        )}

      {/* 局前提示与游戏菜单 */}
      {!hud.geniusDrill && !showPerkLegend && <BottomDock
        hud={hud}
        showReadyPrompt={showReadyPrompt}
        layout={profile.menuLayout}
        unlockState={unlockState}
        counts={claimable}
        onOpenDrawer={(tab) => {
          setMissionsInitialTab('missions');
          setActiveDrawer(tab);
        }}
      />}

      {hud.tutorialStep === 'OFF' && hud.towerEvent && (
        <aside aria-label="意外事件" aria-hidden={modalOpen} className={`pointer-events-none fixed inset-x-3 bottom-[max(74px,calc(env(safe-area-inset-bottom)+64px))] z-20 mx-auto max-w-[380px] ${modalOpen ? 'invisible' : ''}`}>
          <TowerEventBanner key={hud.towerEvent.sequence} notice={hud.towerEvent} />
        </aside>
      )}

      {(hud.phase === 'HITSTOP' || activeDrawer === 'revive-offer') && (
        <div aria-hidden="true" className="revive-dim pointer-events-none fixed inset-0 z-30 bg-black/62" />
      )}

      {/* PC 与移动端统一全屏战报页 */}
      <GameOverModal
        summary={summary}
        profile={profile}
        claimableTotal={claimableTotal}
        skinsUnlocked={unlockState.skinsUnlocked}
        onRestart={handleRestart}
        onNextStage={handleNextStage}
        onRevive={handleRevive}
        onShare={handleShare}
        onShareGhost={handleShareGhost}
        onBackgroundRestart={handleResultBackground}
        onExportPoster={handleExportPoster}
        onOpenSkins={() => setActiveDrawer(unlockState.skinsUnlocked ? 'skins' : 'missions')}
        onOpenRewards={() =>
          setActiveDrawer(claimable.missions > 0 ? 'missions' : 'achievements')
        }
        onOpenSpecial={() => setActiveDrawer('special')}
        onOpenPresetShare={() => setActiveDrawer('share')}
        isDarkTheme={isDarkTheme}
        onOpenRecords={unlockState.statsAndLeaderboardUnlocked ? () => setActiveDrawer('stats') : undefined}
      />

      {/* 菜单与选关面板 */}
      {activeDrawer !== null && (
        <SecondaryHub
          gameTitle={gameTitle}
          activeTab={activeDrawer}
          packAnimations={packAnimations}
          onPackReveal={(treatment) => {
            services.sound.ensureContext();
            if (treatment === 'stellar') services.sound.playNewBest();
            else if (treatment === 'prism') services.sound.playStarHit();
            else services.sound.playBounce();
          }}
          unlockState={unlockState}
          onChangeTab={(tab) => setActiveDrawer(tab)}
          onSelectMode={handleSelectMode}
          onClose={() => {
            if (activeDrawer === 'share') clearPendingShare();
            if (activeDrawer === 'revive-offer') engineRef.current?.declineReviveOffer();
            setActiveDrawer(null);
          }}
          profile={profile}
          currentMode={hud.mode}
          effectiveTheme={effectiveTheme}
          currentShare={createGameShare(hud.mode, profile, effectiveLoadout)}
          pendingShare={pendingShare}
          onApplyShare={handleApplyShare}
          onCancelImport={clearPendingShare}
          specialIntroMode={specialIntroMode}
          onConfirmSpecialIntro={handleConfirmSpecialIntro}
          reviveCost={PHYSICS.REVIVE_COST}
          onConfirmRevive={handleRevive}
          missionsInitialTab={missionsInitialTab}
          store={services.store}
          backend={services.backend}
          muted={muted}
          claimableAchievements={claimable.achievements}
          claimableMissions={claimable.missions}
          onBuyOrEquipSkin={handleBuyOrEquipSkin}
          onSelectTheme={handleSelectTheme}
          onUploadOrbImage={handleUploadOrbImage}
          onClaimAchievement={handleClaimAchievement}
          onClaimAllAchievements={handleClaimAllAchievements}
          onClaimMission={handleClaimMission}
          onStartStage={handleStartStage}
          onUpdateNickname={handleUpdateNickname}
          onToggleMute={handleToggleMute}
          musicEnabled={music.enabled === true}
          onToggleMusic={() => music.choose(music.enabled !== true)}
          onResetSettings={() => {
            services.store.resetSettings();
            if (services.sound.isMuted()) setMuted(services.sound.toggleMute());
            music.choose(false);
            showToast('已恢复默认设置');
          }}
          onChangeHaptic={handleChangeHaptic}
          onChangeTowerLength={handleChangeTowerLength}
          onChangeTowerWidth={handleChangeTowerWidth}
          onChangePerkClaimMode={handleChangePerkClaimMode}
          onChangeHudBuffLayout={handleChangeHudBuffLayout}
          onChangeMenuLayout={handleChangeMenuLayout}
          osDarkMode={osDarkMode}
          onToggleAutoNightTheme={handleToggleAutoNightTheme}
          onReplayTutorial={handleReplayTutorial}
          onChooseGenius={(enabled) => {
            if (enabled && !profile.geniusEnabled) {
              services.store.takeGeniusInvitation();
              setActiveDrawer('genius-invite');
            } else if (!enabled && profile.geniusEnabled) handleChooseGenius(false);
          }}
          onConfirmGenius={() => handleChooseGenius(true)}
          onReplayGenius={handleReplayGenius}
        />
      )}

      {/* 极简非阻塞圆角提示条（全宽 flex 居中，杜绝 translate 叠加偏移） */}
      {toast && (
        <div className={`pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4 ${activeDrawer
          ? 'top-[max(14px,env(safe-area-inset-top))]'
          : 'bottom-[max(22px,env(safe-area-inset-bottom))]'}`}>
          <div
            key={toast}
            role="status"
            aria-live="polite"
            className="animate-toast-in rounded-2xl border border-white/15 bg-[#0A0A0A] px-4 py-2.5 text-center text-xs font-bold tracking-[0.04em] text-white whitespace-nowrap shadow-[0_12px_32px_rgba(0,0,0,0.28)]"
          >
            {toast}
          </div>
        </div>
      )}
    </main>
  );
}
