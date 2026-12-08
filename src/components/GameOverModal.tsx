import { DifficultySignal } from './DifficultySignal';
import { getTierAccentColor } from './difficultyAppearance';
import {
  ArrowRight,
  Check,
  Crown,
  Image as ImageIcon,
  RotateCcw,
  Share2,
  Zap,
} from 'lucide-react';
import { type CSSProperties, useEffect, useState } from 'react';
import {
  DAILY_CLEAR_DEPTH,
  getDifficultyProfile,
  getDifficultyResultQuote,
  isSpecialMode,
  getRankTitle,
  MODE_LIST,
} from '../game/config';
import { getTodayInfo } from '../game/prng';
import type { PlayerProfile, RunSummary } from '../game/types';

interface GameOverModalProps {
  summary: RunSummary | null;
  profile: PlayerProfile;
  claimableTotal: number;
  skinsUnlocked: boolean;
  onRestart: () => void;
  onNextStage: () => void;
  onRevive: () => void;
  onShare: () => void;
  onShareGhost: () => void;
  onBackgroundRestart: () => void;
  onExportPoster: () => void;
  onOpenSkins: () => void;
  onOpenRewards: () => void;
  onOpenSpecial: () => void;
  onOpenPresetShare: () => void;
  isDarkTheme: boolean;
  onOpenRecords?: () => void;
}

function useCountUp(target: number, durationMs = 460, active = true): number {
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!active || target <= 0) {
      setVal(0);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(target * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs, active]);

  return val;
}

/**
 * 极简高张力全屏结算页
 * - 视觉重心聚焦于超大字号的「层数」与「分数」双主指标
 * - 省略冗余次要统计卡片，突出「再来一局」「原地复活」「分享与海报」三大操作区
 */
