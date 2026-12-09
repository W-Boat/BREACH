import {
  AlarmClock, ArrowDownToLine, AudioLines, CircleAlert, CircleDashed, Hourglass, Layers, Radar,
  RefreshCw, ShieldCheck, TimerReset, TrendingUp, Wind, type LucideIcon,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useState } from 'react';
import type { EngineHudSnapshot } from '../game/types';
import type { StatusDuration } from '../game/engine/TowerMechanics';
import { MECHANIC_ICON_PATHS, type MechanicIconId } from '../game/engine/MechanicIcons';
import { MechanicIcon } from './MechanicIcon';
import './defense-hud.css';

const INSPECT_MS = 2400;
const statusIcons: Partial<Record<string, LucideIcon>> = {
  feverCooldown: TimerReset, invulnerable: ShieldCheck, slowMotion: Hourglass, cooling: Wind, sonar: Radar,
  collapseGrace: ArrowDownToLine, stun: CircleDashed, mutatedRule: RefreshCw, phrase: AudioLines,
  comboBonus: TrendingUp, event: CircleAlert, timeRate: AlarmClock,
};

function SkillIcon({ status }: { status: StatusDuration }) {
  const vector = isSealed(status) ? 'sealedGate' : status.id === 'rotation' ? 'gear' : status.id;
  if (Object.hasOwn(MECHANIC_ICON_PATHS, vector)) {
    return <MechanicIcon id={vector as MechanicIconId} size={19}
      mirrored={(status.id === 'conveyor' || status.id === 'rotation') && status.direction === -1} />;
  }
  const Icon = statusIcons[status.id];
  return Icon ? <Icon size={19} strokeWidth={1.85} /> : <MechanicIcon id="supply" size={19} />;
}

export function getDetailedStatuses(statuses: readonly StatusDuration[], compact: boolean) {
  return compact ? statuses.filter(status => !status.wholeRun) : statuses;
}

function isSealed(status: StatusDuration) {
  return status.id === 'timedGate' && status.fraction === 0;
}

function statusKey(status: StatusDuration) {
  if (isSealed(status)) return 'timedGate:sealed';
  if (status.id === 'spring' && status.fraction !== undefined) return 'spring:ready';
  return status.id;
}

function remainingValue(status: StatusDuration, precise = false) {
  const { seconds, layers, hits, wholeRun } = status;
  const time = seconds === undefined ? null : precise
    ? `${(Math.ceil(Math.max(0, seconds) * 10) / 10).toFixed(1)} 秒`
    : `${Math.ceil(Math.max(0, seconds))}s`;
  const depth = layers === undefined ? null : `${layers} 层`;
  const uses = hits === undefined ? null : `${hits} 次`;
  return precise
    ? [time, depth, uses, wholeRun ? '本局' : null, status.lasting].filter(Boolean).join(' · ')
    : depth ?? time ?? uses ?? (wholeRun ? '本局' : isSealed(status) ? '封门' : '');
}

export function DefenseHud({ hud, visible, inPreview = false, compact = false, reduceMotion = false }: {
  hud: EngineHudSnapshot;
  visible: boolean;
  inPreview?: boolean;
  compact?: boolean;
  reduceMotion?: boolean;
}) {
  const [order, setOrder] = useState<string[]>([]);
  const [inspected, setInspected] = useState<{ key: string; latest?: string }>();
  const allStatuses = hud.statuses ?? [];
  const permanent = compact ? allStatuses.filter(status => status.wholeRun) : [];
  const statuses = getDetailedStatuses(allStatuses, compact);
  const byKey = new Map(statuses.map(status => [statusKey(status), status]));
  const signature = [...byKey.keys()].join(',');

  useLayoutEffect(() => {
    const incoming = signature ? signature.split(',') : [];
    const active = new Set(incoming);
    setOrder(previous => [
      ...previous.filter(key => active.has(key)),
      ...incoming.filter(key => !previous.includes(key)).reverse(),
    ]);
  }, [signature]);

  useEffect(() => {
    if (!inspected) return;
    const timer = window.setTimeout(() => setInspected(undefined), INSPECT_MS);
    return () => window.clearTimeout(timer);
  }, [inspected]);

  if (!visible || !allStatuses.length) return null;
  const ready = order.filter(key => byKey.has(key));
  const latest = ready.at(-1);
  const focusKey = inspected?.latest === latest && inspected && byKey.has(inspected.key) ? inspected.key : latest;
  const focused = focusKey ? byKey.get(focusKey) : undefined;
  const detail = focused && remainingValue(focused, true);

  return (
    <section aria-label="对局状态" className="skill-hud" data-preview={inPreview} data-compact={compact}
      data-special={!inPreview && !!hud.special} data-reduce-motion={reduceMotion}>
      <div className="skill-hud-rail">
        {permanent.length > 0 && (
          <div className="skill-hud-slot skill-hud-summary" title={permanent.map(status => status.name).join('、')}
            aria-label={`本局强化 ${permanent.length} 项`}>
            <span aria-hidden="true" className="skill-hud-mark"><Layers size={17} strokeWidth={1.85} /></span>
            <span className="skill-hud-count font-mono-num">{permanent.length} 项</span>
          </div>
        )}
        {ready.map(key => {
          const status = byKey.get(key)!;
          const value = remainingValue(status, true);
          const fraction = status.fraction === undefined ? undefined : Math.max(0, Math.min(1, status.fraction));
          return (
            <div key={status.id} className="skill-hud-slot" data-selected={key === focusKey} data-sealed={isSealed(status)}
              data-urgent={status.id === 'fever' || status.id === 'timedGate'} data-newest={key === latest}>
              <button type="button" className="skill-hud-skill" aria-label={status.name} aria-pressed={key === focusKey}
                aria-description={value || undefined} onPointerDown={event => event.preventDefault()}
                title={value ? `${status.name} · ${value}` : status.name}
                onClick={() => setInspected(key === latest ? undefined : { key, latest })}>
                <span aria-hidden="true" className="skill-hud-mark"><SkillIcon status={status} /></span>
                <span aria-hidden="true" className="skill-hud-count font-mono-num">{remainingValue(status)}</span>
              </button>
              {fraction !== undefined && <span className="skill-hud-meter" role="progressbar" aria-label={status.name}
                aria-valuetext={value || undefined} aria-valuenow={Math.round(fraction * 100)}>
                <span style={{ transform: `scaleX(${fraction})` }} />
              </span>}
            </div>
          );
        })}
      </div>
      {focused && (
        <div className="skill-hud-detail" key={focusKey} data-sealed={isSealed(focused)}>
          <span aria-hidden="true" className="skill-hud-detail-icon"><SkillIcon status={focused} /></span>
          <div className="skill-hud-details">
            <strong className="skill-hud-name">{focused.name}</strong>
            {detail && <span className="skill-hud-duration font-mono-num">{detail}</span>}
          </div>
        </div>
      )}
    </section>
  );
}
