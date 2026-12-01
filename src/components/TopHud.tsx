import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { COLLAPSE_ALERT_LEAD, COLLAPSE_MAX_LEAD, DISTORTION_LABELS, HEAT_BONUS_MULTIPLIER, HEAT_BONUS_THRESHOLD } from '../game/engine/SpecialRules';
import { SHARED_TOWER_DEPTH } from '../game/services/SharedTower';
import { getDifficultyProfile, isSpecialMode, MODE_LIST, RESONANCE_COLORS, RUN_PERKS } from '../game/config';
import { getTodayInfo } from '../game/prng';
import type {
  EngineHudSnapshot,
  GameMode,
  PlayerProfile,
  ProgressiveUnlockState,
} from '../game/types';
import { DifficultyRuler, type RulerVisualState } from './DifficultyRuler';

interface TopHudProps {
  hud: EngineHudSnapshot;
  profile: PlayerProfile;
  unlockState: ProgressiveUnlockState;
  isDarkTheme?: boolean;
  onSelectMode: (mode: GameMode) => void;
  onChangeDifficulty: (level: number) => void;
  onOpenStages: () => void;
  onOpenSpecial: () => void;
}

const MODE_BAR_INTRO_KEY = 'breach_top_modebar_intro_v1';
const MODE_TAB_CLASS = 'relative z-10 h-9 cursor-pointer rounded-xl px-0.5 text-[clamp(11px,3.4vw,14px)] leading-none font-extrabold whitespace-nowrap transition-colors active:scale-[0.97]';
const MODE_BAR_INTRO_MS = 3800;
const MODE_BAR_IDLE_MS = 3200;

/**
 * 顶部状态栏：
 * - 点击顶栏当前模式名即可展开/收起迁移至此的玩法模式条（支持首次亮相存在感动画 + 自动隐藏倒计时）
 * - 点击难度徽标展开剪辑黑白 5 档难度条，与模式条互斥防遮挡
 * - 局内实时呈现狂热充能、子弹时间、护盾与试炼进度
 */
