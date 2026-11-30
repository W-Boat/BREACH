import { ChevronUp, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getDifficultyProfile } from '../game/config';

export type RulerVisualState = 'expanded' | 'narrow' | 'hidden';

interface DifficultyRulerProps {
  value: number;
  visualState: RulerVisualState;
  isDarkTheme?: boolean;
  softMode?: boolean;
  onChangeState: (next: RulerVisualState) => void;
  onChange: (value: number) => void;
}

const TOTAL_TICKS = 40;
const TIER_BOUNDARIES = [20, 40, 65, 85];
const TIER_SNAPS: ReadonlyArray<{ tier: 1 | 2 | 3 | 4 | 5; label: string; snap: number }> = [
  { tier: 1, label: '畅爽', snap: 10 },
  { tier: 2, label: '简单', snap: 30 },
  { tier: 3, label: '进阶', snap: 52 },
  { tier: 4, label: '极难', snap: 75 },
  { tier: 5, label: '地狱', snap: 94 },
];
const EXPANDED_IDLE_MS = 3200;
const NARROW_IDLE_MS = 3200;

/** 为 5 档难度提供深浅背景皆高对比度且配色和谐的专属进度条强调色 */
function getTierAccentColor(
  tier: 1 | 2 | 3 | 4 | 5,
  isDark: boolean,
  softMode: boolean
): string {
  if (softMode) {
    const softDark: Record<1 | 2 | 3 | 4 | 5, string> = {
      1: '#5AB394',
      2: '#689EC4',
      3: '#D1A054',
      4: '#D48162',
      5: '#C9686B',
    };
    const softLight: Record<1 | 2 | 3 | 4 | 5, string> = {
      1: '#3B8F73',
      2: '#42769B',
      3: '#B47E2E',
      4: '#BF6747',
      5: '#B54E52',
    };
    return isDark ? softDark[tier] : softLight[tier];
  }
  if (isDark) {
    const darkColors: Record<1 | 2 | 3 | 4 | 5, string> = {
      1: '#34D399',
      2: '#60A5FA',
      3: '#F59E0B',
      4: '#FB7145',
      5: '#F43F5E',
    };
    return darkColors[tier];
  }
  const lightColors: Record<1 | 2 | 3 | 4 | 5, string> = {
    1: '#15803D',
    2: '#2563EB',
    3: '#D97706',
    4: '#EA580C',
    5: '#DC2626',
  };
  return lightColors[tier];
}

/**
 * 剪辑时间轴风格难度滑动条（5 档强感知分级 + 深浅/柔和主题自适应高对比配色）
 * - 黑色/深色背景下采用深炭抬升卡面与高对比度分档色进度条，杜绝纯白反色与文字不可见
 * - 清晰呈现 LV.1–LV.5 阶梯分区、5 格强度柱、转速/得分倍率参数与一键吸附档位
 */