export function GameOverModal({
  summary,
  profile,
  claimableTotal,
  skinsUnlocked,
  onRestart,
  onNextStage,
  onRevive,
  onShare,
  onShareGhost,
  onBackgroundRestart,
  onExportPoster,
  onOpenSkins,
  onOpenRewards,
  onOpenSpecial,
  onOpenPresetShare,
  isDarkTheme,
  onOpenRecords,
}: GameOverModalProps) {
  const [shared, setShared] = useState(false);

  const active = summary !== null;
  const animDepth = useCountUp(summary?.depth ?? 0, 520, active);
  const animScore = useCountUp(summary?.score ?? 0, 580, active);

  if (!summary) return null;

  const isNewBest = summary.isNewBest;
  const recordDelta = Math.max(0, summary.depth - summary.prevBest);

  const today = getTodayInfo();
  const modeMeta = MODE_LIST.find((m) => m.id === summary.mode);
  const modeTag =
    summary.mode === 'daily'
      ? `今日同图 ${today.display}`
      : summary.mode === 'stage'
      ? `第 ${summary.stageNumber} 关`
      : modeMeta?.name || '无尽破层';

  const rank = summary.stageCleared ? '试炼通关' : getRankTitle(summary.depth);
  const special = isSpecialMode(summary.mode);
  const diffProfile = getDifficultyProfile(summary.difficulty ?? profile.difficulty ?? 25);
  const tierColor = getTierAccentColor(diffProfile.tierIndex, isDarkTheme, profile.softMode);
  const depthDigits = String(summary.depth).length;
  const scoreMult = summary.scoreMult ?? diffProfile.scoreMult;
  const diffQuote = getDifficultyResultQuote({
    difficulty: summary.difficulty ?? profile.difficulty ?? 25,
    depth: summary.depth,
    isNewBest,
    stageCleared: summary.stageCleared,
    isTutorialRun: summary.isTutorialRun,
    seed: summary.runSeed,
  });
  const canAffordRevive = profile.crystals >= summary.reviveCost;

  const depthContext = summary.mode === 'stage' && summary.stageTarget > 0
    ? `目标 ${summary.stageTarget} 层`
    : isNewBest
    ? summary.prevBest > 0
      ? `刷新纪录 +${recordDelta}`
      : '首次纪录'
    : summary.prevBest > summary.depth
    ? `距纪录差 ${summary.prevBest - summary.depth} 层`
    : summary.prevBest > 0
    ? `历史最高 ${summary.prevBest} 层`
    : rank;

  const handleShareClick = () => {
    onShare();
    setShared(true);
    window.setTimeout(() => setShared(false), 1800);
  };

  const hasNotice =
    Boolean(summary.newlyUnlockedFeatureLabel) ||
    summary.newlyUnlockedAchievements.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-dialog-title"
      onClick={(event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement) || target.closest('button, a, input, p, span, h2') || window.getSelection()?.toString()) return;
        onBackgroundRestart();
      }}
      className="animate-gameover-backdrop fixed inset-0 z-40 h-[100dvh] w-full overflow-y-auto bg-[var(--bg)] text-[var(--fg)]"
    >
      {/* 破纪录顶部流金细带与微弱氛围光 */}
      {isNewBest && (
        <>
          <div
            aria-hidden="true"
            className="new-best-ribbon pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 h-[340px]"
            style={{
              background:
                'radial-gradient(ellipse 68% 58% at 50% 12%, rgba(212, 175, 55, 0.14) 0%, rgba(212, 175, 55, 0.04) 50%, transparent 80%)',
            }}
          />
        </>
      )}

      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[620px] flex-col justify-between px-3 min-[370px]:px-5 md:max-w-[760px] pt-[max(20px,env(safe-area-inset-top))] pb-[max(22px,env(safe-area-inset-bottom))] sm:px-8 sm:py-10">
        {/* 顶栏：极简标题与单行无框元数据 */}
        <header
          className={`animate-stagger-1 flex items-baseline justify-between gap-3 border-b pb-3.5 ${
            isNewBest ? 'border-[#D4AF37]/40' : 'border-[var(--hairline)]'
          }`}
        >
          <div className="flex items-center gap-2">
            {isNewBest && (
              <Crown className="h-5 w-5 shrink-0 text-[#D4AF37]" aria-hidden="true" />
            )}
            <h2
              id="result-dialog-title"
              className={`text-xl font-black tracking-tight sm:text-2xl ${
                isNewBest ? 'text-[#C69624]' : 'text-[var(--fg)]'
              }`}
            >
              {summary.stageCleared ? '试炼通关' : summary.mode === 'daily' && summary.depth >= DAILY_CLEAR_DEPTH ? '今日通关' : isNewBest ? '新纪录' : '本局战报'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] whitespace-nowrap sm:text-sm">
            <span>{modeTag}</span>
            {summary.crystalsEarned > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">+{summary.crystalsEarned} 碎晶</span>
              </>
            )}
          </div>
        </header>

        {/* 核心视觉区：超大「层数」+ 超大「分数」双主指标 + 精炼难度语录 */}
        <main className="my-auto py-5 sm:py-7">
          <div className="animate-stagger-1 md:grid md:grid-cols-[1fr_auto_1fr] md:items-end md:gap-6">
            <div style={{ '--result-depth-color': summary.isTutorialRun || special ? 'var(--fg)' : tierColor } as CSSProperties}>
              <div className="flex items-baseline justify-between gap-2 text-xs font-semibold sm:text-sm">
                <span className="shrink-0 text-[var(--muted)]">破层深度</span>
                <span className="text-right font-mono-num text-[var(--muted)]">{rank} · {depthContext}</span>
              </div>
              <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="flex min-w-0 items-baseline gap-1.5 leading-none sm:gap-2.5">
                  <span
                    style={depthDigits >= 4 ? { fontSize: `clamp(20px, calc((100vw - 170px) / ${depthDigits * 0.64}), 75px)` } : undefined}
                    className={`font-mono-num min-w-0 break-all text-[clamp(45px,15vw,58px)] font-black leading-[0.88] tracking-tight min-[390px]:text-[68px] sm:text-[86px] ${isNewBest ? 'new-best-numeral' : 'text-[var(--result-depth-color)]'}`}>
                    {animDepth}
                  </span>
                  <span className="text-xl font-black text-[var(--muted)] sm:text-2xl">层</span>
                </div>
                {!summary.isTutorialRun && !special && (
                  <span title={`难度 ${diffProfile.value}`}
                    className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-1.5 py-1 text-[10px] font-extrabold sm:px-2 sm:text-xs"
                    style={{ borderColor: tierColor, backgroundColor: `color-mix(in srgb, ${tierColor} 14%, var(--surface))` }}>
                    <DifficultySignal tier={diffProfile.tierIndex} color={tierColor} />
                    <span className="font-mono-num whitespace-nowrap">{diffProfile.tierCode} {diffProfile.shortLabel}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="my-4 border-t border-[var(--hairline)] sm:my-5 md:my-0 md:self-stretch md:border-t-0 md:border-l" />

            {/* 主指标二：综合分数 */}
            <div>
              <div className="flex items-baseline justify-between gap-2 text-xs font-semibold sm:text-sm">
                <span className="text-[var(--muted)]">
                  {summary.mode === 'bank' ? '已落袋分数' : isNewBest ? '本局高分' : '本局分数'}
                </span>
                <span className="font-mono-num text-[var(--muted)] whitespace-nowrap">
                  {!summary.isTutorialRun && !special && `×${scoreMult.toFixed(2)}倍率`}
                  {!summary.isTutorialRun && !special && summary.maxCombo > 0 && ' · '}
                  {summary.maxCombo > 0 && `最高 ${summary.maxCombo} 连击`}
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-2.5 leading-none">
                <span
                  className={`font-mono-num min-w-0 break-all font-black leading-[0.9] tracking-tight ${animScore >= 1000000 ? 'text-[clamp(22px,6vw,42px)]' : 'text-[58px] min-[390px]:text-[68px] sm:text-[86px]'} ${
                    isNewBest ? 'new-best-score-value' : 'text-[var(--fg)]'
                  }`}
                >
                  {animScore.toLocaleString()}
                </span>
                <span className="text-lg font-black text-[var(--muted)] sm:text-2xl">
                  分
                </span>
              </div>
            </div>
          </div>

          {summary.mode === 'daily' && (
            <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs font-bold">
              <span>{summary.depth >= DAILY_CLEAR_DEPTH ? '已达成今日目标' : `距通关差 ${DAILY_CLEAR_DEPTH - summary.depth} 层`}</span>
              <span className="text-[var(--muted)]">全服今日通关率 {summary.dailyClearRate == null ? '待同步' : `${(summary.dailyClearRate * 100).toFixed(1)}%`}</span>
            </div>
          )}
          {summary.mode === 'collapse' && (
            <p className="mt-3 text-sm font-bold text-[var(--muted)]">塌方线追上了你</p>
          )}
          {summary.nearMissSeconds !== undefined && (
            <p className="mt-4 rounded-lg border border-[var(--hazard)] px-2.5 py-2 text-xs font-black text-[var(--fg)]">
              极度惜败 · 仅差 {summary.nearMissSeconds.toFixed(2)} 秒穿过缝隙
            </p>
          )}

          {/* 难度专属锐评语录（无嵌套重卡片，留白排版） */}
          {!special && <div className="animate-stagger-2 mt-4 px-1">
            <p className="text-sm leading-relaxed font-semibold text-[var(--fg)]/85 sm:text-[15px]">
              <span className="mr-2 font-black text-[var(--fg)]">
                {diffQuote.tag}
              </span>
              “{diffQuote.text}”
            </p>
          </div>}

          {/* 仅在真正解锁新功能或成就时出现的精简提示 */}
          {hasNotice && (
            <div className="animate-stagger-2 mt-3.5 flex flex-col gap-1.5 text-xs font-bold text-[var(--fg)]">
              {summary.newlyUnlockedFeatureLabel && (
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
                  已解锁新功能：{summary.newlyUnlockedFeatureLabel}
                </div>
              )}
              {summary.newlyUnlockedAchievements.length > 0 && (
                <div className="rounded-xl bg-[var(--inv-bg)] px-3.5 py-2.5 text-[var(--inv-fg)]">
                  新成就：
                  {summary.newlyUnlockedAchievements
                    .map((a) => `「${a.title}」`)
                    .join(' ')}
                </div>
              )}
            </div>
          )}
        </main>

        {/* 底部三大核心操作区：再来一局 + 原地复活 + 分享与海报（全部大尺寸高触控） */}
        <footer
          className={`animate-stagger-3 flex flex-col gap-3 border-t pt-4 sm:gap-3.5 sm:pt-5 ${
            isNewBest ? 'border-[#D4AF37]/30' : 'border-[var(--hairline)]'
          }`}
        >
          {/* 1. 超大「再来一局 / 挑战下一关」 */}
          {summary.stageCleared ? (
            <button
              type="button"
              onClick={onNextStage}
              className="flex h-[62px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[var(--inv-bg)] px-6 text-lg font-black tracking-[0.08em] text-[var(--inv-fg)] shadow-[0_12px_28px_rgba(0,0,0,0.2)] transition-all hover:opacity-92 active:scale-[0.98] cursor-pointer whitespace-nowrap sm:h-[68px] sm:text-xl"
            >
              <span>挑战第 {summary.stageNumber + 1} 关</span>
              <ArrowRight className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestart}
              className="flex h-[62px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[var(--inv-bg)] px-6 text-lg font-black tracking-[0.1em] text-[var(--inv-fg)] shadow-[0_12px_28px_rgba(0,0,0,0.2)] transition-all hover:opacity-92 active:scale-[0.98] cursor-pointer whitespace-nowrap sm:h-[68px] sm:text-xl"
            >
              <RotateCcw className="h-5 w-5 sm:h-6 sm:w-6" />
              <span>再来一局</span>
            </button>
          )}

          {/* 2. 超大「原地复活」按钮 */}
          {summary.canRevive && (
            <button
              type="button"
              disabled={!canAffordRevive}
              onClick={onRevive}
              className={`flex h-[58px] w-full items-center justify-between gap-3 rounded-2xl border-2 px-5 transition-all sm:h-[64px] sm:px-6 ${
                canAffordRevive
                  ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface-subtle)] active:scale-[0.98] cursor-pointer'
                  : 'cursor-not-allowed border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--muted)]'
              }`}
            >
              <span className="flex items-center gap-2.5 text-base font-black tracking-[0.04em] whitespace-nowrap sm:text-lg">
                <Zap className="h-5 w-5 shrink-0" />
                <span>{canAffordRevive ? '原地复活' : '无法复活'}</span>
              </span>
              <span className="font-mono-num text-xs font-bold opacity-85 whitespace-nowrap sm:text-sm">
                {canAffordRevive
                  ? `${summary.reviveCost} 碎晶 · 余 ${profile.crystals}`
                  : `需 ${summary.reviveCost} 碎晶（余 ${profile.crystals}）`}
              </span>
            </button>
          )}

          {/* 3. 超大「分享机制」双按钮（分享战绩 + 战报海报） */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleShareClick}
              className="flex h-[56px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)]/45 bg-[var(--surface)] px-4 text-base font-extrabold text-[var(--fg)] transition-all hover:border-[var(--border)] hover:bg-[var(--surface-subtle)] active:scale-[0.97] cursor-pointer whitespace-nowrap sm:h-[60px] sm:text-[17px]"
            >
              {shared ? (
                <Check className="h-5 w-5 shrink-0" />
              ) : (
                <Share2 className="h-5 w-5 shrink-0" />
              )}
              <span>{shared ? '已分享' : '分享战绩'}</span>
            </button>

            <button
              type="button"
              onClick={onExportPoster}
              className="flex h-[56px] items-center justify-center gap-2 rounded-2xl border border-[var(--border)]/45 bg-[var(--surface)] px-4 text-base font-extrabold text-[var(--fg)] transition-all hover:border-[var(--border)] hover:bg-[var(--surface-subtle)] active:scale-[0.97] cursor-pointer whitespace-nowrap sm:h-[60px] sm:text-[17px]"
            >
              <ImageIcon className="h-5 w-5 shrink-0" />
              <span>战报海报</span>
            </button>
          </div>

          {/* 底部极简次要文本入口（不抢主按钮重心） */}
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-1 text-xs font-semibold text-[var(--muted)] sm:text-sm">
            <button
              type="button"
              onClick={special ? onOpenSpecial : onOpenSkins}
              className="py-1 underline-offset-4 transition-colors hover:text-[var(--fg)] hover:underline cursor-pointer whitespace-nowrap"
            >
              {special ? '特殊' : skinsUnlocked ? '外观工坊' : '每日悬赏'}
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={onOpenPresetShare}
              className="cursor-pointer py-1 underline-offset-4 hover:text-[var(--fg)] hover:underline">
              分享配置
            </button>
            {summary.blitzTrace && (
              <>
                <span aria-hidden="true">·</span>
                <button type="button" onClick={onShareGhost} className="cursor-pointer py-1 underline-offset-4 hover:underline">分享竞速</button>
              </>
            )}
            {onOpenRecords && (
              <>
                <span aria-hidden="true">·</span>
                <button type="button" onClick={onOpenRecords}
                  className="cursor-pointer py-1 underline-offset-4 hover:text-[var(--fg)] hover:underline">
                  战绩
                </button>
              </>
            )}
            {claimableTotal > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenRewards}
                  className="py-1 font-bold text-[var(--fg)] underline underline-offset-4 transition-opacity hover:opacity-75 cursor-pointer whitespace-nowrap"
                >
                  领取 {claimableTotal} 项奖励
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
