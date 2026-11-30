import { Layers3, Shield, Timer, Zap } from 'lucide-react';
import { RUN_PERKS } from '../game/config';
import { TOWER_EVENTS } from '../game/engine/TowerEvents';
import type { PerkId, TutorialStep } from '../game/types';
import { SettingsToggle } from './SettingsToggle';

interface TutorialOverlayProps {
  step: TutorialStep;
  depth: number;
  score: number;
  combo: number;
  isHolding: boolean;
  towerEventsEnabled: boolean;
  onToggleTowerEvents: () => void;
  onChoosePerk: (perk: PerkId) => void;
  onShowPerformancePrompt: () => void;
  onStartWarmup: (enablePerformanceMode: boolean) => void;
  onOpenThemes: () => void;
  onSkip: () => void;
}

const TUTORIAL_RUNWAY_LAYERS = 12;
const STEPS = ['HOLD_SMASH', 'RELEASE_DODGE', 'PERK_LAYER', 'TOWER_EVENT', 'PERFORMANCE'] as const;
const TUTORIAL_PERKS = [
  { id: 'armor_breaker', icon: Layers3 },
  { id: 'edge_dancer', icon: Shield },
  { id: 'bullet_time', icon: Timer },
] as const;
const HEADER_BUTTON = 'flex min-h-10 cursor-pointer items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-sm font-bold whitespace-nowrap hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] sm:px-3.5';
const TITLE = 'text-[clamp(18px,5vw,24px)] leading-snug font-black';
const STEP_BUTTON = 'pointer-events-auto min-h-11 w-full cursor-pointer rounded-xl border px-3 text-sm font-black sm:text-base';

export function TutorialOverlay({
  step,
  depth,
  score,
  combo,
  isHolding,
  towerEventsEnabled,
  onToggleTowerEvents,
  onChoosePerk,
  onShowPerformancePrompt,
  onStartWarmup,
  onOpenThemes,
  onSkip,
}: TutorialOverlayProps) {
  if (step === 'OFF') return null;

  const stepIndex = STEPS.indexOf(step);
  const clampedDepth = Math.min(TUTORIAL_RUNWAY_LAYERS, depth);
  const progressPct = clampedDepth / TUTORIAL_RUNWAY_LAYERS * 100;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between gap-3 px-3 pt-[max(14px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="animate-status-pop flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-2.5 py-2 text-sm font-black backdrop-blur-md">
          <span>上手引导</span>
          <span className="font-mono-num" role="status">{stepIndex + 1}/{STEPS.length}</span>
        </div>

        <div className="pointer-events-auto ml-auto flex shrink-0 gap-1.5">
          <button type="button" onClick={onOpenThemes} className={HEADER_BUTTON}>主题</button>
          <button type="button" onClick={onSkip} className={HEADER_BUTTON}>跳过引导</button>
        </div>
      </div>

      <section key={step} aria-labelledby="tutorial-step-title"
        className="animate-dock-up mx-auto w-full max-w-[430px] space-y-3 rounded-3xl border border-[var(--hairline)] bg-[var(--surface)]/96 px-4 py-4 text-center shadow-[0_20px_56px_rgba(10,10,10,0.16)] backdrop-blur-md sm:px-5">
        <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
          {STEPS.map((id, index) => {
            const width = index > stepIndex ? 0 : index === stepIndex && step === 'HOLD_SMASH' ? progressPct : 100;
            return (
              <span key={id} className="h-1.5 overflow-hidden rounded-full bg-[var(--hairline)]">
                <span className="block h-full rounded-full bg-[var(--fg)] motion-safe:transition-[width]" style={{ width: `${width}%` }} />
              </span>
            );
          })}
        </div>

        {step === 'HOLD_SMASH' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>
              {isHolding ? '继续按住，连续破层' : '按住画面，砸穿安全块'}
            </h2>
            <p className="text-base font-bold">轻点破一层，按住连续破层</p>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-sm font-bold">
              <span><strong className="font-mono-num text-lg">{score}</strong> 分</span>
              {combo >= 2 && <span className="font-mono-num">连击 ×{combo}</span>}
              <span className="font-mono-num">{clampedDepth} / {TUTORIAL_RUNWAY_LAYERS} 层</span>
            </div>
          </>
        )}

        {step === 'RELEASE_DODGE' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>遇到斜纹，立刻松手</h2>
            <div className="mx-auto h-5 w-full max-w-52 rounded border border-[var(--hazard)]"
              aria-hidden="true"
              style={{ background: 'repeating-linear-gradient(-45deg, var(--hazard) 0 1px, var(--hazard-bg) 1px 5px)' }} />
            <p className="text-base font-bold">球回弹后，再找下一个开口</p>
          </>
        )}

        {step === 'PERK_LAYER' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>强化层 · 三选一</h2>
            <p className="text-base font-bold">实战长按选区，先点一项试试</p>
            <div className="pointer-events-auto grid grid-cols-3 gap-1.5" role="group" aria-label="挑一个强化试试">
              {TUTORIAL_PERKS.map(({ id, icon: Icon }, index) => (
                <button key={id} type="button" onClick={() => onChoosePerk(id)}
                  className="arcade-key flex min-h-[4.5rem] min-w-0 cursor-pointer flex-col items-center justify-center gap-1 border-[var(--hairline)] bg-[var(--surface-subtle)] px-1 py-2 text-sm font-black">
                  <span className="flex items-center gap-1.5"><Icon size={14} aria-hidden="true" /> {index + 1}</span>
                  {RUN_PERKS.find((perk) => perk.id === id)?.name}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 'TOWER_EVENT' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>意外事件</h2>
            <p className="text-base font-bold">连破时，留意底部的事件提示</p>
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-[var(--inv-bg)] px-3 py-2 text-sm font-bold text-[var(--inv-fg)]">
              <strong>{TOWER_EVENTS.domino.title}</strong><span>轻点连碎八层</span>
            </div>
            <SettingsToggle label="启用意外事件" icon={<Zap size={16} />} checked={towerEventsEnabled}
              onToggle={onToggleTowerEvents} className="pointer-events-auto text-sm!" />
            <button type="button" onClick={onShowPerformancePrompt}
              className={`${STEP_BUTTON} border-[var(--inv-bg)] bg-[var(--inv-bg)] text-[var(--inv-fg)]`}>
              继续
            </button>
          </>
        )}

        {step === 'PERFORMANCE' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>刚才玩起来卡顿吗？</h2>
            <p className="text-base font-bold">性能模式会简化部分画面，让破层更流畅</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => onStartWarmup(false)}
                className={`${STEP_BUTTON} border-[var(--inv-bg)] bg-[var(--inv-bg)] text-[var(--inv-fg)]`}>
                流畅，开始热身
              </button>
              <button type="button" onClick={() => onStartWarmup(true)}
                className={`${STEP_BUTTON} border-[var(--hairline)] bg-[var(--surface)] text-[var(--fg)]`}>
                卡顿，开启性能模式
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
