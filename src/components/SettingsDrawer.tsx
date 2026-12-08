import {
  Award,
  Gauge,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  Maximize2,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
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
import type { HapticMode, HudBuffLayout, MenuLayout, PerkClaimMode, PlayerProfile } from '../game/types';
import { DrawerShell } from './DrawerShell';
import { SettingsToggle } from './SettingsToggle';
import { TowerSwatch } from './TowerSwatch';
import { isGameplayKey, keyLabel } from '../game/controls';

interface SettingsDrawerProps {
  muted: boolean;
  hapticMode: HapticMode;
  towerLength: number;
  towerWidth: number;
  perkClaimMode: PerkClaimMode;
  hudBuffLayout: HudBuffLayout;
  menuLayout: MenuLayout;
  gameplayKeys: string[];
  achievementMode: PlayerProfile['achievementMode'];
  towerEventsEnabled: boolean;
  onToggleTowerEvents: () => void;
  promptForRevive: boolean;
  onToggleRevivePrompt: () => void;
  performanceMode: boolean;
  onTogglePerformanceMode: () => void;
  onChangeKeys: (keys: string[]) => void;
  onChangeAchievementMode: (mode: PlayerProfile['achievementMode']) => void;
  onResetSettings: () => void;
  embedded?: boolean;
  onToggleMute: () => void;
  onChangeHaptic: (mode: HapticMode) => void;
  onChangeTowerLength: (val: number) => void;
  onChangeTowerWidth: (val: number) => void;
  onChangePerkClaimMode: (mode: PerkClaimMode) => void;
  onChangeHudBuffLayout: (layout: HudBuffLayout) => void;
  onChangeMenuLayout: (layout: MenuLayout) => void;
  onReplayTutorial: () => void;
  profile: PlayerProfile;
  onChooseGenius: (enabled: boolean) => void;
  onReplayGenius: () => void;
  onClose: () => void;
}

type PreviewOrientation = 'auto' | 'portrait' | 'landscape';

const CARD = 'space-y-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3';
const BUTTON = 'inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-xs font-bold hover:border-[var(--fg)]/45 focus-visible:outline-2 focus-visible:outline-offset-2';

type Option<T extends string> = readonly [value: T, label: string];

function SettingsSection({ title, icon, action, children }: {
  title: string;
  icon: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={CARD}>
      <div className="flex min-h-5 flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-extrabold">
          <span className="shrink-0" aria-hidden="true">{icon}</span>
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function SettingsSegments<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (option: T) => void;
}) {
  const selected = options.findIndex(([id]) => id === value);
  return (
    <div role="group" aria-label={label} className="relative grid rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {selected >= 0 && (
        <span aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-1 rounded-lg bg-[var(--inv-bg)] motion-safe:transition-transform motion-safe:duration-200"
          style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${selected * 100}%)` }} />
      )}
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className="relative z-10 min-h-9 cursor-pointer rounded-lg px-1 text-xs leading-tight font-bold text-[var(--fg)]/75 hover:text-[var(--fg)] focus-visible:z-20 focus-visible:outline-2 aria-pressed:text-[var(--inv-fg)]">
          {text}
        </button>
      ))}
    </div>
  );
}

function TowerSizeSlider({ label, value, hint, onChange }: {
  label: string;
  value: number;
  hint: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-1.5 text-xs font-bold" data-no-tab-swipe>
      <span className="flex items-center justify-between gap-2">
        {label}
        <span aria-hidden="true" className="font-mono-num text-[var(--muted)]">{hint} · {value}%</span>
      </span>
      <input type="range" min={0} max={100} step={1} aria-valuetext={`${hint} ${value}%`}
        value={value} onChange={(event) => onChange(Number(event.currentTarget.value))}
        onTouchStart={(event) => event.stopPropagation()}
        onTouchMove={(event) => event.stopPropagation()}
        onTouchEnd={(event) => event.stopPropagation()}
        style={{ '--range-fill': `${value}%` } as CSSProperties}
        className="settings-range h-6 w-full touch-none cursor-pointer rounded-lg focus-visible:outline-2" />
    </label>
  );
}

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
    <div className="rounded-xl border border-[var(--hairline)] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-num shrink-0 text-xs font-bold text-[var(--muted)]">约 {visibleLayers} 层</span>
        <div className="w-full max-w-48">
          <SettingsSegments label="塔身预览方向" options={[[ 'auto', '当前' ], [ 'portrait', '竖屏' ], [ 'landscape', '横屏' ]]}
            value={orientation} onChange={setOrientation} />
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
  gameplayKeys,
  achievementMode,
  towerEventsEnabled,
  onToggleTowerEvents,
  promptForRevive,
  onToggleRevivePrompt,
  performanceMode,
  onTogglePerformanceMode,
  onChangeKeys,
  onChangeAchievementMode,
  onResetSettings,
  embedded = false,
  onToggleMute,
  onChangeHaptic,
  onChangeTowerLength,
  onChangeTowerWidth,
  onChangePerkClaimMode,
  onChangeHudBuffLayout,
  onChangeMenuLayout,
  onReplayTutorial,
  profile, onChooseGenius, onReplayGenius,
  onClose,
}: SettingsDrawerProps) {
  const [capture, setCapture] = useState<number | null>(null);
  const [keyError, setKeyError] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [desktop, setDesktop] = useState(() => window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  useEffect(() => {
    const media = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setDesktop(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const haptic = getHapticCapabilityInfo();
  const presets = [['15', '紧凑'], ['42', '适中'], [String(DEFAULT_TOWER_LENGTH), '修长'], ['96', '满屏']] as const;
  const preset = presets.find(([value]) => Math.abs(towerLength - Number(value)) <= 8)?.[0] ?? null;
  const canResetTower = towerLength !== DEFAULT_TOWER_LENGTH || towerWidth !== DEFAULT_TOWER_WIDTH;

  return (
    <DrawerShell title="偏好设置" embedded={embedded} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <SettingsToggle label="合成音效" icon={muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            checked={!muted} onToggle={onToggleMute} />
          {profile.geniusEnabled && <SettingsToggle label="意外事件（Lv.6–7）" icon={<Zap size={16} />} checked={towerEventsEnabled} onToggle={onToggleTowerEvents} />}
          <SettingsToggle label="死亡时询问复活" icon={<RotateCcw size={16} />} checked={promptForRevive} onToggle={onToggleRevivePrompt} />
          <SettingsToggle label="性能模式" icon={<Gauge size={16} />} checked={performanceMode} onToggle={onTogglePerformanceMode} />
        </div>

        <SettingsSection title="界面布局" icon={<LayoutGrid size={16} />}>
          <SettingsSegments label="界面布局" options={[[ 'arcade', '街机' ], [ 'classic', '经典' ]]}
            value={menuLayout} onChange={onChangeMenuLayout} />
        </SettingsSection>

        <SettingsSection title="塔身长宽" icon={<Maximize2 size={16} />}
          action={canResetTower && (
            <button type="button" className={BUTTON} onClick={() => {
              onChangeTowerLength(DEFAULT_TOWER_LENGTH);
              onChangeTowerWidth(DEFAULT_TOWER_WIDTH);
            }}>
              <RotateCcw size={13} aria-hidden="true" /> 重置尺寸
            </button>
          )}>
          <TowerLivePreview towerLength={towerLength} towerWidth={towerWidth} />
          <TowerSizeSlider label="纵向塔长" value={towerLength} hint={getLengthLabel(towerLength)} onChange={onChangeTowerLength} />
          <SettingsSegments label="塔长预设" options={presets} value={preset} onChange={(value) => onChangeTowerLength(Number(value))} />
          <TowerSizeSlider label="横向塔宽" value={towerWidth} hint={getWidthLabel(towerWidth)} onChange={onChangeTowerWidth} />
        </SettingsSection>

        <SettingsSection title="玩法强度" icon={<Zap size={16} />}>
          {profile.geniusUnlocked ? <>
            <SettingsSegments label="玩法强度" options={[[ 'normal', '普通' ], [ 'genius', '天才' ]]}
              value={profile.geniusEnabled ? 'genius' : 'normal'} onChange={(value) => onChooseGenius(value === 'genius')} />
            <button type="button" onClick={onReplayGenius} className={BUTTON}>重练天才模式</button>
          </> : <p>天才模式 · {profile.geniusNormalRuns ?? 0}/5 局普通对局</p>}
        </SettingsSection>
        <a href="?debug=1" className="arcade-key inline-flex min-h-11 w-full items-center rounded-xl border border-[var(--hairline)] px-3 font-bold">调试工作台</a>
        {profile.geniusEnabled && <SettingsSection title="三选一强化领取" icon={<Zap size={16} />}>
          <SettingsSegments label="强化属性领取方式" options={[[ 'manual', '手动自选' ], [ 'auto', '自动领取' ]]}
            value={perkClaimMode} onChange={onChangePerkClaimMode} />
        </SettingsSection>}

        <SettingsSection title="顶部 Buff 显示方式" icon={<LayoutGrid size={16} />}>
          <SettingsSegments label="顶部 Buff 显示方式" options={[[ 'merged', '合并固定' ], [ 'split', '分离双栏' ]]}
            value={hudBuffLayout} onChange={onChangeHudBuffLayout} />
        </SettingsSection>

        <SettingsSection title="触感震动强度" icon={<Smartphone size={16} />}
          action={hapticMode !== 'off' && (
            <button type="button" className={BUTTON} onClick={() => defaultPlatformBridge.vibrate('burst')}>测试震动</button>
          )}>
          <SettingsSegments label="触感震动强度" options={[[ 'off', '关闭' ], [ 'normal', '标准' ], [ 'strong', '强震动' ]]}
            value={hapticMode} onChange={onChangeHaptic} />
          {haptic.isInIframe && <p className="text-xs text-[var(--muted)]">内嵌预览可能拦截震动。</p>}
          {!haptic.isInIframe && haptic.isIOS && !haptic.hasVibrateApi &&
            <p className="text-xs text-[var(--muted)]">iOS 触感需在系统设置中开启。</p>}
        </SettingsSection>

        {desktop && (
          <SettingsSection title="破层键位" icon={<Keyboard size={16} />}>
            <div className="grid grid-cols-4 gap-1.5">
              {gameplayKeys.map((code, index) => (
                <button key={index} type="button" aria-label={`修改键位 ${index + 1}，当前 ${keyLabel(code)}`}
                  aria-pressed={capture === index} onBlur={() => setCapture(null)}
                  onClick={() => { setCapture(index); setKeyError(false); }}
                  onKeyDown={(event) => {
                    if (capture !== index || event.code === 'Tab') return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (event.code === 'Escape') { setCapture(null); return; }
                    if (!isGameplayKey(event.code)) { setKeyError(true); return; }
                    const next = [...gameplayKeys];
                    const previousIndex = next.indexOf(event.code);
                    if (previousIndex >= 0) next[previousIndex] = code;
                    next[index] = event.code;
                    onChangeKeys(next);
                    setCapture(null);
                    setKeyError(false);
                  }}
                  className={`${BUTTON} !px-1 aria-pressed:bg-[var(--inv-bg)] aria-pressed:text-[var(--inv-fg)]`}>
                  {capture === index ? '按新键' : keyLabel(code)}
                </button>
              ))}
            </div>
            {keyError && <p role="status" className="text-xs text-[var(--muted)]">请选择字母、数字、方向键、空格或回车</p>}
          </SettingsSection>
        )}

        <SettingsSection title="成就触发" icon={<Award size={16} />}>
          <SettingsSegments label="成就触发" options={[[ 'standard', '标准' ], [ 'cheat', '作弊模式' ]]}
            value={achievementMode} onChange={onChangeAchievementMode} />
        </SettingsSection>

        <div className={CARD}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-extrabold"><HelpCircle size={16} aria-hidden="true" /> 上手引导</span>
            <button type="button" onClick={onReplayTutorial} className={BUTTON} aria-label="开始上手引导">开始</button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2.5">
            <span className="flex items-center gap-2 text-sm font-extrabold">
              <RotateCcw size={16} aria-hidden="true" />
              {confirmReset ? '恢复所有偏好设置？' : '恢复默认设置'}
            </span>
            <div className="flex gap-2">
              {confirmReset && <button type="button" onClick={() => setConfirmReset(false)} className={BUTTON}>取消</button>}
              <button type="button" onClick={() => {
                if (confirmReset) onResetSettings();
                setConfirmReset(!confirmReset);
              }} className={BUTTON}>
                {confirmReset ? '确认恢复' : '恢复默认'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-1 py-1 text-xs font-bold text-[var(--muted)]">
          <span>当前版本</span><span className="font-mono-num">破层 {APP_VERSION}</span>
        </div>
      </div>
    </DrawerShell>
  );
}
