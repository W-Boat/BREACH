import { memo } from 'react';
import { AlarmClock, ArrowDownToLine, Box, BriefcaseBusiness, Coffee, EyeOff, Layers3, MessageSquareOff, Moon, PanelTopDashed, ShieldCheck, SignalLow, SwitchCamera, Zap } from 'lucide-react';
import type { TowerEventNotice } from '../game/types';

const ICONS = {
  autopilot: Coffee,
  silence: MessageSquareOff,
  thursday: Zap,
  overtime: BriefcaseBusiness,
  dayoff: ShieldCheck,
  sleepy: Moon,
  wall: PanelTopDashed,
  fragile: Box,
  reverse: SwitchCamera,
  drift: SignalLow,
  domino: Layers3,
  gravity: ArrowDownToLine,
  quantum: EyeOff,
  reminder: AlarmClock,
};

export const TowerEventBanner = memo(function TowerEventBanner({ notice }: { notice: TowerEventNotice }) {
  const Icon = ICONS[notice.id];
  return (
    <div role="status" className="tower-event-rise relative isolate w-full overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]/92 px-4 py-3 text-[var(--fg)] shadow-md">
      <span aria-hidden="true" className="tower-event-progress absolute inset-0 -z-10 origin-left"
        style={{ transform: `scaleX(${notice.progress})` }} />
      <Icon aria-hidden="true" strokeWidth={1.15}
        className="pointer-events-none absolute right-3 top-1/2 -z-10 size-[4.25rem] -translate-y-1/2 opacity-10" />
      <strong className="breach-serif block text-xl leading-tight">{notice.title}</strong>
      <p className="mt-1 text-base leading-snug font-semibold">{notice.cue}</p>
    </div>
  );
});