export function DifficultyRuler({
  value,
  visualState,
  isDarkTheme = false,
  softMode = false,
  onChangeState,
  onChange,
}: DifficultyRulerProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const lastValueRef = useRef(value);
  const timerRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [timerKey, setTimerKey] = useState(0);
  const lastVisibleRef = useRef<'expanded' | 'narrow'>('expanded');

  if (visualState !== 'hidden') {
    lastVisibleRef.current = visualState;
  }

  const profile = getDifficultyProfile(value);
  const tierColor = getTierAccentColor(profile.tierIndex, isDarkTheme, softMode);

  useEffect(() => {
    lastValueRef.current = value;
  }, [value]);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (isDragging || visualState === 'hidden') return;

    setTimerKey((k) => k + 1);

    if (visualState === 'expanded') {
      timerRef.current = window.setTimeout(() => {
        if (!draggingRef.current) {
          onChangeState('narrow');
        }
      }, EXPANDED_IDLE_MS);
    } else if (visualState === 'narrow') {
      timerRef.current = window.setTimeout(() => {
        if (!draggingRef.current) {
          onChangeState('hidden');
        }
      }, NARROW_IDLE_MS);
    }

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [visualState, value, isDragging, onChangeState]);

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const next = Math.round(ratio * 100);
    if (next !== lastValueRef.current) {
      lastValueRef.current = next;
      onChange(next);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    draggingRef.current = true;
    setIsDragging(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(0, value - 5));
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(100, value + 5));
    }
  };

  const detailCue = `${profile.speedMult.toFixed(1)}×速 · 得分×${profile.scoreMult.toFixed(2)}`;

  const isExpanded = visualState === 'expanded';
  const isNarrow = visualState === 'narrow';
  const isHidden = visualState === 'hidden';
  const renderNarrow = isNarrow || (isHidden && lastVisibleRef.current === 'narrow');

  const panelShadow = isDarkTheme
    ? isNarrow
      ? 'shadow-[0_8px_24px_rgba(0,0,0,0.48)]'
      : 'shadow-[0_14px_36px_rgba(0,0,0,0.56)]'
    : isNarrow
    ? 'shadow-[0_6px_18px_rgba(10,10,10,0.08)]'
    : 'shadow-[0_10px_28px_rgba(10,10,10,0.1)]';

  return (
    <div
      aria-hidden={isHidden}
      onPointerDown={(e) => e.stopPropagation()}
      className={`relative mx-auto transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isHidden
          ? renderNarrow
            ? 'pointer-events-none mt-0 max-h-0 w-[228px] -translate-y-2 scale-95 opacity-0'
            : 'pointer-events-none mt-0 max-h-0 w-full max-w-[432px] -translate-y-2 scale-95 opacity-0'
          : isNarrow
          ? 'pointer-events-auto mt-2 max-h-[46px] w-[228px] translate-y-0 scale-100 opacity-100'
          : 'pointer-events-auto mt-2 max-h-[164px] w-full max-w-[432px] translate-y-0 scale-100 opacity-100'
      }`}
    >
      {/* 外层阴影与边框载体（自适应深/浅表面色，杜绝黑底纯白卡面） */}
      <div
        className={`relative border border-[var(--hairline)] bg-[var(--surface)] text-[var(--fg)] transition-[border-radius,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isHidden
            ? renderNarrow
              ? 'rounded-full shadow-none'
              : 'rounded-2xl shadow-none'
            : isNarrow
            ? `rounded-full ${panelShadow} hover:border-[var(--border)]`
            : `rounded-2xl ${panelShadow}`
        }`}
      >
        <div className="relative overflow-hidden rounded-[inherit]">
          {renderNarrow ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChangeState('expanded');
              }}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-[11px] transition-transform active:scale-[0.97] cursor-pointer"
            >
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--fg)] whitespace-nowrap">
                <SlidersHorizontal className="h-3 w-3 opacity-75" />
                <span className="font-mono-num" style={{ color: tierColor }}>
                  {profile.tierCode}
                </span>
                <span>{profile.shortLabel}</span>
              </span>

              {/* 5 格强度柱 */}
              <span className="flex items-end gap-[2px]" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((bar) => (
                  <span
                    key={bar}
                    className="w-[3px] rounded-[1px] transition-opacity"
                    style={{
                      height: `${5 + bar * 1.6}px`,
                      backgroundColor: bar <= profile.tierIndex ? tierColor : 'var(--fg)',
                      opacity: bar <= profile.tierIndex ? 0.96 : 0.18,
                    }}
                  />
                ))}
              </span>

              <span
                className="font-mono-num rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                style={{ backgroundColor: tierColor }}
              >
                {String(profile.value).padStart(3, '0')}
              </span>
            </button>
          ) : (
            <div className="px-3.5 py-2.5">
              {/* 顶行：档位代码 + 5 格强度指示 + 实时速度/得分倍率参数 + 收起 */}
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="font-mono-num shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black tracking-wider text-white"
                    style={{ backgroundColor: tierColor }}
                  >
                    {profile.tierCode}
                  </span>
                  <span className="font-extrabold tracking-[0.03em] text-[var(--fg)] whitespace-nowrap">
                    {profile.tierLabel}
                  </span>
                  <span className="flex shrink-0 items-end gap-[2px]" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((bar) => (
                      <span
                        key={bar}
                        className="w-[3px] rounded-[1px]"
                        style={{
                          height: `${5 + bar * 1.6}px`,
                          backgroundColor: bar <= profile.tierIndex ? tierColor : 'var(--fg)',
                          opacity: bar <= profile.tierIndex ? 0.96 : 0.18,
                        }}
                      />
                    ))}
                  </span>
                  <span className="truncate font-mono-num text-[10px] font-semibold text-[var(--muted)]">
                    {detailCue}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="font-mono-num text-[10px] font-bold text-[var(--muted)]">
                    {String(profile.value).padStart(3, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeState('hidden');
                    }}
                    aria-label="收起难度条"
                    className="flex h-5 w-5 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)] active:scale-90 cursor-pointer"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* 剪辑时间轴刻尺交互轨（内含 5 档明显分区竖线与高辨识分档进度配色） */}
              <div
                ref={trackRef}
                role="slider"
                tabIndex={isHidden ? -1 : 0}
                aria-label="调整游戏难度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={profile.value}
                aria-valuetext={`${profile.tierCode} ${profile.tierLabel} ${profile.value}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onKeyDown={handleKeyDown}
                className="relative h-8 w-full cursor-ew-resize touch-none select-none overflow-visible focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border)]"
              >
                <div className="absolute inset-x-0 top-2 bottom-0.5 overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--surface-subtle)]">
                  {/* 分档主题色实底柔和渐变填充，深浅背景都层次清晰 */}
                  <div
                    className={`absolute inset-y-0 left-0 ${
                      isDragging
                        ? ''
                        : 'transition-[width,background-color] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]'
                    }`}
                    style={{
                      width: `${profile.value}%`,
                      backgroundColor: tierColor,
                      opacity: isDarkTheme ? 0.28 : 0.2,
                    }}
                  />

                  {/* 顶部高饱和分档进度线 */}
                  <div
                    className={`absolute top-0 left-0 h-[3px] ${
                      isDragging
                        ? ''
                        : 'transition-[width,background-color] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]'
                    }`}
                    style={{
                      width: `${profile.value}%`,
                      backgroundColor: tierColor,
                    }}
                  />

                  {/* 5 档强视觉分界线（20% / 40% / 65% / 85%） */}
                  {TIER_BOUNDARIES.map((pct) => (
                    <span
                      key={pct}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-[1.5px]"
                      style={{
                        left: `${pct}%`,
                        backgroundColor: 'var(--fg)',
                        opacity: isDarkTheme ? 0.28 : 0.24,
                      }}
                    />
                  ))}

                  <div className="relative flex h-full w-full items-end justify-between px-[3px]">
                    {Array.from({ length: TOTAL_TICKS + 1 }, (_, i) => {
                      const isMajor = i % 10 === 0;
                      const isMid = i % 5 === 0 && !isMajor;
                      const pct = (i / TOTAL_TICKS) * 100;
                      const passed = pct <= profile.value;
                      return (
                        <span
                          key={i}
                          className="block w-px shrink-0 transition-opacity duration-150"
                          style={{
                            height: isMajor ? '72%' : isMid ? '48%' : '28%',
                            backgroundColor: passed ? tierColor : 'var(--fg)',
                            opacity: passed
                              ? isMajor
                                ? 0.98
                                : 0.72
                              : isMajor
                              ? 0.42
                              : 0.22,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Playhead 游标针 */}
                <div
                  className={`pointer-events-none absolute top-0 bottom-0 -translate-x-1/2 ${
                    isDragging
                      ? ''
                      : 'transition-[left] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]'
                  }`}
                  style={{ left: `${profile.value}%` }}
                >
                  <div
                    className={`mx-auto flex h-3 w-3.5 items-center justify-center rounded-t-[3px] rounded-b-[5px] shadow-[0_2px_8px_rgba(0,0,0,0.32)] transition-transform duration-150 ${
                      isDragging ? 'scale-125' : 'scale-100'
                    }`}
                    style={{ backgroundColor: tierColor }}
                  >
                    <span className="h-1 w-0.5 bg-white" />
                  </div>
                  <div
                    className="mx-auto h-[calc(100%-10px)] w-[2px]"
                    style={{ backgroundColor: tierColor }}
                  />
                </div>
              </div>

              {/* 底部 5 档阶梯吸附按钮（深浅背景下文字均清晰可读） */}
              <div className="mt-1.5 grid grid-cols-5 gap-1">
                {TIER_SNAPS.map((item) => {
                  const active = profile.tierIndex === item.tier;
                  const btnAccent = getTierAccentColor(item.tier, isDarkTheme, softMode);
                  return (
                    <button
                      key={item.tier}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onChange(item.snap);
                      }}
                      className={`cursor-pointer rounded-md py-1 text-[10px] font-bold transition-all active:scale-95 ${
                        active
                          ? 'text-white shadow-[0_2px_8px_rgba(0,0,0,0.22)]'
                          : 'border border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--fg)]/75 hover:text-[var(--fg)]'
                      }`}
                      style={active ? { backgroundColor: btnAccent } : undefined}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 底部自动收窄 / 自动隐藏极细倒计时进度条 */}
          {!isHidden && !isDragging && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--hairline)]/45">
              <div
                key={`${visualState}-${timerKey}`}
                className="h-full origin-left"
                style={{
                  backgroundColor: tierColor,
                  opacity: 0.65,
                  animation: `rulerCountdown ${
                    isExpanded ? EXPANDED_IDLE_MS : NARROW_IDLE_MS
                  }ms linear forwards`,
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
