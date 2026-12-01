import { Zap } from 'lucide-react';
import { RUN_PERKS } from '../game/config';
import { TUTORIAL_GATE_INDEX } from '../game/engine/TutorialRules';
import { TOWER_EVENTS } from '../game/engine/TowerEvents';
import type { EngineHudSnapshot } from '../game/types';
import { SettingsToggle } from './SettingsToggle';
import { TowerEventBanner } from './TowerEventBanner';

interface TutorialOverlayProps {
  hud: EngineHudSnapshot;
  towerEventsEnabled: boolean;
  onToggleTowerEvents: () => void;
  onShowPerformancePrompt: () => void;
  onStartWarmup: (enablePerformanceMode: boolean) => void;
  onOpenThemes: () => void;
  onSkip: () => void;
}

const STEPS = [
  ['TAP_SMASH', 'HOLD_SMASH'],
  ['RELEASE_DODGE'],
  ['PERK_LAYER'],
  ['TOWER_EVENT', 'EVENT_COMPLETE'],
  ['SUPPLY', 'FEVER'],
  ['PERFORMANCE'],
] as const;
const HEADER_BUTTON = 'flex min-h-10 cursor-pointer items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-sm font-bold whitespace-nowrap hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] sm:px-3.5';
const TITLE = 'text-[clamp(18px,5vw,24px)] leading-snug font-black';
const STEP_BUTTON = 'pointer-events-auto min-h-11 w-full cursor-pointer rounded-xl border px-3 text-sm font-black sm:text-base';

export function TutorialOverlay({
  hud,
  towerEventsEnabled,
  onToggleTowerEvents,
  onShowPerformancePrompt,
  onStartWarmup,
  onOpenThemes,
  onSkip,
}: TutorialOverlayProps) {
  const { tutorialStep: step, tutorialGate, depth, isHolding, activePerkChoices,
    activePerks, focusedPerkIndex, perkChargeProgress, towerEvent } = hud;
  if (step === 'OFF') return null;

  const stepIndex = STEPS.findIndex((group) => group.some((id) => id === step));
  const progressPct = Math.min(depth / TUTORIAL_GATE_INDEX * 100, 100);
  const equippedPerk = RUN_PERKS.find(({ id }) => id === activePerks.at(-1));
  const gateTitle = tutorialGate === 'safe' ? '安全区对准了，轻点破层'
    : tutorialGate === 'turning' ? '等安全区转到球下方'
    : '看到斜纹，马上松手';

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
          {STEPS.map(([id], index) => {
            const width = index > stepIndex ? 0 : index === 0 ? progressPct : 100;
            return (
              <span key={id} className="h-1.5 overflow-hidden rounded-full bg-[var(--hairline)]">
                <span className="block h-full rounded-full bg-[var(--fg)] motion-safe:transition-[width]" style={{ width: `${width}%` }} />
              </span>
            );
          })}
        </div>

        {step === 'TAP_SMASH' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>轻点一下，只破一层</h2>
            <p className="text-base font-bold">点一下画面，马上松手</p>
          </>
        )}

        {step === 'HOLD_SMASH' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>{isHolding ? '继续按住，连续破层' : '按住画面，连续破层'}</h2>
            <p className="text-base font-bold">按住穿过前方 {TUTORIAL_GATE_INDEX - 1} 层安全块</p>
            <p className="font-mono-num text-sm font-bold">{depth - 1} / {TUTORIAL_GATE_INDEX - 1} 层</p>
          </>
        )}

        {step === 'RELEASE_DODGE' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>{gateTitle}</h2>
            <p className="text-base font-bold">{tutorialGate === 'release' ? '球会回弹，斜纹会转开' : '看球正下方的落点'}</p>
          </>
        )}

        {step === 'PERK_LAYER' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>强化层 · 三选一</h2>
            <p className="text-base font-bold">看准球下方的编号，按住画面砸穿</p>
            <div className="grid grid-cols-3 gap-1.5">
              {activePerkChoices.map((perk, index) => (
                <div key={perk.id}
                  className={`relative isolate flex min-h-12 min-w-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--hairline)] px-1 py-1 text-sm font-black ${focusedPerkIndex === index ? 'bg-[var(--inv-bg)] text-[var(--inv-fg)]' : 'bg-[var(--surface-subtle)]'}`}>
                  <span className="font-mono-num">{index + 1}</span>
                  <span>{perk.name}</span>
                  {focusedPerkIndex === index && perkChargeProgress > 0 && (
                    <span className="absolute inset-y-0 left-0 -z-10 bg-current/20" style={{ width: `${perkChargeProgress * 100}%` }} />
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {step === 'TOWER_EVENT' && (
          <>
            <h2 id="tutorial-step-title" className="text-base font-bold">
              {equippedPerk ? `已获得强化 · ${equippedPerk.name}` : '意外事件'}
            </h2>
            {towerEvent && <TowerEventBanner key={towerEvent.sequence} notice={towerEvent} />}
          </>
        )}

        {step === 'EVENT_COMPLETE' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>连锁击碎 {TOWER_EVENTS.domino.layers} 层</h2>
            <SettingsToggle label="启用意外事件" icon={<Zap size={16} />} checked={towerEventsEnabled}
              onToggle={onToggleTowerEvents} className="pointer-events-auto text-sm!" />
            <button type="button" onClick={onShowPerformancePrompt}
              className={`${STEP_BUTTON} border-[var(--inv-bg)] bg-[var(--inv-bg)] text-[var(--inv-fg)]`}>
              继续
            </button>
          </>
        )}

        {step === 'SUPPLY' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>{hud.shieldCharges > 0 ? '护盾到手，再点下潜' : '轻点护盾块，拿到护盾'}</h2>
            <p className="text-base font-bold">第一下拿盾，第二下破层。每枚盾挡一次致命撞击。</p>
          </>
        )}

        {step === 'FEVER' && (
          <>
            <h2 id="tutorial-step-title" className={TITLE}>{hud.isOverdrive ? '狂热开启，穿过斜纹' : '按住连破，充满狂热'}</h2>
            <p className="text-base font-bold">{hud.isOverdrive ? '斜纹和铁甲都能穿，基础层分由 10 升到 18。' : '充满自动触发。右上角显示还能贯穿几层、剩多少时间。'}</p>
            {!hud.isOverdrive && <progress className="h-2 w-24 accent-[var(--fg)]" aria-label="狂热充能" value={hud.overdriveCharge} max={1} />}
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
