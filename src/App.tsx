import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomDock, type DrawerType } from './components/BottomDock';
import { ComboFeedbackLayer } from './components/ComboFeedbackLayer';
import { GameOverModal } from './components/GameOverModal';
import { PerkSideLegend } from './components/PerkSideLegend';
import { SecondaryHub } from './components/SecondaryHub';
import { TopHud } from './components/TopHud';
import { TutorialOverlay } from './components/TutorialOverlay';
import { SoundEngine } from './game/audio/SoundEngine';
import {
  computeProgressiveUnlock,
  DEFAULT_THEME,
  getDifficultyProfile,
  getThemeLoadout,
  isDarkHexColor,
  MINT_DARK_THEME,
  MODE_LIST,
  NAIWA_DARK_THEME,
  NAIWA_THEME,
  NIGHT_THEME,
  MONO_THEME,
  resolveThemePalette,
  SOFT_DARK_THEME,
  SOFT_LIGHT_THEME,
} from './game/config';
import { DEFAULT_TOWER_LENGTH, DEFAULT_TOWER_WIDTH } from './game/engine/CanvasRenderer';
import { GameEngine } from './game/engine/GameEngine';
import { createBackendService } from './game/services/BackendService';
import { defaultPlatformBridge } from './game/services/PlatformBridge';
import { ProgressionStore } from './game/services/ProgressionStore';
import type {
  CustomThemeConfig,
  ThemeSelection,
  EngineHudSnapshot,
  EquippedLoadout,
  GameMode,
  HapticMode,
  HudBuffLayout,
  PerkClaimMode,
  PlayerProfile,
  RunSummary,
} from './game/types';
import { buildShareText, exportMonochromePoster } from './game/utils/PosterGenerator';

