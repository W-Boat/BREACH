import {
  HelpCircle,
  LayoutGrid,
  Maximize2,
  Monitor,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { APP_VERSION, PHYSICS } from '../game/config';
import {
  DEFAULT_TOWER_LENGTH,
  DEFAULT_TOWER_WIDTH,
  getSurfaceScreenY,
  getTowerWidth,
} from '../game/engine/CanvasRenderer';
import {
  defaultPlatformBridge,
  getHapticCapabilityInfo,
} from '../game/services/PlatformBridge';
import type { HapticMode, HudBuffLayout, MenuLayout, PerkClaimMode } from '../game/types';
import { DrawerShell } from './DrawerShell';
import { SwitchIndicator } from './SwitchIndicator';
import { TowerSwatch } from './TowerSwatch';

interface SettingsDrawerProps {
  muted: boolean;
  hapticMode: HapticMode;
  towerLength: number;
  towerWidth: number;
  perkClaimMode: PerkClaimMode;
  hudBuffLayout: HudBuffLayout;
  menuLayout: MenuLayout;
  embedded?: boolean;
  onToggleMute: () => void;
  onChangeHaptic: (mode: HapticMode) => void;
  onChangeTowerLength: (val: number) => void;
  onChangeTowerWidth: (val: number) => void;
  onChangePerkClaimMode: (mode: PerkClaimMode) => void;
  onChangeHudBuffLayout: (layout: HudBuffLayout) => void;
  onChangeMenuLayout: (layout: MenuLayout) => void;
  onReplayTutorial: () => void;
  onClose: () => void;
}

type PreviewOrientation = 'auto' | 'portrait' | 'landscape';

function getLengthLabel(val: number): string {
  if (val < 28) return '紧凑';
  if (val < 54) return '适中';
  if (val < 84) return '修长';
  return '满屏';
}

function getWidthLabel(val: number): string {
  if (val < 25) return '纤细';
  if (val < 62) return '标准';
  if (val < 84) return '宽幅';
  return '巨柱';
}

/**
 * 实时塔身比例预览器：直接复用主画布几何算法，拖动滑杆时 1:1 即时反馈可见层数与横竖屏比例
 */
function TowerLivePreview({
  towerLength,
  towerWidth,
}: {
  towerLength: number;
  towerWidth: number;
}) {
  const [orientation, setOrientation] = useState<PreviewOrientation>('auto');
  const [viewport, setViewport] = useState(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 390,
    vh: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  useEffect(() => {
    const onResize = () => {
      setViewport({ vw: window.innerWidth, vh: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const simW =
    orientation === 'portrait'
      ? 390
      : orientation === 'landscape'
      ? 960
      : viewport.vw;
  const simH =
    orientation === 'portrait'
      ? 780
      : orientation === 'landscape'
      ? 540
      : viewport.vh;

  const surfaceY = getSurfaceScreenY(simH, simW, towerLength);
  const towerW = getTowerWidth(simW, simH, towerWidth);
  const visibleLayers = Math.max(2, Math.ceil((simH - surfaceY) / PHYSICS.SLAB_PITCH));
  const swatchWidth = Math.min(188, Math.max(68, (towerW / simW) * 230));

  return (
    <div className="mt-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-mono-num text-[11px] font-semibold text-[var(--muted)]">约 {visibleLayers} 层</span>
        <div className="flex rounded-lg bg-[var(--surface-subtle)] p-0.5" aria-label="塔身预览方向">
          {([
            ['auto', '当前', null],
            ['portrait', '竖屏', Smartphone],
            ['landscape', '横屏', Monitor],
          ] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={id === orientation} onClick={() => setOrientation(id)}
              className="flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold aria-pressed:bg-[var(--inv-bg)] aria-pressed:text-[var(--inv-fg)]">
              {Icon && <Icon size={11} aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative mt-1.5 h-[82px]" aria-label="塔身尺寸预览">
        <TowerSwatch className="absolute left-1/2 -translate-x-1/2 motion-safe:transition-[width,top] motion-safe:duration-150"
          style={{ width: swatchWidth, top: Math.round((surfaceY / simH) * 56) }} />
      </div>
    </div>
  );
}

/**
 * 极简圆角设置面板（集中管理塔身比例实时预览、音效、强震动反馈与交互引导重播）
 */
export function SettingsDrawer({
  muted,
  hapticMode,
  towerLength,
  towerWidth,
  perkClaimMode,
  hudBuffLayout,
  menuLayout,
  embedded = false,
  onToggleMute,
  onChangeHaptic,
  onChangeTowerLength,
  onChangeTowerWidth,
  onChangePerkClaimMode,
  onChangeHudBuffLayout,
  onChangeMenuLayout,
  onReplayTutorial,
  onClose,
}: SettingsDrawerProps) {
  return (
    <DrawerShell
      title="偏好设置"
      subtitle="塔身比例、声音与触感"
      embedded={embedded}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3">
          <h3 id="menu-layout-label" className="text-sm font-extrabold">界面布局</h3>
          <div role="group" aria-labelledby="menu-layout-label" className="flex shrink-0 rounded-lg bg-[var(--surface-subtle)] p-0.5">
            {([['arcade', '街机'], ['classic', '经典']] as const).map(([choice, label]) => (
              <button key={choice} type="button" aria-pressed={choice === menuLayout} onClick={() => onChangeMenuLayout(choice)}
                className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold aria-pressed:bg-[var(--inv-bg)] aria-pressed:text-[var(--inv-fg)]">
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 塔身尺寸与横屏长度调节 + 实时预览 */}
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Maximize2 className="h-4 w-4 text-[var(--fg)]" />
              <h3 className="text-sm font-extrabold text-[var(--fg)]">塔身长宽</h3>
            </div>
            {(towerLength !== DEFAULT_TOWER_LENGTH || towerWidth !== DEFAULT_TOWER_WIDTH) && (
              <button
                type="button"
                onClick={() => {
                  onChangeTowerLength(DEFAULT_TOWER_LENGTH);
                  onChangeTowerWidth(DEFAULT_TOWER_WIDTH);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                恢复默认
              </button>
            )}
          </div>
          <TowerLivePreview towerLength={towerLength} towerWidth={towerWidth} />

          <div className="mt-3.5 space-y-3" data-no-tab-swipe>
            {/* 纵向塔长 */}
            <div data-no-tab-swipe>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--fg)]">纵向塔长（可见层数）</span>
                <span className="font-mono-num font-bold text-[var(--muted)]">
                  {getLengthLabel(towerLength)} · {towerLength}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                aria-label="纵向塔长"
                value={towerLength}
                onChange={(e) => onChangeTowerLength(Number(e.target.value))}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                className="h-3 w-full touch-none cursor-pointer appearance-none rounded-full bg-[var(--surface-subtle)] accent-[var(--fg)]"
              />
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {[
                  { label: '紧凑', v: 15 },
                  { label: '适中', v: 42 },
                  { label: '修长', v: DEFAULT_TOWER_LENGTH },
                  { label: '满屏', v: 96 },
                ].map((preset) => {
                  const active = Math.abs(towerLength - preset.v) <= 8;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onChangeTowerLength(preset.v)}
                      className={`h-7 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--inv-bg)] text-[var(--inv-fg)]'
                          : 'border border-[var(--hairline)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--fg)]/45 hover:text-[var(--fg)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 横向塔宽 */}
            <div className="pt-1" data-no-tab-swipe>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--fg)]">横向塔宽（移动端 / PC 自适应）</span>
                <span className="font-mono-num font-bold text-[var(--muted)]">
                  {getWidthLabel(towerWidth)} · {towerWidth}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                aria-label="横向塔宽"
                value={towerWidth}
                onChange={(e) => onChangeTowerWidth(Number(e.target.value))}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                className="h-3 w-full touch-none cursor-pointer appearance-none rounded-full bg-[var(--surface-subtle)] accent-[var(--fg)]"
              />
            </div>
          </div>
        </div>

        {/* 局内强化属性领取方式（手动自选 / 自动无感直穿） */}
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-4">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--fg)]" />
            <h3 className="text-sm font-extrabold text-[var(--fg)]">强化属性领取方式</h3>
          </div>
          <div className="relative mt-3 grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-[var(--inv-bg)] shadow-[0_2px_8px_rgba(0,0,0,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: 'calc((100% - 8px) / 2)',
                transform: `translateX(${perkClaimMode === 'auto' ? 100 : 0}%)`,
              }}
            />
            {(
              [
                { id: 'manual', label: '手动自选' },
                { id: 'auto', label: '自动领取' },
              ] as const
            ).map((opt) => {
              const active = perkClaimMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangePerkClaimMode(opt.id)}
                  className={`relative z-10 h-9 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer ${
                    active ? 'text-[var(--inv-fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 顶部状态与 Buff 显示方式（合并固定单行 +N 气泡 / 分离双栏） */}
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-4">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-[var(--fg)]" />
            <h3 className="text-sm font-extrabold text-[var(--fg)]">顶部 Buff 显示方式</h3>
          </div>
          <div className="relative mt-3 grid grid-cols-2 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-[var(--inv-bg)] shadow-[0_2px_8px_rgba(0,0,0,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: 'calc((100% - 8px) / 2)',
                transform: `translateX(${hudBuffLayout === 'split' ? 100 : 0}%)`,
              }}
            />
            {(
              [
                { id: 'merged', label: '合并固定' },
                { id: 'split', label: '分离双栏' },
              ] as const
            ).map((opt) => {
              const active = hudBuffLayout === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeHudBuffLayout(opt.id)}
                  className={`relative z-10 h-9 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer ${
                    active ? 'text-[var(--inv-fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 震动反馈档位（支持强震动 + 一键实测 + 浏览器权限说明） */}
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[var(--fg)]" />
              <h3 className="text-sm font-extrabold text-[var(--fg)]">触感震动强度</h3>
            </div>
            {hapticMode !== 'off' && (
              <button
                type="button"
                onClick={() => defaultPlatformBridge.vibrate('burst')}
                className="rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--fg)] transition-colors hover:border-[var(--fg)] active:scale-95 cursor-pointer"
              >
                测试震动
              </button>
            )}
          </div>
          {(() => {
            const cap = getHapticCapabilityInfo();
            if (cap.isInIframe) {
              return (
                <p className="mt-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
                  内嵌预览可能拦截震动。
                </p>
              );
            }
            if (cap.isIOS && !cap.hasVibrateApi) {
              return (
                <p className="mt-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
                  iOS 触感需在系统设置中开启。
                </p>
              );
            }
            return null;
          })()}

          {(() => {
            const opts = [
              { id: 'off', label: '关闭' },
              { id: 'normal', label: '标准' },
              { id: 'strong', label: '强震动' },
            ] as const;
            const activeIdx = Math.max(
              0,
              opts.findIndex((o) => o.id === hapticMode)
            );
            return (
              <div className="relative mt-3 grid grid-cols-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-1">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-[var(--inv-bg)] shadow-[0_2px_8px_rgba(0,0,0,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: 'calc((100% - 8px) / 3)',
                    transform: `translateX(${activeIdx * 100}%)`,
                  }}
                />
                {opts.map((opt) => {
                  const active = hapticMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeHaptic(opt.id)}
                      className={`relative z-10 h-9 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer ${
                        active ? 'text-[var(--inv-fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* 音效与重看引导 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            role="switch"
            aria-checked={!muted}
            onClick={onToggleMute}
            className="flex items-center justify-between rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 text-left transition-colors hover:border-[var(--fg)] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--fg)]">
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </div>
              <span className="text-sm font-extrabold">合成音效</span>
            </div>
            <SwitchIndicator checked={!muted} />
          </button>

          <button
            type="button"
            onClick={onReplayTutorial}
            className="flex items-center justify-between rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4 text-left transition-colors hover:border-[var(--fg)] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--fg)]">
                <HelpCircle className="h-4 w-4" />
              </div>
              <span className="text-sm font-extrabold">上手引导</span>
            </div>
            <span className="text-xs font-bold text-[var(--fg)]">开始</span>
          </button>
        </div>

        {/* 极简版本信息底栏 */}
        <div className="flex items-center justify-between rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs">
          <span className="font-bold text-[var(--muted)]">当前版本</span>
          <span className="font-mono-num rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 font-extrabold text-[var(--fg)]">
            破层 {APP_VERSION}
          </span>
        </div>
      </div>
    </DrawerShell>
  );
}
