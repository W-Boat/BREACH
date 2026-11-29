import type { RunPerkDef } from '../game/types';

interface PerkSideLegendProps {
  choices: RunPerkDef[];
  focusedIndex: number;
  distance: number;
  chargeProgress: number;
}

/**
 * 局内非阻塞「破层强化」侧边说明卡（pointer-events-none，绝不打断游戏与按压操作）
 * - 桌面端悬浮在塔身右侧，移动端紧凑悬浮在屏幕底部下方（完全不遮挡小球与旋转三分区）
 * - 1 / 2 / 3 独立样式徽章与塔层板面一一对应，实时高亮当前正对球下的强化区，并显示长按刺破进度
 */
export function PerkSideLegend({
  choices,
  focusedIndex,
  distance,
  chargeProgress,
}: PerkSideLegendProps) {
  if (!choices || choices.length === 0) return null;

  const isOnSlab = distance === 0;

  return (
    <aside
      aria-live="polite"
      className="animate-dock-up pointer-events-none fixed inset-x-3 bottom-[max(16px,env(safe-area-inset-bottom))] z-20 flex flex-col items-center sm:inset-x-auto sm:top-1/2 sm:right-5 sm:bottom-auto sm:w-[236px] sm:-translate-y-1/2 sm:items-stretch"
    >
      {/* 顶部简洁提示头 */}
      <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--inv-bg)] px-3 py-1.5 text-[11px] font-bold text-[var(--inv-fg)] shadow-[0_8px_24px_rgba(0,0,0,0.16)]">
        <span>{isOnSlab ? '强化层就位 · 长按刺破所选分区' : `前方 ${distance} 层抵达强化层`}</span>
        {isOnSlab && focusedIndex >= 0 && (
          <span className="font-mono-num rounded bg-[var(--inv-fg)] px-1.5 py-0.5 text-[10px] font-black text-[var(--inv-bg)]">
            {focusedIndex + 1}
          </span>
        )}
      </div>

      {/* 1 / 2 / 3 对应强化说明卡（移动端三列横向排布，桌面端三行纵向排布） */}
      <div className="grid w-full max-w-[520px] grid-cols-3 gap-2 sm:grid-cols-1">
        {choices.map((perk, idx) => {
          const isFocused = isOnSlab && focusedIndex === idx;
          const chargingThis = isFocused && chargeProgress > 0.01;

          return (
            <div
              key={perk.id}
              className={`relative overflow-hidden rounded-2xl border p-2.5 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-3 ${
                isFocused
                  ? 'scale-[1.03] border-2 border-[var(--border)] bg-[var(--inv-bg)] text-[var(--inv-fg)] shadow-[0_12px_30px_rgba(0,0,0,0.24)]'
                  : 'border-[var(--hairline)] bg-[var(--surface)]/92 text-[var(--fg)] shadow-[0_6px_18px_rgba(10,10,10,0.06)] backdrop-blur-md'
              }`}
            >
              <div className="flex items-center gap-2">
                <PerkPatternSwatch index={idx} inverted={isFocused} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-black tracking-tight sm:text-[13px]">
                      {perk.name}
                    </span>
                    {perk.tier === 'rare' && (
                      <span
                        className={`shrink-0 rounded px-1 py-px text-[9px] font-black tracking-wider ${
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
                className={`mt-1.5 text-[10px] leading-snug sm:text-[11px] ${
                  isFocused ? 'opacity-85' : 'text-[var(--muted)]'
                }`}
              >
                {perk.desc}
              </p>

              {/* 长按刺破实时进度条 */}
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
        className={`font-mono-num relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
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
        className={`font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-xs font-black ${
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
      className={`font-mono-num relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border text-xs font-black ${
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
        className={`flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-black ${
          inverted ? 'bg-[var(--inv-fg)] text-[var(--inv-bg)]' : 'bg-[var(--fg)] text-[var(--bg)]'
        }`}
      >
        3
      </span>
    </span>
  );
}
