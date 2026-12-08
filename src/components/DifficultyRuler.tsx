import { ChevronUp, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DifficultySignal } from './DifficultySignal';
import { getTierAccentColor } from './difficultyAppearance';
import { GENIUS_MAX, GENIUS_MIN, LEVEL_SIX, LEVEL_SEVEN } from '../game/engine/TowerMechanics';
import { getDifficultyProfile } from '../game/config';

export type RulerVisualState = 'expanded' | 'narrow' | 'hidden';

interface DifficultyRulerProps {
  value: number;
  genius?: boolean;
  visualState: Exclude<RulerVisualState, 'hidden'>;
  isDarkTheme?: boolean;
  softMode?: boolean;
  onChangeState: (next: RulerVisualState) => void;
  onChange: (value: number) => void;
}

const TOTAL_TICKS = 40;
const TIER_BOUNDARIES = [20, 40, 65, 85];
const TIER_SNAPS: ReadonlyArray<{ tier: 1 | 2 | 3 | 4 | 5 | 6 | 7; label: string; snap: number }> = [
  { tier: 1, label: '畅爽', snap: 10 },
  { tier: 2, label: '简单', snap: 30 },
  { tier: 3, label: '进阶', snap: 52 },
  { tier: 4, label: '极难', snap: 75 },
  { tier: 5, label: '地狱', snap: 94 },
  { tier: 6, label: 'LV.6', snap: 110 },
  { tier: 7, label: 'LV.7', snap: 132 },
];
const EXPANDED_IDLE_MS = 3200;
const NARROW_IDLE_MS = 3200;

/**
 * 剪辑时间轴风格难度滑动条（5 档强感知分级 + 深浅/柔和主题自适应高对比配色）
 * - 黑色/深色背景下采用深炭抬升卡面与高对比度分档色进度条，杜绝纯白反色与文字不可见
 * - 清晰呈现 LV.1–LV.5 阶梯分区、5 格强度柱、转速/得分倍率参数与一键吸附档位
 */
export function DifficultyRuler({
  value,
  genius = false,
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

  const profile = getDifficultyProfile(value);
  const minimum = genius ? GENIUS_MIN : 0;
  const maximum = genius ? GENIUS_MAX : 100;
  const percent = (level: number) => (level - minimum) / (maximum - minimum) * 100;
  const snaps = TIER_SNAPS.filter(({ snap }) => snap >= minimum && snap <= maximum);
  const boundaries = [...TIER_BOUNDARIES, LEVEL_SIX, LEVEL_SEVEN].filter(level => level > minimum && level < maximum);
  const tierColor = getTierAccentColor(profile.tierIndex, isDarkTheme, softMode);

  useEffect(() => {
    lastValueRef.current = value;
  }, [value]);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (isDragging) return;

    setTimerKey((k) => k + 1);

    if (visualState === 'expanded') {
      timerRef.current = window.setTimeout(() => {
        if (!draggingRef.current) {
          onChangeState('narrow');
        }
      }, EXPANDED_IDLE_MS);
    } else {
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
    const next = Math.round(minimum + ratio * (maximum - minimum));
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
      onChange(Math.max(minimum, value - 5));
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(maximum, value + 5));
    }
  };

  const detailCue = `${profile.speedMult.toFixed(1)}×速 · 得分×${profile.scoreMult.toFixed(2)}`;

  const isExpanded = visualState === 'expanded';
  const isNarrow = visualState === 'narrow';

  const panelShadow = isDarkTheme
    ? isNarrow
      ? 'shadow-[0_8px_24px_rgba(0,0,0,0.48)]'
      : 'shadow-[0_14px_36px_rgba(0,0,0,0.56)]'
    : isNarrow
    ? 'shadow-[0_6px_18px_rgba(10,10,10,0.08)]'
    : 'shadow-[0_10px_28px_rgba(10,10,10,0.1)]';

  return (
    <div
      role="region"
      aria-label="难度条"
      onPointerDown={(e) => e.stopPropagation()}
      className={`top-ready-popup pointer-events-auto relative mx-auto mt-2 w-full motion-safe:transition-[max-width,max-height] motion-safe:duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isNarrow ? 'max-h-[46px] max-w-[228px]' : 'max-h-[164px] max-w-[432px]'
      }`}
    >
      {/* 外层阴影与边框载体（自适应深/浅表面色，杜绝黑底纯白卡面） */}
      <div
        className={`relative max-h-[inherit] overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] text-[var(--fg)] motion-safe:transition-[box-shadow,border-color] motion-safe:duration-300 ${
          isNarrow ? `${panelShadow} hover:border-[var(--border)]` : panelShadow
        }`}
      >
        <div className="relative">
          {isNarrow ? (
            <button
              type="button"
              aria-label="展开难度条"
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
              <DifficultySignal tier={profile.tierIndex} color={tierColor} />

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
                  <DifficultySignal tier={profile.tierIndex} color={tierColor} />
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
                tabIndex={0}
                aria-label="调整游戏难度"
                aria-valuemin={minimum}
                aria-valuemax={maximum}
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
                      width: `${percent(profile.value)}%`,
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
                      width: `${percent(profile.value)}%`,
                      backgroundColor: tierColor,
                    }}
                  />

                  {/* 5 档强视觉分界线（20% / 40% / 65% / 85%） */}
                  {boundaries.map((pct) => (
                    <span
                      key={pct}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-[1.5px]"
                      style={{
                        left: `${percent(pct)}%`,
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
                      const passed = pct <= percent(profile.value);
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
                  style={{ left: `${percent(profile.value)}%` }}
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
              <div className="mt-1.5 grid grid-cols-5 gap-1" style={{ gridTemplateColumns: `repeat(${snaps.length}, minmax(0, 1fr))` }}>
                {snaps.map((item) => {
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
          {!isDragging && (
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
