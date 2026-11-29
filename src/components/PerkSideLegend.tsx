import { Hand, Zap } from 'lucide-react';
import type { PerkClaimMode, RunPerkDef } from '../game/types';

interface PerkSideLegendProps {
  choices: RunPerkDef[];
  focusedIndex: number;
  distance: number;
  chargeProgress: number;
  claimMode: PerkClaimMode;
  onToggleClaimMode: () => void;
}

/**
 * 局内非阻塞「破层强化」侧边说明卡（卡片区 pointer-events-none，仅顶部小切换钮可点，绝不打断游戏进程）
 * - 支持局内随时一键切换「自动领取（直穿即得，彻底不断节奏）」与「手动自选（长按刺破 1/2/3 分区）」
 * - 移动端采用「首行：编号徽章 + 稀有标；次行：独占整宽完整技能名」布局，任何技能名均完整显示
 */
export function PerkSideLegend({
  choices,
  focusedIndex,
  distance,
  chargeProgress,
  claimMode,
  onToggleClaimMode,
}: PerkSideLegendProps) {
  if (!choices || choices.length === 0) return null;

  const isOnSlab = distance === 0;
  const isAuto = claimMode === 'auto';

  const statusText = isAuto
    ? isOnSlab
      ? '自动领取 · 直接砸穿即得'
      : `前方 ${distance} 层强化 · 自动直穿`
    : isOnSlab
    ? '强化层就位 · 长按刺破分区'
    : `前方 ${distance} 层抵达强化层`;

  return (
    <aside
      aria-live="polite"
      className="animate-dock-up pointer-events-none fixed inset-x-2.5 bottom-[max(14px,env(safe-area-inset-bottom))] z-20 flex flex-col items-center sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-[252px] sm:-translate-y-1/2 sm:items-stretch"
    >
      {/* 顶部简洁提示头 + 局内即时 自动/手动 切换胶囊 */}
      <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--inv-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--inv-fg)] shadow-[0_8px_24px_rgba(0,0,0,0.16)]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{statusText}</span>
          {isOnSlab && focusedIndex >= 0 && (
            <span className="font-mono-num shrink-0 rounded bg-[var(--inv-fg)] px-1.5 py-0.5 text-[10px] font-black text-[var(--inv-bg)]">
              {focusedIndex + 1}
            </span>
          )}
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleClaimMode();
          }}
          title={isAuto ? '当前自动领取，点击切换为手动自选' : '当前手动自选，点击切换为自动领取'}
          className="pointer-events-auto inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--inv-fg)]/16 px-2 py-0.5 text-[10px] font-extrabold text-[var(--inv-fg)] transition-colors hover:bg-[var(--inv-fg)]/28 active:scale-95 cursor-pointer whitespace-nowrap"
        >
          {isAuto ? <Zap className="h-3 w-3" /> : <Hand className="h-3 w-3" />}
          <span>{isAuto ? '自动' : '手动'}</span>
        </button>
      </div>

      {/* 1 / 2 / 3 对应强化说明卡（移动端三列横向排布，桌面端三行纵向排布） */}
      <div className="grid w-full max-w-[520px] grid-cols-3 gap-1.5 sm:grid-cols-1 sm:gap-2">
        {choices.map((perk, idx) => {
          const isFocused = isOnSlab && focusedIndex === idx;
          const chargingThis = !isAuto && isFocused && chargeProgress > 0.01;

          return (
            <div
              key={perk.id}
              className={`relative overflow-hidden rounded-2xl border px-2 py-2 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-3 ${
                isFocused
                  ? 'scale-[1.03] border-2 border-[var(--border)] bg-[var(--inv-bg)] text-[var(--inv-fg)] shadow-[0_12px_30px_rgba(0,0,0,0.24)]'
                  : 'border-[var(--hairline)] bg-[var(--surface)]/92 text-[var(--fg)] shadow-[0_6px_18px_rgba(10,10,10,0.06)] backdrop-blur-md'
              }`}
            >
              {/* 移动端：首行放 1/2/3 样式徽章与稀有标，次行独占整宽展示完整技能名；桌面端：横向排布 */}
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
                <div className="flex items-center justify-between gap-1 sm:contents">
                  <PerkPatternSwatch index={idx} inverted={isFocused} />
                  {perk.tier === 'rare' && (
                    <span
                      className={`shrink-0 rounded px-1.5 py-px text-[9px] font-black tracking-wider sm:hidden ${
                        isFocused
                          ? 'bg-[var(--inv-fg)] text-[var(--inv-bg)]'
                          : 'bg-[var(--fg)] text-[var(--bg)]'
                      }`}
                    >
                      稀有
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-black leading-tight tracking-tight whitespace-nowrap sm:text-[13px]">
                      {perk.name}
                    </span>
                    {perk.tier === 'rare' && (
                      <span
                        className={`hidden shrink-0 rounded px-1 py-px text-[9px] font-black tracking-wider sm:inline-block ${
                          isFocused
                            ? 'bg-[var(--inv-fg)] text-[var(--inv-bg)]'
                            : 'bg-[var(--fg)] text-[var(--bg)]'
                        }`}
                      >
                        稀有
                      </span>
                    )}
                  </div>
                  <div
                    className={`hidden text-[10px] font-semibold sm:block ${
                      isFocused ? 'opacity-70' : 'text-[var(--muted)]'
                    }`}
                  >
                    {perk.tag}
                  </div>
                </div>
              </div>

              <p
                className={`mt-1 text-[10px] leading-snug sm:mt-1.5 sm:text-[11px] ${
                  isFocused ? 'opacity-85' : 'text-[var(--muted)]'
                }`}
              >
                {perk.desc}
              </p>

              {/* 手动模式长按刺破实时进度条 */}
              {chargingThis && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-current/20">
                  <div
                    className="h-full rounded-full bg-current transition-[width] duration-75 ease-out"
                    style={{ width: `${Math.round(chargeProgress * 100)}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

/**
 * 与塔层板面 100% 视觉同源的 1 / 2 / 3 样式徽标：
 * - 1: 黑曜实心标
 * - 2: 双框留白标
 * - 3: 水平条纹圆徽标
 */
function PerkPatternSwatch({ index, inverted }: { index: number; inverted: boolean }) {
  if (index === 0) {
    return (
      <span
        className={`font-mono-num relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-black sm:h-7 sm:w-7 sm:rounded-lg sm:text-xs ${
          inverted
            ? 'border border-[var(--inv-fg)]/40 bg-[var(--inv-fg)] text-[var(--inv-bg)]'
            : 'bg-[var(--fg)] text-[var(--bg)]'
        }`}
      >
        1
      </span>
    );
  }

  if (index === 1) {
    return (
      <span
        className={`font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-[11px] font-black sm:h-7 sm:w-7 sm:rounded-lg sm:text-xs ${
          inverted
            ? 'border-[var(--inv-fg)] bg-transparent text-[var(--inv-fg)] shadow-[inset_0_0_0_2px_rgba(255,255,255,0.22)]'
            : 'border-[var(--fg)] bg-[var(--bg)] text-[var(--fg)] shadow-[inset_0_0_0_2px_rgba(10,10,10,0.14)]'
        }`}
      >
        2
      </span>
    );
  }

  return (
    <span
      className={`font-mono-num relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md border text-[11px] font-black sm:h-7 sm:w-7 sm:rounded-lg sm:text-xs ${
        inverted
          ? 'border-[var(--inv-fg)]/60 bg-transparent text-[var(--inv-bg)]'
          : 'border-[var(--fg)]/50 bg-[var(--bg)] text-[var(--bg)]'
      }`}
      style={{
        backgroundImage: inverted
          ? 'repeating-linear-gradient(0deg, currentColor 0px, currentColor 1.5px, transparent 1.5px, transparent 4px)'
          : 'repeating-linear-gradient(0deg, var(--fg) 0px, var(--fg) 1.5px, transparent 1.5px, transparent 4px)',
      }}
    >
      <span
        className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-black sm:h-4.5 sm:w-4.5 sm:text-[10px] ${
          inverted ? 'bg-[var(--inv-fg)] text-[var(--inv-bg)]' : 'bg-[var(--fg)] text-[var(--bg)]'
        }`}
      >
        3
      </span>
    </span>
  );
}
