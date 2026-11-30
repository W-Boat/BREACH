import {
  Eye,
  HelpCircle,
  LayoutGrid,
  Maximize2,
  Monitor,
  Moon,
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
import type { HapticMode, HudBuffLayout, PerkClaimMode } from '../game/types';
import { DrawerShell } from './DrawerShell';

interface SettingsDrawerProps {
  muted: boolean;
  hapticMode: HapticMode;
  towerLength: number;
  towerWidth: number;
  perkClaimMode: PerkClaimMode;
  hudBuffLayout: HudBuffLayout;
  softMode: boolean;
  autoNightTheme: boolean;
  osDarkMode: boolean;
  embedded?: boolean;
  onToggleMute: () => void;
  onChangeHaptic: (mode: HapticMode) => void;
  onChangeTowerLength: (val: number) => void;
  onChangeTowerWidth: (val: number) => void;
  onChangePerkClaimMode: (mode: PerkClaimMode) => void;
  onChangeHudBuffLayout: (layout: HudBuffLayout) => void;
  onToggleSoftMode: (enabled: boolean) => void;
  onToggleAutoNightTheme: (enabled: boolean) => void;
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

  const isLandscape = simW > simH * 1.15;
  const surfaceY = getSurfaceScreenY(simH, simW, towerLength);
  const towerW = getTowerWidth(simW, simH, towerWidth);

  const surfacePct = (surfaceY / simH) * 100;
  const widthPct = Math.min(92, (towerW / simW) * 100);
  const visibleLayers = Math.max(2, Math.ceil((simH - surfaceY) / PHYSICS.SLAB_PITCH));
  const slabHeightPct = (PHYSICS.SLAB_HEIGHT / simH) * 100;
  const slabGapPct = ((PHYSICS.SLAB_PITCH - PHYSICS.SLAB_HEIGHT) / simH) * 100;
  const orbSizePct = Math.max(4, Math.min(8.5, ((PHYSICS.ORB_RADIUS * 2) / simH) * 100));

  // 控制预览框高度，同时完整保留横屏 / 竖屏真实长宽比
  const aspectRatio = Math.max(0.46, Math.min(2.05, simW / simH));

  return (
    <div className="mt-3 rounded-2xl border border-black/10 bg-white p-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="font-mono-num text-[11px] font-bold text-neutral-600">
          实时预览 · 可见约 <strong className="text-[#0A0A0A]">{visibleLayers}</strong> 层
        </span>

        <div className="inline-flex items-center rounded-lg border border-black/10 bg-neutral-50 p-0.5 text-[10px] font-bold">
          {(
            [
              { id: 'auto', label: '当前', icon: null },
              { id: 'portrait', label: '竖屏', icon: Smartphone },
              { id: 'landscape', label: '横屏', icon: Monitor },
            ] as const
          ).map((item) => {
            const active = orientation === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setOrientation(item.id)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0A0A0A] text-white'
                    : 'text-neutral-500 hover:text-[#0A0A0A]'
                }`}
              >
                {Icon && <Icon className="h-2.5 w-2.5" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1:1 真实屏幕比例微型视口 */}
      <div className="flex h-[176px] w-full items-center justify-center rounded-xl bg-neutral-100/80 p-2.5">
        <div
          className="relative h-full max-w-full overflow-hidden rounded-xl border border-black/20 bg-white shadow-[0_6px_18px_rgba(10,10,10,0.08)] transition-[aspect-ratio] duration-300"
          style={{ aspectRatio: `${aspectRatio}` }}
        >
          {/* 模拟顶部极简状态栏 */}
          <div className="pointer-events-none absolute inset-x-2 top-1.5 flex items-center justify-between opacity-35">
            <span className="h-2 w-10 rounded-full bg-[#0A0A0A]" />
            <span className="h-2 w-5 rounded-full bg-[#0A0A0A]" />
          </div>

          {/* 模拟底部纯图标 Dock 占位线 */}
          <div className="pointer-events-none absolute inset-x-0 bottom-1.5 z-20 flex justify-center opacity-25">
            <span className="h-2 w-14 rounded-full bg-[#0A0A0A]" />
          </div>

          {/* 落点高度参考虚线 */}
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-black/18 transition-[top] duration-150"
            style={{ top: `${surfacePct}%` }}
          />

          {/* 顶部弹跳小球 */}
          <div
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-[#0A0A0A] shadow-[0_3px_8px_rgba(0,0,0,0.22)] transition-[top] duration-150"
            style={{
              height: `${orbSizePct}%`,
              aspectRatio: '1 / 1',
              top: `calc(${surfacePct}% - ${orbSizePct * 1.45}%)`,
            }}
          />

          {/* 真实比例塔身层叠预览 */}
          <div
            className="pointer-events-none absolute bottom-0 left-1/2 flex -translate-x-1/2 flex-col transition-[top,width] duration-150"
            style={{
              top: `${surfacePct}%`,
              width: `${widthPct}%`,
              gap: `${slabGapPct}%`,
            }}
          >
            {Array.from({ length: Math.min(34, visibleLayers + 1) }, (_, idx) => {
              const hazardRight = idx % 3 === 1;
              const hazardBoth = idx % 4 === 2;
              return (
                <div
                  key={idx}
                  className="relative w-full shrink-0 overflow-hidden rounded-[2px] border border-[#0A0A0A] bg-[#0A0A0A]"
                  style={{
                    height: `${Math.max(4, (slabHeightPct / (100 - surfacePct)) * 100)}%`,
                  }}
                >
                  {hazardBoth ? (
                    <>
                      <span className="editor-hatch-fill absolute inset-y-0 left-0 w-[26%] border-r border-[#0A0A0A] bg-white" />
                      <span className="editor-hatch-fill absolute inset-y-0 right-0 w-[24%] border-l border-[#0A0A0A] bg-white" />
                    </>
                  ) : hazardRight ? (
                    <span className="editor-hatch-fill absolute inset-y-0 right-0 w-[34%] border-l border-[#0A0A0A] bg-white" />
                  ) : (
                    <span className="editor-hatch-fill absolute inset-y-0 left-0 w-[28%] border-r border-[#0A0A0A] bg-white" />
                  )}
                </div>
              );
            })}
          </div>

          {/* 角落尺寸标尺 */}
          <div className="pointer-events-none absolute right-1.5 bottom-1.5 z-20 rounded bg-white/90 px-1 py-0.5 font-mono-num text-[8px] font-bold text-neutral-600 shadow-xs">
            {isLandscape ? '横屏' : '竖屏'} · 宽 {Math.round(widthPct)}%
          </div>
        </div>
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
  softMode,
  autoNightTheme,
  osDarkMode,
  embedded = false,
  onToggleMute,
  onChangeHaptic,
  onChangeTowerLength,
  onChangeTowerWidth,
  onChangePerkClaimMode,
  onChangeHudBuffLayout,
  onToggleSoftMode,
  onToggleAutoNightTheme,
  onReplayTutorial,
  onClose,
}: SettingsDrawerProps) {
  return (
    <DrawerShell
      title="偏好设置"
      subtitle="护眼视觉、夜间皮肤、塔身比例与触感偏好"
      embedded={embedded}
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* 柔和护眼模式 + 夜间自动暗黑皮肤 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-black/12 bg-neutral-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#0A0A0A]" />
                <h3 className="text-sm font-extrabold text-[#0A0A0A]">柔和护眼模式</h3>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={softMode}
                onClick={() => onToggleSoftMode(!softMode)}
                className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${
                  softMode ? 'bg-[#2D4654]' : 'bg-black/15'
                }`}
              >
                <span
                  className={`block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    softMode ? 'translate-x-[22px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500">
              {softMode
                ? '已开启清爽低刺激配色与利落世界，并锁定花哨碎裂特效与强频闪'
                : '关闭高反差黑白刺激，切换清雾护眼色板并锁定高刺激特效'}
            </p>
          </div>

          <div className="rounded-2xl border border-black/12 bg-neutral-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-[#0A0A0A]" />
                <h3 className="text-sm font-extrabold text-[#0A0A0A]">夜间自动暗黑</h3>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoNightTheme}
                onClick={() => onToggleAutoNightTheme(!autoNightTheme)}
                className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${
                  autoNightTheme ? 'bg-[#0A0A0A]' : 'bg-black/15'
                }`}
              >
                <span
                  className={`block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    autoNightTheme ? 'translate-x-[22px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500">
              {autoNightTheme
                ? osDarkMode
                  ? '检测到系统处于夜间模式，已自动切入暗黑夜间皮肤'
                  : '当前系统为浅色模式，进入夜间模式时将自动切入夜间皮肤'
                : '已关闭自动跟随，始终保留外观工坊中手动选择的皮肤'}
            </p>
          </div>
        </div>

        {/* 塔身尺寸与横屏长度调节 + 实时预览 */}
        <div className="rounded-2xl border border-black/12 bg-neutral-50/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Maximize2 className="h-4 w-4 text-[#0A0A0A]" />
              <h3 className="text-sm font-extrabold text-[#0A0A0A]">塔身长度与横屏比例</h3>
            </div>
            {(towerLength !== DEFAULT_TOWER_LENGTH || towerWidth !== DEFAULT_TOWER_WIDTH) && (
              <button
                type="button"
                onClick={() => {
                  onChangeTowerLength(DEFAULT_TOWER_LENGTH);
                  onChangeTowerWidth(DEFAULT_TOWER_WIDTH);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-neutral-500 transition-colors hover:bg-black/5 hover:text-[#0A0A0A] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                恢复默认
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            已按移动端与 PC 屏比例优化默认宽长，拖动滑杆可直接在当前页 1:1 实时预览
          </p>

          {/* 当前页面内 1:1 实时塔身比例预览 */}
          <TowerLivePreview towerLength={towerLength} towerWidth={towerWidth} />

          <div className="mt-3.5 space-y-3" data-no-tab-swipe>
            {/* 纵向塔长 */}
            <div data-no-tab-swipe>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-bold text-[#0A0A0A]">纵向塔长（可见层数）</span>
                <span className="font-mono-num font-bold text-neutral-600">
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
                className="h-3 w-full touch-none cursor-pointer appearance-none rounded-full bg-black/12 accent-[#0A0A0A]"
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
                          ? 'bg-[#0A0A0A] text-white'
                          : 'border border-black/10 bg-white text-neutral-600 hover:border-black/35 hover:text-[#0A0A0A]'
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
                <span className="font-bold text-[#0A0A0A]">横向塔宽（移动端 / PC 自适应）</span>
                <span className="font-mono-num font-bold text-neutral-600">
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
                className="h-3 w-full touch-none cursor-pointer appearance-none rounded-full bg-black/12 accent-[#0A0A0A]"
              />
            </div>
          </div>
        </div>

        {/* 局内强化属性领取方式（手动自选 / 自动无感直穿） */}
        <div className="rounded-2xl border border-black/12 bg-neutral-50/70 p-4">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#0A0A0A]" />
            <h3 className="text-sm font-extrabold text-[#0A0A0A]">强化属性领取方式</h3>
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            {perkClaimMode === 'auto'
              ? '自动领取：连破经过强化层时直接砸穿并自动生效，零停顿彻底不打断进程'
              : '手动自选：抵达强化层时轻弹防误触，长按刺破 1 / 2 / 3 对应分区，全程不暂停'}
          </p>

          <div className="relative mt-3 grid grid-cols-2 rounded-xl border border-black/10 bg-white p-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-[#0A0A0A] shadow-[0_2px_8px_rgba(0,0,0,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                  onClick={() => onChangePerkClaimMode(opt.id)}
                  className={`relative z-10 h-9 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer ${
                    active ? 'text-white' : 'text-neutral-600 hover:text-[#0A0A0A]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 顶部状态与 Buff 显示方式（合并固定单行 +N 气泡 / 分离双栏） */}
        <div className="rounded-2xl border border-black/12 bg-neutral-50/70 p-4">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-[#0A0A0A]" />
            <h3 className="text-sm font-extrabold text-[#0A0A0A]">顶部 Buff 显示方式</h3>
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            {hudBuffLayout === 'merged'
              ? '合并固定：将动态状态与当前强化合并为顶部单行（显示最新 3 个 + 圆形 +N 气泡），不遮挡下方方形击中反馈'
              : '分离双栏：顶部固定栏显示最新 3 个强化 +N 气泡，下方居中独立展示圆形跳动状态胶囊'}
          </p>

          <div className="relative mt-3 grid grid-cols-2 rounded-xl border border-black/10 bg-white p-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-[#0A0A0A] shadow-[0_2px_8px_rgba(0,0,0,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                  onClick={() => onChangeHudBuffLayout(opt.id)}
                  className={`relative z-10 h-9 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer ${
                    active ? 'text-white' : 'text-neutral-600 hover:text-[#0A0A0A]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 震动反馈档位（支持强震动 + 一键实测 + 浏览器权限说明） */}
        <div className="rounded-2xl border border-black/12 bg-neutral-50/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#0A0A0A]" />
              <h3 className="text-sm font-extrabold text-[#0A0A0A]">触感震动强度</h3>
            </div>
            {hapticMode !== 'off' && (
              <button
                type="button"
                onClick={() => defaultPlatformBridge.vibrate('burst')}
                className="rounded-lg border border-black/15 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] active:scale-95 cursor-pointer"
              >
                测试震动
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            小球每次跳跃与每次破层均触发区分强度的触感震动反馈
          </p>

          {(() => {
            const cap = getHapticCapabilityInfo();
            if (cap.isInIframe) {
              return (
                <p className="mt-2 rounded-xl bg-black/[0.04] px-3 py-2 text-[11px] leading-relaxed text-neutral-600">
                  当前处于预览内嵌窗口，手机浏览器默认会拦截内嵌页震动；使用手机浏览器直接打开独立链接即可正常体验完整震动。
                </p>
              );
            }
            if (cap.isIOS && !cap.hasVibrateApi) {
              return (
                <p className="mt-2 rounded-xl bg-black/[0.04] px-3 py-2 text-[11px] leading-relaxed text-neutral-600">
                  iOS 浏览器不支持后台连续震动接口，已自动启用 iOS 17.4+ 触摸瞬时 Taptic 反馈（需确保系统「触感反馈」已开启）。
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
              <div className="relative mt-3 grid grid-cols-3 rounded-xl border border-black/10 bg-white p-1">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-[#0A0A0A] shadow-[0_2px_8px_rgba(0,0,0,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                      onClick={() => onChangeHaptic(opt.id)}
                      className={`relative z-10 h-9 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer ${
                        active ? 'text-white' : 'text-neutral-600 hover:text-[#0A0A0A]'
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
            onClick={onToggleMute}
            className="flex items-center justify-between rounded-2xl border border-black/12 bg-white p-4 text-left transition-colors hover:border-[#0A0A0A] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-[#0A0A0A]">
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </div>
              <div>
                <div className="text-sm font-extrabold">合成音效</div>
                <div className="text-xs text-neutral-500">
                  {muted ? '当前已静音' : '五声音阶连击音效开启'}
                </div>
              </div>
            </div>
            <span className="rounded-lg bg-[#0A0A0A] px-2.5 py-1 text-[11px] font-bold text-white">
              {muted ? '关' : '开'}
            </span>
          </button>

          <button
            type="button"
            onClick={onReplayTutorial}
            className="flex items-center justify-between rounded-2xl border border-black/12 bg-white p-4 text-left transition-colors hover:border-[#0A0A0A] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-[#0A0A0A]">
                <HelpCircle className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-extrabold">上手引导</div>
                <div className="text-xs text-neutral-500">重新体验 2 步交互教学</div>
              </div>
            </div>
            <span className="text-xs font-bold text-[#0A0A0A]">开始</span>
          </button>
        </div>

        {/* 极简版本信息底栏 */}
        <div className="flex items-center justify-between rounded-2xl border border-black/8 bg-neutral-50/70 px-4 py-2.5 text-xs">
          <span className="font-bold text-neutral-500">当前版本</span>
          <span className="font-mono-num rounded-md bg-black/[0.06] px-2 py-0.5 font-extrabold text-[#0A0A0A]">
            破层 {APP_VERSION}
          </span>
        </div>
      </div>
    </DrawerShell>
  );
}
