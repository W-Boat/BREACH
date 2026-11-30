import type { TutorialStep } from '../game/types';

interface TutorialOverlayProps {
  step: TutorialStep;
  depth: number;
  score: number;
  combo: number;
  isHolding: boolean;
  onOpenThemes: () => void;
  onSkip: () => void;
}

const TUTORIAL_RUNWAY_LAYERS = 12;

export function TutorialOverlay({
  step,
  depth,
  score,
  combo,
  isHolding,
  onOpenThemes,
  onSkip,
}: TutorialOverlayProps) {
  if (step === 'OFF') return null;

  const isStep1 = step === 'HOLD_SMASH';
  const stepIndex = isStep1 ? 1 : 2;
  const clampedDepth = Math.min(TUTORIAL_RUNWAY_LAYERS, depth);
  const progressPct = isStep1
    ? Math.min(100, Math.round((clampedDepth / TUTORIAL_RUNWAY_LAYERS) * 100))
    : 100;
  const lockedGoal = Math.max(15, score);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(22px,env(safe-area-inset-bottom))] sm:p-5">
      {/* 顶行：引导进度标识 + 跳过 */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <div className="animate-status-pop flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/92 px-2.5 py-2 sm:px-3.5 shadow-[0_6px_20px_rgba(10,10,10,0.06)] backdrop-blur-md">
          <span className="text-base font-black tracking-[0.12em]">破层</span>
          <span className="h-3.5 w-px bg-[var(--hairline)]" aria-hidden="true" />
          <span className="font-mono-num text-xs font-bold text-[var(--muted)]">
            上手引导 · {stepIndex} / 2
          </span>
        </div>

        <div className="pointer-events-auto ml-auto flex shrink-0 gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={onOpenThemes}
            className="h-10 cursor-pointer rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-bold"
          >
            主题
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onSkip();
            }}
            className="pointer-events-auto h-10 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-4 text-xs font-bold tracking-[0.04em] text-[var(--fg)] shadow-[0_6px_18px_rgba(10,10,10,0.08)] transition-all hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] active:scale-[0.96] cursor-pointer whitespace-nowrap"
          >
            跳过引导
          </button>
        </div>
      </div>

      {/* 底部沉浸式两步交互卡片 */}
      <div
        key={step}
        className="animate-dock-up mx-auto w-full max-w-[430px] rounded-3xl border border-[var(--hairline)] bg-[var(--surface)]/96 px-5 py-4 text-center shadow-[0_20px_56px_rgba(10,10,10,0.16)] backdrop-blur-md sm:px-6 sm:py-5"
      >
        {/* 顶部双段步骤条 */}
        <div className="mb-3 grid grid-cols-2 gap-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--hairline)]">
            <div
              className="progress-bar-fill h-full rounded-full bg-[var(--fg)]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--hairline)]">
            <div
              className="progress-bar-fill h-full rounded-full bg-[var(--fg)]"
              style={{ width: isStep1 ? '0%' : '100%' }}
            />
          </div>
        </div>

        {isStep1 ? (
          <>
            {/* 实时按压反馈 + 得分目标锚定 */}
            <div className="flex items-center justify-center gap-2.5">
              <div className="relative flex h-6 w-6 shrink-0 items-center justify-center">
                {!isHolding && (
                  <span className="animate-tutorial-pulse absolute inset-0 rounded-full border-2 border-[var(--fg)]" />
                )}
                <span
                  className={`h-3 w-3 rounded-full transition-transform duration-150 ${
                    isHolding
                      ? 'scale-125 bg-[var(--fg)]'
                      : 'border-2 border-[var(--fg)] bg-transparent'
                  }`}
                />
              </div>
              <h2 className="whitespace-nowrap text-[clamp(13px,4.5vw,20px)] font-black tracking-tight text-[var(--fg)]">
                {isHolding ? '继续按住，连续破层' : '按住画面，砸穿安全块'}
              </h2>
            </div>

            {/* 核心目标提示语 */}
            <div className="mt-2.5 rounded-2xl border border-[var(--border)]/15 bg-[var(--inv-bg)] px-3.5 py-2 text-xs font-bold leading-relaxed text-[var(--inv-fg)] shadow-[0_6px_18px_rgba(10,10,10,0.12)]">
              轻点破一层，按住连续破层。
            </div>

            {/* 实时得分 & 连破层数进度 */}
            <div className="mt-3 flex items-center justify-between gap-1.5 whitespace-nowrap rounded-2xl bg-[var(--surface-subtle)] px-2.5 py-2.5 sm:gap-3 sm:px-3.5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] font-semibold text-[var(--muted)]">
                  当前已得
                </span>
                <span
                  key={score}
                  className="animate-score-pop font-mono-num inline-block text-xl font-black leading-none text-[var(--fg)]"
                >
                  {score}
                </span>
                <span className="text-[11px] font-bold text-[var(--muted)]">分</span>
              </div>

              <div className="flex items-center gap-1.5">
                {combo >= 2 && (
                  <span className="font-mono-num rounded-lg bg-[var(--inv-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--inv-fg)]">
                    连击 ×{combo}
                  </span>
                )}
                <span className="font-mono-num text-xs font-bold text-[var(--muted)]">
                  {clampedDepth} / {TUTORIAL_RUNWAY_LAYERS} 层
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="inline-flex items-center gap-2 rounded-full bg-[var(--inv-bg)] px-3.5 py-1 text-xs font-extrabold text-[var(--inv-fg)] shadow-[0_6px_16px_rgba(10,10,10,0.16)]">
              <span>当前热身得分</span>
              <span className="font-mono-num text-sm">{lockedGoal} 分</span>
            </div>

            <h2 className="mt-2.5 text-lg font-black tracking-tight text-[var(--fg)] sm:text-xl">
              遇到斜纹立刻松手！
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed font-medium text-[var(--muted)]">
              松手后，球会在斜纹上弹跳。继续热身，达到{' '}
              <strong className="font-mono-num text-[var(--fg)]">500 分</strong>{' '}
              会结束热身，记录你的目标分。
            </p>
          </>
        )}

        {/* 底部极简图例 */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-[var(--hairline)] pt-2.5 text-[11px] font-semibold text-[var(--fg)]">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-block h-3 w-5 rounded-[3px] border border-[var(--border)] bg-[var(--slab)]" />
            安全块可砸
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="inline-block h-3 w-5 rounded-[3px] border border-[var(--border)] bg-[var(--hazard-bg)]"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(-45deg, var(--hazard), var(--hazard) 1.5px, transparent 1.5px, transparent 5px)',
              }}
            />
            斜纹松手
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-flex h-3 w-5 items-center justify-center rounded-[3px] border border-[var(--border)] bg-[var(--fg)]">
              <span className="block h-1.5 w-1.5 rotate-45 bg-[var(--surface)]" />
            </span>
            星标高分
          </span>
        </div>
      </div>
    </div>
  );
}
