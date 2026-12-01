import { Shield, ShieldHalf, Zap, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TIMED_SHIELD_SECONDS } from '../game/engine/ShieldRules';
import type { EngineHudSnapshot } from '../game/types';

interface StatusChipProps {
  name: string;
  active: boolean;
  Icon: LucideIcon;
  fraction?: number;
  valueText?: string;
  layers?: number;
}

function StatusChip({ name, active, Icon, fraction, valueText, layers }: StatusChipProps) {
  const [retained, setRetained] = useState(active);
  useEffect(() => {
    if (active) {
      setRetained(true);
    } else if (retained) {
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160;
      const timer = window.setTimeout(() => setRetained(false), duration);
      return () => window.clearTimeout(timer);
    }
  }, [active, retained]);
  if (!active && !retained) return null;
  const progress = fraction === undefined ? undefined : Math.max(0, Math.min(1, fraction));

  return (
    <div role={progress === undefined ? 'img' : 'progressbar'} aria-label={name} aria-hidden={active ? undefined : true}
      aria-valuenow={progress === undefined ? undefined : Math.round(progress * 100)} aria-valuetext={valueText}
      className={`relative flex h-7 items-center gap-1 overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-1.5 text-[var(--fg)] shadow-sm
        ${active ? 'motion-safe:animate-status-pop' : 'opacity-0 motion-safe:transition-opacity motion-safe:duration-150'}
        ${progress === undefined ? 'w-7' : layers === undefined ? 'w-11' : 'w-[4.25rem]'}`}>
      {progress !== undefined && (
        <span className="absolute inset-0 origin-left bg-[var(--fg)]/25 motion-safe:transition-transform motion-safe:duration-100 motion-safe:ease-linear"
          style={{ transform: `scaleX(${progress})` }} />
      )}
      <Icon size={14} strokeWidth={2.5} className="relative shrink-0" aria-hidden="true" />
      {layers !== undefined && <span className="font-mono-num relative text-[11px] font-extrabold leading-none whitespace-nowrap" aria-hidden="true">
        {layers} 层
      </span>}
    </div>
  );
}

export function DefenseHud({ hud, visible }: { hud: EngineHudSnapshot; visible: boolean }) {
  return (
    <div className="pointer-events-none fixed right-[max(12px,env(safe-area-inset-right))] top-[max(63px,calc(env(safe-area-inset-top)_+_50px))] z-40 flex gap-1.5">
      <StatusChip name="护盾" Icon={Shield} active={visible && hud.shieldCharges > 0} />
      <StatusChip name="护盾" Icon={Shield} active={visible && hud.shieldCharges > 1} />
      <StatusChip name="反色狂热" Icon={Zap} active={visible && hud.isOverdrive}
        fraction={hud.overdriveDuration > 0 && hud.overdriveLayerLimit > 0
          ? Math.min(hud.overdriveTimer / hud.overdriveDuration, hud.overdriveLayersRemaining / hud.overdriveLayerLimit) : 0} layers={hud.overdriveLayersRemaining}
        valueText={`剩余 ${hud.overdriveLayersRemaining} 层，${hud.overdriveTimer.toFixed(1)} 秒`} />
      <StatusChip name="限时护盾" Icon={ShieldHalf} active={visible && hud.timedShieldRemaining > 0}
        fraction={hud.timedShieldRemaining / TIMED_SHIELD_SECONDS} valueText={`剩余 ${hud.timedShieldRemaining.toFixed(1)} 秒`} />
    </div>
  );
}