const INITIAL_HUD: EngineHudSnapshot = {
  mode: 'endless',
  phase: 'PLAYING',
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
  overdriveCooldown: 0,
  shieldCharges: 0,
  nearMissForShield: 0,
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
    theme: autoNightActive && !isDarkHexColor(userTheme.bg) && userTheme.id !== MONO_THEME.id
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
  const { bg, fg, slab, hazard, hazardBg } = resolveThemePalette(theme, isOverdrive, softMode);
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
    const backend = createBackendService();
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
  const lastDiffTierRef = useRef<number>(
    getDifficultyProfile(services.store.getProfile().difficulty ?? 25).tierIndex
  );

  const [profile, setProfile] = useState<PlayerProfile>(() => services.store.getProfile());
  const [osDarkMode, setOsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [hud, setHud] = useState<EngineHudSnapshot>(INITIAL_HUD);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<DrawerType>(null);
  const [missionsInitialTab, setMissionsInitialTab] = useState<'missions' | 'stages'>('missions');
  const [muted, setMuted] = useState<boolean>(() => services.sound.isMuted());
  const [toast, setToast] = useState<string | null>(null);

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
      engineRef.current?.setSoftMode(next.softMode === true);
    });
    return unsubscribe;
  }, [services.store, services.platform]);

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
        onRunFinished: (runSummary) => {
          modalReadyAtRef.current = performance.now() + 260;
          setSummary(runSummary);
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

    const initialProfile = services.store.getProfile();
    const initDark =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    engine.setLoadout(resolveEffectiveLoadout(initialProfile, initDark));
    engine.setSoftMode(initialProfile.softMode === true);

    if (!initialProfile.tutorialDone) {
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
  }, [services, showToast]);

  useEffect(() => {
    engineRef.current?.setPausedByModal(activeDrawer !== null);
  }, [activeDrawer]);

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
      if (activeDrawer !== null) {
        if (e.code === 'Escape') setActiveDrawer(null);
        return;
      }

      if (e.code === 'Space' || e.code === 'ArrowDown') {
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
  }, [activeDrawer, summary, handleNextStage, handleRestart]);

  const handleSelectMode = useCallback(
    (mode: GameMode) => {
      if (mode === hud.mode && summary === null) return;
      setSummary(null);
      engineRef.current?.startRun(mode);
      const meta = MODE_LIST.find((m) => m.id === mode);
      if (meta) showToast(`已切换：${meta.name}`);
    },
    [hud.mode, summary, showToast]
  );

  const handleChangeDifficulty = useCallback(
    (level: number) => {
      services.store.setDifficulty(level);
      const tier = getDifficultyProfile(level).tierIndex;
      if (tier !== lastDiffTierRef.current) {
        lastDiffTierRef.current = tier;
        services.platform.vibrate('light');
      }
    },
    [services.store, services.platform]
  );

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

  const handleChangeHudBuffLayout = useCallback(
    (layout: HudBuffLayout) => {
      services.store.setHudBuffLayout(layout);
      showToast(
        layout === 'merged'
          ? '顶部 Buff 已合并固定（最新 3 项 +N 气泡）'
          : '顶部 Buff 已切为分离双栏显示'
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
      showToast('碎晶续关成功，短暂无敌');
    } else {
      showToast('碎晶不足，无法续关');
    }
  }, [showToast]);

  const handleShare = useCallback(() => {
    if (!summary) return;
    const text = buildShareText(summary, profile.nickname);
    void services.platform.shareText(text).then((ok) => {
      showToast(ok ? '战绩已分享，文案已就绪' : '分享暂不可用，请截屏保存');
    });
  }, [summary, profile.nickname, services.platform, showToast]);

  const handleExportPoster = useCallback(() => {
    if (!summary) return;
    const ok = exportMonochromePoster(summary, profile.nickname);
    showToast(ok ? '黑白战报海报已导出' : '导出受限，请截屏保存');
  }, [summary, profile.nickname, showToast]);

  const handleBuyOrEquipSkin = useCallback(
    (skinId: string) => {
      const res = services.store.buyAndEquipSkin(skinId);
      if (res.ok) {
        showToast('外观已装备');
      } else if (res.reason) {
        showToast(res.reason);
      }
    },
    [services.store, showToast]
  );

  const handleSelectTheme = useCallback(
    (theme: ThemeSelection) => {
      services.store.selectTheme(theme);
    },
    [services.store]
  );

  const handleUploadOrbImage = useCallback(
    (dataUrl: string | null) => {
      services.store.setCustomOrbImage(dataUrl);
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

  const claimable = services.store.getClaimableCount();
  const claimableTotal = claimable.missions + claimable.achievements;
  const unlockState = useMemo(() => computeProgressiveUnlock(profile), [profile]);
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

      {/* 高连击（>10）屏幕边缘微震动与缩放节奏光效层 */}
      <ComboFeedbackLayer
        combo={hud.combo}
        isOverdrive={hud.isOverdrive}
        active={hud.phase === 'PLAYING' && summary === null && activeDrawer === null}
        softMode={profile.softMode === true}
      />

      {/* 顶部卡片化数值栏 + 点击切换模式条 + 渐进式解锁的剪辑风格难度滑杆 */}
      <TopHud
        hud={hud}
        profile={profile}
        unlockState={unlockState}
        isDarkTheme={isDarkTheme}
        onSelectMode={handleSelectMode}
        onChangeDifficulty={handleChangeDifficulty}
        onOpenStages={() => {
          setMissionsInitialTab('stages');
          setActiveDrawer('missions');
        }}
      />

      {/* 首次全屏精简两步交互教程（长按畅爽连破 + 可选柔和模式 + 锁定将来目标分） */}
      <TutorialOverlay
        step={hud.tutorialStep}
        depth={hud.depth}
        score={hud.score}
        combo={hud.combo}
        isHolding={hud.isHolding}
        onOpenThemes={() => setActiveDrawer('themes')}
        onSkip={handleSkipTutorial}
      />

      {/* 无尽模式非阻塞三等分强化侧边说明（支持局内即时切换 自动/手动 领取，全程绝不暂停） */}
      {hud.phase === 'PLAYING' &&
        hud.tutorialStep === 'OFF' &&
        (hud.activePerkChoices?.length ?? 0) > 0 && (
          <PerkSideLegend
            choices={hud.activePerkChoices}
            focusedIndex={hud.focusedPerkIndex}
            distance={hud.perkSlabDistance}
            chargeProgress={hud.perkChargeProgress}
            claimMode={profile.perkClaimMode || 'manual'}
            onToggleClaimMode={handleTogglePerkClaimMode}
          />
        )}

      {/* 局前渐进式纯图标底部入口栏 + 带高对比度背景的开局引导与解锁提示（开砸后自动退场） */}
      <BottomDock
        hud={hud}
        unlockState={unlockState}
        showReadyPrompt={showReadyPrompt}
        claimableAchievements={claimable.achievements}
        claimableMissions={claimable.missions}
        onOpenDrawer={(drawer) => {
          setMissionsInitialTab('missions');
          setActiveDrawer(drawer);
        }}
      />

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
        onExportPoster={handleExportPoster}
        onOpenSkins={() => setActiveDrawer(unlockState.skinsUnlocked ? 'skins' : 'missions')}
        onOpenRewards={() =>
          setActiveDrawer(claimable.missions > 0 ? 'missions' : 'achievements')
        }
        onOpenSpecial={() => setActiveDrawer('special')}
      />

      {/* 无顶栏极简二级页面中心（点击空白处关闭，底栏纯图标切换） */}
      {activeDrawer !== null && (
        <SecondaryHub
          activeTab={activeDrawer}
          unlockState={unlockState}
          onChangeTab={(tab) => setActiveDrawer(tab)}
          onSelectMode={handleSelectMode}
          onClose={() => setActiveDrawer(null)}
          profile={profile}
          currentMode={hud.mode}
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
          onChangeHaptic={handleChangeHaptic}
          onChangeTowerLength={handleChangeTowerLength}
          onChangeTowerWidth={handleChangeTowerWidth}
          onChangePerkClaimMode={handleChangePerkClaimMode}
          onChangeHudBuffLayout={handleChangeHudBuffLayout}
          osDarkMode={osDarkMode}
          onToggleAutoNightTheme={handleToggleAutoNightTheme}
          onReplayTutorial={handleReplayTutorial}
        />
      )}

      {/* 极简非阻塞圆角提示条（全宽 flex 居中，杜绝 translate 叠加偏移） */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(22px,env(safe-area-inset-bottom))] z-[60] flex justify-center px-4">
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
