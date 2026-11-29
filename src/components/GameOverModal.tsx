import { Crown, Image as ImageIcon, Palette, Share2, Sparkles, Target } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  computeMilestoneHook,
  computePercentile,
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
  onExportPoster: () => void;
  onOpenSkins: () => void;
  onOpenRewards: () => void;
}

function useCountUp(target: number, durationMs = 460, active = true): number {
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!active) {
      setVal(0);
      return;
    }
    if (target <= 0) {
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

function GoldFourPointStar({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 1.5L14.4 9.6L22.5 12L14.4 14.4L12 22.5L9.6 14.4L1.5 12L9.6 9.6L12 1.5Z" />
    </svg>
  );
}

/**
 * PC 与移动端统一全屏黑白建筑战报页
 * - 破纪录时开启专属「新纪录」金色闪烁光效与高张力排印视觉中心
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
  onExportPoster,
  onOpenSkins,
  onOpenRewards,
}: GameOverModalProps) {
  const [shared, setShared] = useState(false);
  const [barReady, setBarReady] = useState(false);

  const active = summary !== null;
  const animDepth = useCountUp(summary?.depth ?? 0, 560, active);
  const animScore = useCountUp(summary?.score ?? 0, 620, active);
  const animCrystals = useCountUp(summary?.crystalsEarned ?? 0, 480, active);

  useEffect(() => {
    if (!summary) {
      setBarReady(false);
      return;
    }
    setBarReady(false);
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setBarReady(true));
    });
    return () => window.cancelAnimationFrame(id);
  }, [summary]);

  if (!summary) return null;

  const isNewBest = summary.isNewBest;
  const recordDelta = Math.max(0, summary.depth - summary.prevBest);

  const today = getTodayInfo();
  const modeMeta = MODE_LIST.find((m) => m.id === summary.mode);
  const modeTag =
    summary.mode === 'daily'
      ? `今日同图 · ${today.display}`
      : summary.mode === 'stage'
      ? `节拍试炼 · 第 ${summary.stageNumber} 关`
      : modeMeta?.name || '破层';

  const rank = summary.stageCleared ? '试炼通关' : getRankTitle(summary.depth);
  const pct = computePercentile(summary.depth);
  const hook = computeMilestoneHook(summary.depth, summary.prevBest, isNewBest);
  const canAffordRevive = profile.crystals >= summary.reviveCost;

  // 智能目标进度条（试炼关卡进度 / 新手目标分追赶 / 个人里程碑层数进度）
  const tutorialGoal = profile.tutorialGoalScore || 0;
  const trackingTutorialGoal =
    summary.mode !== 'stage' && tutorialGoal > 0 && summary.score < tutorialGoal;
  const beatTutorialGoal =
    summary.mode !== 'stage' && tutorialGoal > 0 && summary.score >= tutorialGoal;

  let progressTitle = '';
  let progressDetail = '';
  let progressPct = 0;

  if (summary.mode === 'stage' && summary.stageTarget > 0) {
    progressPct = Math.min(100, Math.round((summary.depth / summary.stageTarget) * 100));
    progressTitle = summary.stageCleared
      ? `第 ${summary.stageNumber} 关目标达成`
      : `距第 ${summary.stageNumber} 关通关`;
    progressDetail = `${summary.depth} / ${summary.stageTarget} 层`;
  } else if (trackingTutorialGoal) {
    progressPct = Math.min(100, Math.round((summary.score / tutorialGoal) * 100));
    progressTitle = `新手目标追赶 · 还差 ${tutorialGoal - summary.score} 分`;
    progressDetail = `${summary.score} / ${tutorialGoal} 分`;
  } else {
    const milestones = [10, 20, 35, 50, 75, 100, 150, 200];
    const nextMilestone =
      milestones.find((m) => m > summary.depth) ??
      Math.ceil((summary.depth + 1) / 50) * 50;
    const targetDepth =
      summary.prevBest > summary.depth ? summary.prevBest : nextMilestone;
    progressPct = isNewBest
      ? 100
      : Math.min(100, Math.round((summary.depth / Math.max(1, targetDepth)) * 100));
    progressTitle = isNewBest
      ? '已刷新个人最高纪录'
      : summary.prevBest > summary.depth
      ? `距个人最高纪录还差 ${summary.prevBest - summary.depth} 层`
      : `距下一个里程碑 ${targetDepth} 层`;
    progressDetail = `${summary.depth} / ${targetDepth} 层`;
  }

  const handleShareClick = () => {
    onShare();
    setShared(true);
    window.setTimeout(() => setShared(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-dialog-title"
      className="animate-gameover-backdrop fixed inset-0 z-40 h-[100dvh] w-full overflow-y-auto bg-white text-[#0A0A0A]"
    >
      {/* 破纪录顶部流金光带与柔和金色径向氛围光 */}
      {isNewBest && (
        <>
          <div
            aria-hidden="true"
            className="new-best-ribbon pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 h-[420px]"
            style={{
              background:
                'radial-gradient(ellipse 68% 58% at 50% 18%, rgba(235, 195, 76, 0.16) 0%, rgba(247, 221, 132, 0.06) 48%, rgba(255, 255, 255, 0) 78%)',
            }}
          />
        </>
      )}

      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[540px] flex-col justify-between px-6 pt-[max(26px,env(safe-area-inset-top))] pb-[max(28px,env(safe-area-inset-bottom))] sm:px-8 sm:py-12">
        {/* 顶栏：模式标识与新纪录流金徽标 */}
        <div
          className={`animate-stagger-1 flex items-center justify-between gap-3 border-b pb-4 ${
            isNewBest ? 'border-[#D4AF37]/35' : 'border-black/10'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <h2
              id="result-dialog-title"
              className="text-xl font-black tracking-tight sm:text-2xl"
            >
              {summary.stageCleared ? '试炼通关' : isNewBest ? '突破巅峰' : '本局战报'}
            </h2>
            {isNewBest && (
              <span className="new-best-badge inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[11px] font-black tracking-[0.12em]">
                <Sparkles className="h-3 w-3 text-[#FCE38A]" />
                <span>新纪录</span>
              </span>
            )}
          </div>
          <span className="text-xs font-semibold text-neutral-500 whitespace-nowrap sm:text-sm">
            {modeTag}
          </span>
        </div>

        {/* 主体战绩区 */}
        <div className="my-auto py-7 sm:py-10">
          {isNewBest ? (
            /* 破纪录高张力排印视觉中心：流金巨型字号 + 星芒闪烁 + 最高分雕版强调 */
            <div className="animate-stagger-1 relative mb-6 rounded-3xl border border-[#D4AF37]/40 bg-gradient-to-b from-[#FFFDF5] via-white to-[#FFFBF0]/80 px-5 pt-5 pb-6 shadow-[0_18px_48px_rgba(198,150,36,0.13)] sm:px-7 sm:pt-6 sm:pb-7">
              {/* 闪烁四芒金星点缀 */}
              <GoldFourPointStar className="new-best-sparkle pointer-events-none absolute top-4 right-5 h-4 w-4 text-[#D9A726]" />
              <GoldFourPointStar className="new-best-sparkle-delay pointer-events-none absolute top-14 right-11 h-2.5 w-2.5 text-[#E8C55B]" />
              <GoldFourPointStar className="new-best-sparkle-delay pointer-events-none absolute bottom-16 left-4 h-3 w-3 text-[#D4AF37]/80" />

              {/* 眉标行：流金新纪录主徽标 + 突破差值 */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="new-best-badge inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-black tracking-[0.16em]">
                  <Crown className="h-3.5 w-3.5 text-[#FCE38A]" />
                  <span>新纪录 · NEW BEST</span>
                </div>

                <span className="font-mono-num text-xs font-extrabold tracking-wide text-[#9A7116]">
                  {summary.prevBest > 0
                    ? `原纪录 ${summary.prevBest} 层 → +${recordDelta}`
                    : '首次登顶纪录'}
                </span>
              </div>

              {/* 核心视觉张力区：超大流金破层数 + 建筑竖线分隔最高分 */}
              <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-end gap-2 leading-none">
                  <span className="new-best-numeral font-mono-num text-[76px] font-black leading-[0.86] min-[390px]:text-[92px] sm:text-[120px]">
                    {animDepth}
                  </span>
                  <div className="mb-1.5 flex shrink-0 flex-col items-start gap-1">
                    <span className="rounded bg-[#0A0A0A] px-1.5 py-0.5 font-mono-num text-[10px] font-black tracking-widest text-[#FCE38A]">
                      BEST
                    </span>
                    <span className="text-base font-black text-neutral-700 sm:text-lg">
                      层
                    </span>
                  </div>
                </div>

                {/* 最高分高对比排印柱 */}
                <div className="flex items-end justify-between border-t border-[#D4AF37]/25 pt-3.5 sm:flex-col sm:items-end sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                  <div className="text-left sm:text-right">
                    <div className="text-[10px] font-extrabold tracking-[0.18em] text-[#9A7116] uppercase">
                      最高分 · HIGH SCORE
                    </div>
                    <div className="new-best-score-value mt-1 font-mono-num text-[34px] font-black leading-none tracking-tight sm:text-[42px]">
                      {animScore.toLocaleString()}
                    </div>
                  </div>

                  <div className="text-right sm:mt-3">
                    <div className="inline-block rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-bold tracking-[0.06em] text-[#FCE38A] shadow-[0_6px_16px_rgba(10,10,10,0.18)]">
                      {rank}
                    </div>
                    <div className="mt-1.5 font-mono-num text-[11px] font-semibold text-neutral-500">
                      {summary.mode === 'stage'
                        ? `目标 ${summary.stageTarget} 层`
                        : `超越 ${pct}% 挑战者`}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* 常规极简黑白核心深度与段位称号 */
            <div className="animate-stagger-1 flex items-end justify-between gap-4 pb-6">
              <div className="flex items-baseline gap-2 leading-none">
                <span className="font-mono-num text-[76px] font-bold tracking-tight sm:text-[92px]">
                  {animDepth}
                </span>
                <span className="text-base font-bold text-neutral-500 sm:text-lg">层</span>
              </div>

              <div className="text-right">
                <div className="inline-block rounded-xl bg-[#0A0A0A] px-3.5 py-2 text-xs font-bold tracking-[0.06em] text-white shadow-[0_8px_20px_rgba(10,10,10,0.16)] sm:text-sm">
                  {rank}
                </div>
                <div className="mt-2 font-mono-num text-xs text-neutral-500 sm:text-sm">
                  {summary.mode === 'stage'
                    ? `目标 ${summary.stageTarget} 层`
                    : `超越 ${pct}% 挑战者`}
                </div>
              </div>
            </div>
          )}

          {/* 动画进度条与激励卡片 */}
          <div
            className={`animate-stagger-2 rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 ${
              isNewBest
                ? 'border-[#D4AF37]/35 bg-[#FFFDF6]'
                : 'border-black/8 bg-neutral-100/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0A0A0A] sm:text-sm">
              <span className="truncate">{progressTitle}</span>
              <span className="shrink-0 font-mono-num text-xs font-bold text-neutral-600 whitespace-nowrap">
                +{animCrystals} 碎晶
              </span>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <div
                className={`h-2.5 flex-1 overflow-hidden rounded-full ${
                  isNewBest ? 'bg-[#D4AF37]/20' : 'bg-black/10'
                }`}
              >
                <div
                  className={`progress-bar-fill h-full rounded-full ${
                    isNewBest ? 'new-best-bar' : 'bg-[#0A0A0A]'
                  }`}
                  style={{ width: barReady ? `${Math.max(4, progressPct)}%` : '0%' }}
                />
              </div>
              <span className="font-mono-num text-xs font-bold text-neutral-600 whitespace-nowrap">
                {progressDetail}
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-neutral-500">
              <span>
                {summary.stageCleared
                  ? `第 ${summary.stageNumber} 关已攻破，下一关难度升级`
                  : isNewBest
                  ? '手感滚烫，已刻下全新个人巅峰纪录'
                  : hook.text}
              </span>
              {beatTutorialGoal && (
                <span className="shrink-0 rounded-md bg-black/8 px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#0A0A0A] whitespace-nowrap">
                  已超新手目标 {tutorialGoal} 分
                </span>
              )}
            </div>
          </div>

          {/* 渐进式功能解锁庆贺卡 */}
          {summary.newlyUnlockedFeatureLabel && (
            <div className="animate-stagger-2 mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[#0A0A0A] bg-neutral-50 px-4 py-3 text-xs font-bold text-[#0A0A0A]">
              <span>新功能解锁 · {summary.newlyUnlockedFeatureLabel}</span>
              <span className="shrink-0 rounded-md bg-[#0A0A0A] px-2 py-0.5 text-[10px] text-white">
                已开启
              </span>
            </div>
          )}

          {/* 新解锁成就提示卡 */}
          {summary.newlyUnlockedAchievements.length > 0 && (
            <div className="animate-stagger-2 mt-3 rounded-2xl bg-[#0A0A0A] px-4 py-3 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(10,10,10,0.16)]">
              新成就解锁：
              {summary.newlyUnlockedAchievements.map((a) => `「${a.title}」`).join(' ')}
            </div>
          )}

          {/* 一键领奖入口条 */}
          {claimableTotal > 0 && (
            <button
              type="button"
              onClick={onOpenRewards}
              className="animate-stagger-2 mt-3 flex w-full items-center justify-between gap-2 rounded-2xl border border-black/15 bg-neutral-100 px-4 py-3 text-left text-xs font-bold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] hover:bg-neutral-200/70 active:scale-[0.98] cursor-pointer"
            >
              <span>有 {claimableTotal} 项悬赏或成就奖励待领取</span>
              <span className="shrink-0 font-mono-num text-[11px] font-black">去领取 →</span>
            </button>
          )}

          {/* 三栏数据卡 */}
          <div className="animate-stagger-3 mt-5 grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-2xl border border-black/10 bg-white px-3 py-3.5 text-center transition-transform hover:-translate-y-0.5 sm:py-4">
              <div className="text-[11px] font-medium text-neutral-500">最高连击</div>
              <div className="mt-1.5 font-mono-num text-xl font-bold sm:text-2xl">
                {summary.maxCombo}
              </div>
            </div>
            <div className="rounded-2xl border border-black/10 bg-white px-3 py-3.5 text-center transition-transform hover:-translate-y-0.5 sm:py-4">
              <div className="text-[11px] font-medium text-neutral-500">刀尖擦边</div>
              <div className="mt-1.5 font-mono-num text-xl font-bold sm:text-2xl">
                {summary.nearMissCount}
              </div>
            </div>
            <div
              className={`rounded-2xl border px-3 py-3.5 text-center transition-transform hover:-translate-y-0.5 sm:py-4 ${
                isNewBest
                  ? 'border-[#D4AF37]/45 bg-[#FFFDF6]'
                  : 'border-black/10 bg-white'
              }`}
            >
              <div
                className={`text-[11px] font-medium ${
                  isNewBest ? 'font-bold text-[#9A7116]' : 'text-neutral-500'
                }`}
              >
                {isNewBest ? '新最高分' : '综合得分'}
              </div>
              <div
                className={`mt-1.5 font-mono-num text-xl font-bold sm:text-2xl ${
                  isNewBest ? 'text-[#8B6412]' : ''
                }`}
              >
                {animScore}
              </div>
            </div>
          </div>

          <div className="animate-stagger-3 mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-neutral-500">
            <span>狂热 {summary.overdriveCount} 次</span>
            <span aria-hidden="true">·</span>
            <span>星标 {summary.starCount} 个</span>
            <span aria-hidden="true">·</span>
            <span>重砸 {summary.critCount} 次</span>
            {summary.shieldSaves > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>护盾救命 {summary.shieldSaves} 次</span>
              </>
            )}
          </div>
        </div>

        {/* 底部操作按钮组 */}
        <div
          className={`animate-stagger-4 flex flex-col gap-3 border-t pt-5 ${
            isNewBest ? 'border-[#D4AF37]/30' : 'border-black/10'
          }`}
        >
          {summary.stageCleared ? (
            <button
              type="button"
              onClick={onNextStage}
              className="h-13 w-full rounded-2xl bg-[#0A0A0A] text-sm font-bold tracking-[0.12em] text-white shadow-[0_10px_26px_rgba(10,10,10,0.2)] transition-all hover:bg-neutral-800 active:scale-[0.98] cursor-pointer sm:h-14 sm:text-base"
            >
              挑战第 {summary.stageNumber + 1} 关
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestart}
              className="h-13 w-full rounded-2xl bg-[#0A0A0A] text-sm font-bold tracking-[0.12em] text-white shadow-[0_10px_26px_rgba(10,10,10,0.2)] transition-all hover:bg-neutral-800 active:scale-[0.98] cursor-pointer sm:h-14 sm:text-base"
            >
              再来一局
            </button>
          )}

          {summary.canRevive && (
            <button
              type="button"
              disabled={!canAffordRevive}
              onClick={onRevive}
              className={`h-12 w-full rounded-2xl border text-xs font-bold tracking-[0.04em] transition-all sm:text-sm ${
                canAffordRevive
                  ? 'border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-neutral-100 active:scale-[0.98] cursor-pointer'
                  : 'cursor-not-allowed border-black/10 bg-neutral-100 text-neutral-400'
              }`}
            >
              {canAffordRevive
                ? `消耗 ${summary.reviveCost} 碎晶原地续关（余 ${profile.crystals}）`
                : `碎晶不足，无法续关（需 ${summary.reviveCost}）`}
            </button>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleShareClick}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-black/15 bg-white px-2 text-xs font-bold text-[#0A0A0A] transition-all hover:border-[#0A0A0A] hover:bg-neutral-50 active:scale-[0.96] cursor-pointer whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{shared ? '已分享' : '分享'}</span>
            </button>
            <button
              type="button"
              onClick={onExportPoster}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-black/15 bg-white px-2 text-xs font-bold text-[#0A0A0A] transition-all hover:border-[#0A0A0A] hover:bg-neutral-50 active:scale-[0.96] cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>战报海报</span>
            </button>
            <button
              type="button"
              onClick={onOpenSkins}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-black/15 bg-white px-2 text-xs font-bold text-[#0A0A0A] transition-all hover:border-[#0A0A0A] hover:bg-neutral-50 active:scale-[0.96] cursor-pointer whitespace-nowrap"
            >
              {skinsUnlocked ? (
                <Palette className="h-3.5 w-3.5" />
              ) : (
                <Target className="h-3.5 w-3.5" />
              )}
              <span>{skinsUnlocked ? '外观工坊' : '每日悬赏'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
