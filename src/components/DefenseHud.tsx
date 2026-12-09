import type { EngineHudSnapshot } from '../game/types';
import type { StatusDuration } from '../game/engine/TowerMechanics';

const compactLabels: Record<string, string> = {
  conveyor: '传送', slow: '慢放', invert: '反转', tilt: '倾斜', ricochet: '横冲', stasis: '停环', surge: '超频',
  timedShield: '限时盾', invulnerable: '免伤', slowMotion: '子弹', feverCooldown: '冷却', collapseGrace: '脱险',
  stun: '眩晕', cooling: '散热', sonar: '声呐', phrase: '换拍', comboBonus: '连击', mutatedRule: '法则',
  echo: '回声', spring: '弹射',
};

export function getDetailedStatuses(statuses: readonly StatusDuration[], compact: boolean) {
  return compact ? statuses.filter(status => !status.wholeRun) : statuses;
}

export function DefenseHud({ hud, visible, inPreview = false, compact = false }: {
  hud: EngineHudSnapshot; visible: boolean; inPreview?: boolean; compact?: boolean;
}) {
  if (!visible || !hud.statuses?.length) return null;
  const permanent = compact ? hud.statuses.filter(status => status.wholeRun) : [];
  const statuses = getDetailedStatuses(hud.statuses, compact);
  return (
    <div aria-label="对局状态" className={`pointer-events-none z-40 flex flex-wrap justify-end gap-1 ${inPreview
      ? 'absolute right-2 top-2' : 'fixed right-[max(10px,env(safe-area-inset-right))] top-[max(58px,calc(env(safe-area-inset-top)_+_48px))]'}
      ${compact ? 'max-w-[45vw] sm:max-w-48' : 'max-w-[calc(100%-24px)] sm:max-w-[28rem]'}`}>
      {statuses.map(({ id, name, mark, seconds, layers, hits, wholeRun, lasting, fraction }) => {
        const parts = [layers !== undefined ? `${layers} 层` : null,
          seconds !== undefined ? `${(Math.ceil(seconds * 10) / 10).toFixed(1)} 秒` : null,
          hits !== undefined ? `${hits} 次` : null, wholeRun ? '本局' : null, lasting].filter(Boolean);
        const value = parts.join(' · ');
        const sealed = id === 'timedGate' && fraction === 0;
        return <div key={id} role={fraction === undefined ? undefined : 'progressbar'} aria-label={name} title={name}
          aria-valuetext={value || undefined} aria-valuenow={fraction === undefined ? undefined : Math.round(Math.max(0, Math.min(1, fraction)) * 100)}
          className={`relative isolate flex min-h-6 items-center gap-1 overflow-hidden rounded-md border bg-[var(--surface)] px-1.5 text-[10px] shadow-sm ${sealed
            ? 'border-[var(--hazard)] font-black text-[var(--hazard)]'
            : id === 'fever' ? 'border-[var(--fg)] font-black text-[var(--fg)]' : 'border-[var(--hairline)] font-bold text-[var(--fg)]'}`}>
          {fraction !== undefined && <span aria-hidden="true" className="absolute inset-0 -z-10 origin-left bg-current opacity-15"
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, fraction))})` }} />}
          <span aria-hidden="true">{mark}</span><span>{compact ? compactLabels[id] ?? name : name}</span>
          {value && <span className="font-mono-num whitespace-nowrap">{value}</span>}
        </div>;
      })}
      {permanent.length > 0 && <span title={permanent.map(status => status.name).join('、')}
        className="flex min-h-6 items-center rounded-md border border-[var(--hairline)] bg-[var(--surface)] px-1.5 text-[10px] font-bold">
        <span aria-hidden="true">✚&nbsp;</span>{permanent.length} 项 · 本局
      </span>}
    </div>
  );
}