export function TopHud({
  hud,
  profile,
  unlockState,
  isDarkTheme = false,
  onSelectMode,
  onChangeDifficulty,
  onOpenStages,
  onOpenSpecial,
}: TopHudProps) {
  const [rulerState, setRulerState] = useState<RulerVisualState>('hidden');
  const [modeBarOpen, setModeBarOpen] = useState(false);
  const [modeBarIsIntro, setModeBarIsIntro] = useState(false);
  const [modeBarTimerKey, setModeBarTimerKey] = useState(0);
  const [modeCuePulse, setModeCuePulse] = useState(false);
  const [buffPeekOpen, setBuffPeekOpen] = useState(false);

  const modeTimerRef = useRef<number | null>(null);
  const buffPeekTimerRef = useRef<number | null>(null);
  const introPlayedThisSessionRef = useRef(false);
  const wasReadyForRulerRef = useRef(false);

  const today = getTodayInfo();
  const isTutorial = hud.tutorialStep !== 'OFF';
  const heat = hud.special?.mode === 'heat' ? hud.special : undefined;
  const heatPercent = heat ? Math.floor(heat.temperature * 100) : 0;

  const visibleModes = unlockState.allModesUnlocked
    ? MODE_LIST.filter((mode) => !isSpecialMode(mode.id))
    : unlockState.dailyModeUnlocked
    ? MODE_LIST.filter((m) => m.id === 'endless' || m.id === 'daily')
    : MODE_LIST.filter((m) => m.id === 'endless');
  const modeTabCount = visibleModes.length + 1;

  const canSwitchModes =
    !hud.hasStartedAction && hud.phase === 'PLAYING' && !isTutorial;

  // 统一协调开局待机态的模式条首次亮相与难度条自动露面（杜绝先后抢占导致难度面板连跳两次）
  useEffect(() => {
    const isReady = !hud.hasStartedAction && hud.phase === 'PLAYING' && !isTutorial;

    if (!isReady) {
      wasReadyForRulerRef.current = false;
      setModeBarOpen(false);
      setModeBarIsIntro(false);
      setRulerState('hidden');
      return;
    }

    // 仅在刚进入待机态的那一帧执行一次初始化，后续手动开关模式条/难度条绝不互相反复重触发
    if (wasReadyForRulerRef.current) return;
    wasReadyForRulerRef.current = true;

    let showedModeIntro = false;
    if (!introPlayedThisSessionRef.current) {
      introPlayedThisSessionRef.current = true;
      let alreadySeen = false;
      try {
        alreadySeen = window.localStorage.getItem(MODE_BAR_INTRO_KEY) === '1';
      } catch {
        alreadySeen = false;
      }

      if (!alreadySeen) {
        try {
          window.localStorage.setItem(MODE_BAR_INTRO_KEY, '1');
        } catch {
          // ignore
        }
        showedModeIntro = true;
        setRulerState('hidden');
        setModeBarIsIntro(true);
        setModeBarOpen(true);
        setModeBarTimerKey((k) => k + 1);
      }
    }

    if (!showedModeIntro && unlockState.difficultyRulerUnlocked) {
      setRulerState('narrow');
    }
  }, [
    hud.hasStartedAction,
    hud.phase,
    isTutorial,
    visibleModes.length,
    unlockState.difficultyRulerUnlocked,
  ]);

  // 模式条自动隐藏倒计时
  useEffect(() => {
    if (modeTimerRef.current !== null) {
      window.clearTimeout(modeTimerRef.current);
      modeTimerRef.current = null;
    }
    if (!modeBarOpen) return;

    const duration = modeBarIsIntro ? MODE_BAR_INTRO_MS : MODE_BAR_IDLE_MS;
    modeTimerRef.current = window.setTimeout(() => {
      setModeBarOpen(false);
      if (modeBarIsIntro) {
        setModeBarIsIntro(false);
        setModeCuePulse(true);
        window.setTimeout(() => setModeCuePulse(false), 1200);
      }
    }, duration);

    return () => {
      if (modeTimerRef.current !== null) {
        window.clearTimeout(modeTimerRef.current);
        modeTimerRef.current = null;
      }
    };
  }, [modeBarOpen, modeBarIsIntro, modeBarTimerKey]);

  useEffect(() => {
    return () => {
      if (buffPeekTimerRef.current !== null) {
        window.clearTimeout(buffPeekTimerRef.current);
        buffPeekTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (hud.phase !== 'PLAYING') {
      if (buffPeekTimerRef.current !== null) {
        window.clearTimeout(buffPeekTimerRef.current);
        buffPeekTimerRef.current = null;
      }
      setBuffPeekOpen(false);
    }
  }, [hud.phase]);

  if (isTutorial) return null;

  const modeLabelShort =
    hud.mode === 'daily'
      ? '今日同图'
      : hud.mode === 'stage'
      ? '节拍试炼'
      : hud.mode === 'blitz'
      ? '极速六十秒'
      : MODE_LIST.find((mode) => mode.id === hud.mode)?.shortName ?? '无尽破层';

  const modeLabelDesktop =
    hud.mode === 'daily'
      ? `今日同图 · ${today.display}`
      : hud.mode === 'stage'
      ? `第 ${String(hud.stageNumber).padStart(2, '0')} 关`
      : modeLabelShort;

  const diffProfile = getDifficultyProfile(profile.difficulty ?? 25);
  const showDifficultyRuler =
    unlockState.difficultyRulerUnlocked &&
    !isSpecialMode(hud.mode) &&
    !hud.hasStartedAction &&
    hud.phase === 'PLAYING' &&
    !modeBarOpen;
  const stagePct =
    hud.mode === 'stage' && hud.stageTarget > 0
      ? Math.min(100, Math.round((hud.depth / hud.stageTarget) * 100))
      : 0;

  const specialSelected = isSpecialMode(hud.mode);
  const activeModeIndex = specialSelected ? visibleModes.length : visibleModes.findIndex((mode) => mode.id === hud.mode);

  const tutorialGoal = profile.tutorialGoalScore || 0;
  const showTutorialGoalChase =
    hud.hasStartedAction &&
    hud.phase === 'PLAYING' &&
    hud.mode !== 'stage' &&
    tutorialGoal > 0 &&
    !profile.stats.beatTutorialGoal;
  const reachedTutorialGoalNow = showTutorialGoalChase && hud.score >= tutorialGoal;

  const showOverdriveMeter =
    hud.hasStartedAction &&
    hud.phase === 'PLAYING' &&
    !hud.isOverdrive &&
    hud.overdriveCharge > 0.04;

  const hudBuffLayout = profile.hudBuffLayout === 'split' ? 'split' : 'merged';

  interface FixedBuffChip {
    id: string;
    label: string;
    fullLabel: string;
    detail?: string;
    emphasis?: boolean;
    pulseKey?: string;
    surge?: boolean;
    progressPct?: number;
  }

  // 合并固定模式下严格限制单个 Buff 标签的展示字数，防止长文案把末尾 +N 圆形气泡挤出屏幕
  const clampChipText = (raw: string, maxUnits = 5.2): string => {
    let units = 0;
    let out = '';
    for (const ch of raw) {
      const w = /[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.56;
      if (units + w > maxUnits) {
        return `${out}…`;
      }
      units += w;
      out += ch;
    }
    return out;
  };

  // 合并固定模式：将实时动态 Buff（连击/狂热/子弹时间/护盾/绝境/目标/波次）与最新获得的局内强化合并为一个紧凑固定位，
  // 最多展示最新 3 项，单条严格控字数，超出部分收拢到末尾圆形 +N 气泡（支持长按展开完整列表），绝不挤掉 +N 且不遮挡下方方形击中反馈！
  const activePerksNewestFirst = [...(hud.activePerks ?? [])].reverse();
  const mergedBuffChips: FixedBuffChip[] = [];

  if (hud.hasStartedAction) {
    if (hud.isOverdrive) {
      mergedBuffChips.push({
        id: 'overdrive',
        label: clampChipText(`狂热${hud.overdriveTimer.toFixed(1)}s`, 5.0),
        fullLabel: `狂热穿透 · 剩余 ${hud.overdriveTimer.toFixed(2)}s`,
        detail: '无视斜纹极速贯通并获双倍得分',
        emphasis: true,
      });
    }
    if (hud.combo >= 2) {
      mergedBuffChips.push({
        id: 'combo',
        label: clampChipText(
          hud.combo > 10 ? `高燃×${hud.combo}` : `连击×${hud.combo}`,
          5.0
        ),
        fullLabel: hud.combo > 10 ? `高燃连击 ×${hud.combo}` : `当前连击 ×${hud.combo}`,
        detail: hud.combo > 10 ? '连击已破 10，进入高燃节奏加速状态' : '保持连续破层以积累狂热能量',
        emphasis: hud.combo > 10,
        pulseKey: `merged-combo-${hud.combo}`,
        surge: hud.combo > 10,
      });
    }
    if (!hud.isOverdrive && hud.slowMoTimer > 0) {
      mergedBuffChips.push({
        id: 'slowmo',
        label: clampChipText(`子弹${hud.slowMoTimer.toFixed(1)}s`, 5.0),
        fullLabel: `子弹时间 · 剩余 ${hud.slowMoTimer.toFixed(2)}s`,
        detail: '全场塔层旋转大幅减速，便于精准卡位',
        emphasis: true,
      });
    }
    if (hud.shieldCharges > 0) {
      mergedBuffChips.push({
        id: 'shield',
        label: `护盾×${hud.shieldCharges}`,
        fullLabel: `偏折护盾 ×${hud.shieldCharges}`,
        detail: '撞击斜纹时自动弹开免死并获得短暂无敌',
        emphasis: true,
      });
    }
    if (showOverdriveMeter) {
      const pct = Math.min(100, Math.round(hud.overdriveCharge * 100));
      mergedBuffChips.push({
        id: 'overdrive-meter',
        label: '狂热',
        fullLabel: `狂热充能 · ${pct}%`,
        detail: '充满后自动爆发狂热穿透',
        progressPct: pct,
      });
    }
    if (hud.lastStandReady) {
      mergedBuffChips.push({
        id: 'last-stand',
        label: '绝境待命',
        fullLabel: '绝境反击 · 已就绪',
        detail: '本局首次触碰斜纹免死弹起并触发 1.2s 狂热',
      });
    }
    if (showTutorialGoalChase) {
      mergedBuffChips.push({
        id: 'goal',
        label: clampChipText(
          reachedTutorialGoalNow
            ? `已超${tutorialGoal}分`
            : `目标${hud.score}/${tutorialGoal}`,
          5.2
        ),
        fullLabel: reachedTutorialGoalNow
          ? `已超越目标 ${tutorialGoal} 分`
          : `热身目标追赶 ${hud.score} / ${tutorialGoal} 分`,
        emphasis: reachedTutorialGoalNow,
      });
    }
    if (!hud.isOverdrive && hud.waveBanner) {
      const compactWave = hud.waveBanner.includes('·')
        ? hud.waveBanner.split('·').pop()?.trim() || hud.waveBanner
        : hud.waveBanner;
      mergedBuffChips.push({
        id: 'wave',
        label: clampChipText(compactWave, 4.2),
        fullLabel: hud.waveBanner,
      });
    }
  }

  for (const id of activePerksNewestFirst) {
    const perk = RUN_PERKS.find((p) => p.id === id);
    if (perk) {
      mergedBuffChips.push({
        id: `perk-${id}`,
        label: clampChipText(perk.name, 4.2),
        fullLabel: perk.name,
        detail: perk.desc,
      });
    }
  }

  const fixedPerkOnlyChips: FixedBuffChip[] = [];
  for (const id of activePerksNewestFirst) {
    const perk = RUN_PERKS.find((p) => p.id === id);
    if (perk) {
      fixedPerkOnlyChips.push({
        id: `perk-${id}`,
        label: clampChipText(perk.name, 4.2),
        fullLabel: perk.name,
        detail: perk.desc,
      });
    }
  }

  const displayedFixedChips =
    hudBuffLayout === 'merged' ? mergedBuffChips : fixedPerkOnlyChips;
  const visibleFixedChips = displayedFixedChips.slice(0, 3);
  const overflowFixedCount = Math.max(0, displayedFixedChips.length - 3);
  const showBuffPeek = buffPeekOpen && overflowFixedCount > 0;

  const handleBuffPeekDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (buffPeekTimerRef.current !== null) {
      window.clearTimeout(buffPeekTimerRef.current);
    }
    buffPeekTimerRef.current = window.setTimeout(() => {
      setBuffPeekOpen(true);
      buffPeekTimerRef.current = null;
    }, 150);
  };

  const handleBuffPeekEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (buffPeekTimerRef.current !== null) {
      window.clearTimeout(buffPeekTimerRef.current);
      buffPeekTimerRef.current = null;
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setBuffPeekOpen(false);
  };

  const handleToggleModeBar = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canSwitchModes) return;
    setModeBarIsIntro(false);
    setModeBarOpen((prev) => {
      const next = !prev;
      if (next) {
        setRulerState('hidden');
        setModeBarTimerKey((k) => k + 1);
      }
      return next;
    });
  };

  const handlePickMode = (mode: GameMode) => {
    onSelectMode(mode);
    setModeBarIsIntro(false);
    setModeBarTimerKey((k) => k + 1);
  };

  const modeBarDuration = modeBarIsIntro ? MODE_BAR_INTRO_MS : MODE_BAR_IDLE_MS;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col items-center px-3.5 pt-[max(12px,env(safe-area-inset-top))] sm:px-6">
      <div className="flex w-full max-w-[960px] items-start justify-between gap-2">
        {/* 左侧：品牌卡片 + 可点击切换模式名 + 难度档位徽标（移动端严格防溢出） */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/92 px-2.5 py-1.5 shadow-[0_6px_20px_rgba(10,10,10,0.06)] backdrop-blur-md sm:px-3">
            <span className="breach-serif shrink-0 text-lg leading-none tracking-[0.08em] whitespace-nowrap sm:text-xl">
              破层
            </span>
            <span className="h-3.5 w-px shrink-0 bg-[var(--hairline)]" aria-hidden="true" />

            {canSwitchModes ? (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={handleToggleModeBar}
                aria-expanded={modeBarOpen}
                title="点击切换玩法模式"
                className={`flex min-w-0 items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-xs font-bold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
                  modeBarOpen
                    ? 'bg-[var(--inv-bg)] text-[var(--inv-fg)]'
                    : 'text-[var(--fg)] hover:bg-[var(--surface-subtle)]'
                }`}
                style={
                  modeCuePulse
                    ? { animation: 'modeTriggerCue 550ms ease-out 2' }
                    : undefined
                }
              >
                <span className="truncate sm:hidden">{modeLabelShort}</span>
                <span className="hidden truncate sm:inline">{modeLabelDesktop}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-250 ${
                    modeBarOpen ? 'rotate-180' : 'opacity-65'
                  }`}
                />
              </button>
            ) : (
              <span className="min-w-0 truncate px-0.5 text-xs font-semibold text-[var(--muted)] whitespace-nowrap">
                <span className="sm:hidden">{modeLabelShort}</span>
                <span className="hidden sm:inline">{modeLabelDesktop}</span>
              </span>
            )}

            {unlockState.difficultyRulerUnlocked && !isSpecialMode(hud.mode) && (
              <>
                <span className="h-3 w-px shrink-0 bg-[var(--hairline)]" aria-hidden="true" />
                {!hud.hasStartedAction && hud.phase === 'PLAYING' ? (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setModeBarOpen(false);
                      setRulerState((prev) => (prev === 'expanded' ? 'hidden' : 'expanded'));
                    }}
                    title="点击展开或收起难度条"
                    className="font-mono-num shrink-0 rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--fg)] transition-colors hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] cursor-pointer whitespace-nowrap"
                  >
                    <span>{diffProfile.tierCode}</span>
                    <span className="hidden min-[400px]:inline"> {diffProfile.shortLabel}</span>
                  </button>
                ) : (
                  <span className="font-mono-num shrink-0 text-[11px] font-bold text-[var(--fg)] whitespace-nowrap">
                    <span>{diffProfile.tierCode}</span>
                    <span className="hidden min-[400px]:inline"> {diffProfile.shortLabel}</span>
                  </span>
                )}
              </>
            )}
          </div>

        </div>

        {/* 右侧：试炼模式在窄屏只显示紧凑关卡进度卡（不与已通卡双挤），桌面端完整展示 */}
        <div className="flex shrink-0 items-start gap-2">
          {hud.mode === 'stage' && (
            <button
              type="button"
              disabled={hud.hasStartedAction}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (!hud.hasStartedAction) onOpenStages();
              }}
              className={`pointer-events-auto flex flex-col items-end rounded-2xl border border-[var(--border)] bg-[var(--inv-bg)] px-2.5 py-1.5 text-[var(--inv-fg)] shadow-[0_6px_20px_rgba(10,10,10,0.12)] sm:px-3 ${
                hud.hasStartedAction ? 'cursor-default' : 'cursor-pointer hover:opacity-90'
              }`}
            >
              <div className="flex items-baseline gap-1 leading-none whitespace-nowrap">
                <span className="hidden text-[10px] font-semibold opacity-75 sm:inline">关卡</span>
                <span className="font-mono-num text-xs font-black sm:text-sm">
                  {String(hud.stageNumber).padStart(2, '0')}关
                </span>
                <span className="font-mono-num text-[10px] opacity-75">
                  {hud.depth}/{hud.stageTarget}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-16 overflow-hidden rounded-full bg-current/25 sm:w-20">
                <div
                  className="progress-bar-fill progress-bar-fill-inv h-full rounded-full bg-current"
                  style={{ width: `${stagePct}%` }}
                />
              </div>
            </button>
          )}

          {hud.mode === 'stage' ? (
            <span className="font-mono-num hidden shrink-0 pt-1 text-[11px] font-bold text-[var(--muted)] sm:inline">
              已通 {profile.trialCleared} 关
            </span>
          ) : (
            <span className="sr-only">最高层数 {hud.bestDepth}</span>
          )}
        </div>
      </div>

      {hud.special && (
        <div className="mt-2 flex w-full max-w-[960px] justify-center">
          <div className="font-mono-num flex max-w-full items-center gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold shadow-sm">
            <span className="shrink-0">{hud.score.toLocaleString('zh-CN')} 分</span>
            {hud.special.mode === 'bank' && (
              <span className="truncate text-[var(--muted)]">{hud.mode === 'bank' && `${Math.ceil(hud.special.time)} 秒 · `}待结算 {hud.special.pending.toLocaleString('zh-CN')} · ×{hud.special.multiplier.toLocaleString('zh-CN')}</span>
            )}
            {hud.special.mode === 'resonance' && (
              <>
                {hud.special.color && <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full border border-black/20" style={{ background: RESONANCE_COLORS[hud.special.color] }} />}
                <span>{hud.special.color === 'green' ? '绿' : hud.special.color === 'blue' ? '蓝' : '同色'} {hud.special.chain}/5 · {hud.special.lives} 命</span>
              </>
            )}
            {hud.special.mode === 'freeze' && <span>时间 {Math.round(hud.special.rate * 100)}%</span>}
            {hud.special.mode === 'needle' && <span>靶心贯通 {hud.special.perfects} 次</span>}
            {hud.special.mode === 'distortion' && <span>{DISTORTION_LABELS[hud.special.rule]} · 剩 {hud.special.remaining} 层</span>}
            {hud.special.mode === 'sonar' && <span>{hud.special.remaining > 0 ? `回声 ${hud.special.remaining.toFixed(1)} 秒` : '迷雾 · 轻点发出回声'}</span>}
            {hud.special.mode === 'core' && (
              <span>
                {hud.special.phase === 'counter' ? '反击 · 松手' : hud.special.phase === 'warning' ? '核心蓄力' : hud.special.phase === 'exposed' ? '弱点可击' : '等候核心'}
                {hud.special.phase ? ` · 护甲 ${hud.special.hp}/30` : ` · 已击破 ${hud.special.defeated}`}
              </span>
            )}
            {hud.special.mode === 'community' && (
              <span className="min-w-0">本地赛季 · 剩 {(SHARED_TOWER_DEPTH - hud.special.dug).toLocaleString('zh-CN')} 层</span>
            )}
            {heat && (
              <>
                <span role="progressbar" aria-label="温度" aria-valuenow={heatPercent}
                  className="h-2 w-14 shrink-0 overflow-hidden rounded-full bg-[var(--surface-subtle)] sm:w-20">
                  <span className="block h-full rounded-full bg-gradient-to-r from-[#d99032] to-[#df4942] transition-[width] duration-100"
                    style={{ width: `${heatPercent}%` }} />
                </span>
                <span className="whitespace-nowrap">
                  {heat.coolingLock > 0 ? `散热 ${(Math.ceil(heat.coolingLock * 10) / 10).toFixed(1)} 秒`
                    : `温度 ${heatPercent}%${heat.temperature >= HEAT_BONUS_THRESHOLD ? ` · ×${HEAT_BONUS_MULTIPLIER}` : ''}`}
                </span>
              </>
            )}
            {hud.special.mode === 'collapse' && (
              <>
                <span role="progressbar" aria-label="与塌方线的距离" aria-valuemax={COLLAPSE_MAX_LEAD}
                  aria-valuenow={Number(hud.special.gap.toFixed(1))} className="h-2 w-14 overflow-hidden rounded-full bg-[var(--surface-subtle)] sm:w-20">
                  <span className={`block h-full rounded-full transition-[width] duration-100 ${hud.special.gap <= COLLAPSE_ALERT_LEAD ? 'bg-red-600' : 'bg-[var(--fg)]'}`}
                    style={{ width: `${hud.special.gap / COLLAPSE_MAX_LEAD * 100}%` }} />
                </span>
                <span className="shrink-0 whitespace-nowrap">
                  {hud.special.stunned ? '回弹' : '距塌方'} {hud.special.gap.toFixed(1)} 层
                </span>
              </>
            )}
            {hud.special.mode === 'rhythm' && (
              <>
                <span className="relative h-2.5 w-16 rounded-full bg-[var(--surface-subtle)]" aria-label="节拍进度">
                  <span className="absolute top-0.5 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--fg)]" style={{ left: `${hud.special.beat * 100}%` }} />
                </span>
                <span>塔压 {Math.round(hud.special.pressure * 100)}%</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* 固定单行 Buff 栏（独立占满顶栏宽度；单条严格控字数与宽度，末尾 +N 圆形气泡 shrink-0 永远完整展示且支持长按展开完整列表） */}
      {visibleFixedChips.length > 0 && (
        <div className="relative mt-1.5 flex w-full max-w-[960px] flex-col items-start px-0.5">
          <div className="flex w-full items-center justify-start gap-1">
            <div className="flex min-w-0 items-center gap-1 overflow-hidden">
              {visibleFixedChips.map((chip) => (
                <span
                  key={chip.pulseKey ?? chip.id}
                  title={chip.fullLabel}
                  className={`inline-flex min-w-0 max-w-[90px] shrink items-center gap-1 overflow-hidden rounded-lg border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap shadow-[0_3px_10px_rgba(10,10,10,0.06)] backdrop-blur-sm sm:max-w-[132px] ${
                    chip.emphasis
                      ? 'border-[var(--border)] bg-[var(--inv-bg)] text-[var(--inv-fg)]'
                      : 'border-[var(--hairline)] bg-[var(--surface)]/92 text-[var(--fg)]'
                  } ${
                    chip.pulseKey
                      ? chip.surge
                        ? 'animate-combo-surge'
                        : 'animate-combo-pop'
                      : ''
                  }`}
                >
                  <span className="font-mono-num truncate">{chip.label}</span>
                  {typeof chip.progressPct === 'number' && (
                    <span className="h-1.5 w-6 shrink-0 overflow-hidden rounded-full bg-[var(--hairline)]">
                      <span
                        className="block h-full rounded-full bg-[var(--fg)] transition-[width] duration-75 ease-out"
                        style={{ width: `${chip.progressPct}%` }}
                      />
                    </span>
                  )}
                </span>
              ))}
            </div>

            {overflowFixedCount > 0 && (
              <button
                type="button"
                aria-label={`还有 ${overflowFixedCount} 个强化状态，长按查看全部`}
                title="长按查看全部 Buff"
                onPointerDown={handleBuffPeekDown}
                onPointerUp={handleBuffPeekEnd}
                onPointerCancel={handleBuffPeekEnd}
                onLostPointerCapture={handleBuffPeekEnd}
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => e.preventDefault()}
                className={`pointer-events-auto font-mono-num inline-flex h-[22px] min-w-[26px] shrink-0 touch-none items-center justify-center rounded-full border border-[var(--border)] px-1.5 text-[10px] leading-none font-black shadow-[0_3px_10px_rgba(10,10,10,0.14)] transition-transform select-none cursor-pointer ${
                  showBuffPeek
                    ? 'scale-110 bg-[var(--surface)] text-[var(--fg)]'
                    : 'bg-[var(--inv-bg)] text-[var(--inv-fg)] active:scale-95'
                }`}
              >
                +{overflowFixedCount}
              </button>
            )}
          </div>

          {/* 长按 +N 气泡弹出的完整 Buff / 强化详情浮层（松手即收起） */}
          {showBuffPeek && (
            <div className="animate-status-pop pointer-events-none mt-1.5 w-full max-w-[330px] rounded-2xl border border-[var(--border)] bg-[var(--surface)]/97 p-2.5 shadow-[0_14px_36px_rgba(10,10,10,0.2)] backdrop-blur-md">
              <div className="mb-1.5 flex items-center justify-between border-b border-[var(--hairline)] pb-1 text-[10px] font-extrabold tracking-[0.06em] text-[var(--muted)]">
                <span>全部生效 Buff（{displayedFixedChips.length}）</span>
                <span>松手关闭</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {displayedFixedChips.map((chip) => (
                  <div
                    key={`peek-${chip.id}`}
                    className="flex items-start justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-extrabold text-[var(--fg)]">
                        {chip.fullLabel}
                      </div>
                      {chip.detail && (
                        <div className="mt-0.5 text-[10px] leading-snug text-[var(--muted)]">
                          {chip.detail}
                        </div>
                      )}
                    </div>
                    {chip.emphasis && (
                      <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg)]" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 迁移至顶栏的玩法模式条（强存在感首次亮相动画 + 自动隐藏倒计时） */}
      {canSwitchModes && (
        <div
          aria-hidden={!modeBarOpen}
          onPointerDown={(e) => e.stopPropagation()}
          className={`relative mx-auto w-full max-w-[408px] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            modeBarOpen
              ? 'pointer-events-auto mt-2 max-h-24 translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none mt-0 max-h-0 -translate-y-2 scale-95 opacity-0'
          }`}
        >
          <div
            className={`relative rounded-2xl border bg-[var(--surface)] transition-shadow duration-300 ${
              modeBarOpen
                ? 'border-[var(--border)]/35 shadow-[0_12px_30px_rgba(10,10,10,0.12)]'
                : 'border-transparent shadow-none'
            }`}
            style={
              modeBarOpen && modeBarIsIntro
                ? { animation: 'modeBarFirstReveal 440ms cubic-bezier(0.22,1,0.36,1) both' }
                : undefined
            }
          >
            <div className="relative overflow-hidden rounded-[inherit] p-1">
              {/* 首次亮相扫光动效：一眼捕捉顶部模式切换入口 */}
              {modeBarOpen && modeBarIsIntro && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 z-20 w-1/3 bg-gradient-to-r from-transparent via-[var(--fg)]/16 to-transparent"
                  style={{ animation: 'modeBarSweep 1100ms ease-in-out 220ms 1 both' }}
                />
              )}

              <div
                role="tablist"
                aria-label="玩法模式"
                className="relative grid w-full"
                style={{ gridTemplateColumns: `repeat(${modeTabCount}, minmax(0, 1fr))` }}
              >
                {activeModeIndex >= 0 && <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-xl bg-[var(--inv-bg)] shadow-[0_3px_12px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `calc(100% / ${modeTabCount})`,
                    transform: `translateX(${activeModeIndex * 100}%)`,
                  }}
                />}
                {visibleModes.map((m) => {
                  const active = hud.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      tabIndex={modeBarOpen ? 0 : -1}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.currentTarget.blur();
                        handlePickMode(m.id);
                      }}
                      className={`${MODE_TAB_CLASS} ${
                        active ? 'text-[var(--inv-fg)]' : 'text-[var(--fg)] hover:opacity-75'
                      }`}
                    >
                      {m.shortName}
                    </button>
                  );
                })}
                <button type="button" role="tab" aria-haspopup="dialog" aria-selected={specialSelected}
                  tabIndex={modeBarOpen ? 0 : -1}
                  onClick={() => {
                    setModeBarOpen(false);
                    setModeBarIsIntro(false);
                    setRulerState('hidden');
                    onOpenSpecial();
                  }}
                  className={`${MODE_TAB_CLASS} ${specialSelected ? 'text-[var(--inv-fg)]' : 'text-[var(--fg)] hover:opacity-75'}`}>
                  特殊
                </button>

              </div>

              {/* 自动隐藏极细倒计时线 */}
              {modeBarOpen && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--hairline)]/35">
                  <div
                    key={`modebar-${modeBarTimerKey}`}
                    className="h-full origin-left bg-[var(--fg)]/45"
                    style={{
                      animation: `rulerCountdown ${modeBarDuration}ms linear forwards`,
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 开局顶部：渐进解锁的剪辑风格难度滑动条 */}
      {unlockState.difficultyRulerUnlocked && (
        <DifficultyRuler
          value={profile.difficulty ?? 25}
          visualState={showDifficultyRuler ? rulerState : 'hidden'}
          isDarkTheme={isDarkTheme}
          softMode={profile.softMode}
          onChangeState={setRulerState}
          onChange={onChangeDifficulty}
        />
      )}

      {/* 局内精准状态条（仅在设置切为「分离双栏」时展示居中圆形跳动胶囊；默认「合并固定」已收拢至顶部单行，不遮挡下方方形击中反馈） */}
      {hudBuffLayout === 'split' && hud.hasStartedAction && (
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
          {hud.combo >= 2 && (
            <div
              key={`hud-combo-${hud.combo}`}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black tracking-[0.04em] backdrop-blur-sm ${
                hud.combo > 10
                  ? 'animate-combo-surge border-[var(--border)] bg-[var(--inv-bg)] text-[var(--inv-fg)] shadow-[0_8px_22px_rgba(0,0,0,0.22)]'
                  : 'animate-combo-pop border-[var(--hairline)] bg-[var(--surface)]/95 text-[var(--fg)] shadow-[0_4px_14px_rgba(10,10,10,0.08)]'
              }`}
            >
              <span className="text-[10px] font-bold tracking-[0.08em] opacity-75">
                {hud.combo > 10 ? '高燃连击' : '连击'}
              </span>
              <span className="font-mono-num text-sm leading-none">
                ×{hud.combo}
              </span>
            </div>
          )}

          {hud.isOverdrive && (
            <div className="animate-status-pop flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--inv-bg)] px-4 py-1 text-xs font-bold tracking-[0.08em] text-[var(--inv-fg)] shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
              <span>狂热穿透</span>
              <span className="font-mono-num">{hud.overdriveTimer.toFixed(2)}s</span>
            </div>
          )}

          {showOverdriveMeter && (
            <div className="flex items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface)]/92 px-3 py-1 text-[11px] font-bold text-[var(--fg)] shadow-[0_4px_14px_rgba(10,10,10,0.06)] backdrop-blur-sm">
              <span className="text-[10px] text-[var(--muted)]">狂热</span>
              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--hairline)]">
                <div
                  className="h-full rounded-full bg-[var(--fg)] transition-[width] duration-75 ease-out"
                  style={{ width: `${Math.min(100, Math.round(hud.overdriveCharge * 100))}%` }}
                />
              </div>
            </div>
          )}

          {!hud.isOverdrive && hud.slowMoTimer > 0 && (
            <div className="animate-status-pop flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3.5 py-1 text-xs font-bold text-[var(--fg)] shadow-[0_6px_18px_rgba(10,10,10,0.08)]">
              <span>子弹时间</span>
              <span className="font-mono-num">{hud.slowMoTimer.toFixed(2)}s</span>
            </div>
          )}

          {hud.shieldCharges > 0 && (
            <div className="animate-status-pop rounded-full border border-[var(--border)] bg-[var(--inv-bg)] px-3 py-1 text-xs font-bold text-[var(--inv-fg)]">
              偏折护盾 ×{hud.shieldCharges}
            </div>
          )}

          {hud.lastStandReady && (
            <div className="animate-status-pop rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3 py-1 text-xs font-bold text-[var(--fg)]">
              绝境待命
            </div>
          )}

          {showTutorialGoalChase && (
            <div
              className={`animate-status-pop rounded-full border px-3 py-1 text-[11px] font-bold ${
                reachedTutorialGoalNow
                  ? 'border-[var(--border)] bg-[var(--inv-bg)] text-[var(--inv-fg)]'
                  : 'border-[var(--hairline)] bg-[var(--surface)]/92 text-[var(--fg)]'
              }`}
            >
              {reachedTutorialGoalNow
                ? `已超越目标 ${tutorialGoal} 分`
                : `目标 ${hud.score} / ${tutorialGoal} 分`}
            </div>
          )}

          {!hud.isOverdrive && hud.waveBanner && (
            <div className="animate-status-pop rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-4 py-1 text-xs font-bold tracking-[0.08em] text-[var(--fg)] shadow-[0_6px_18px_rgba(10,10,10,0.08)]">
              {hud.waveBanner}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
