import type { EngineHudSnapshot } from '../game/types';

export function DefenseHud({ hud, visible, inPreview = false }: { hud: EngineHudSnapshot; visible: boolean; inPreview?: boolean }) {
  if (!visible || !hud.statuses?.length) return null;
  return (
    <div aria-label="对局状态" className={`pointer-events-none z-40 flex max-w-[calc(100%-24px)] flex-wrap justify-end gap-1 ${inPreview
      ? 'absolute right-2 top-2' : 'fixed right-[max(10px,env(safe-area-inset-right))] top-[max(63px,calc(env(safe-area-inset-top)_+_50px))] sm:max-w-[28rem]'}`}>
      {hud.statuses.map(({ id, name, mark, seconds, layers, hits, wholeRun, lasting, fraction }) => {
        const parts = [layers !== undefined ? `${layers} 层` : null,
          seconds !== undefined ? `${(Math.ceil(seconds * 10) / 10).toFixed(1)} 秒` : null,
          hits !== undefined ? `${hits} 次` : null, wholeRun ? '本局' : null, lasting].filter(Boolean);
        const value = parts.join(' · ');
        return <div key={id} role={fraction === undefined ? undefined : 'progressbar'} aria-label={name}
          aria-valuetext={value || undefined} aria-valuenow={fraction === undefined ? undefined : Math.round(Math.max(0, Math.min(1, fraction)) * 100)}
          className={`relative isolate flex min-h-6 items-center gap-1 overflow-hidden rounded-md border border-[var(--hairline)] bg-[var(--surface)] px-1.5 text-[10px] text-[var(--fg)] shadow-sm ${id === 'fever' ? 'border-[var(--fg)] font-black' : 'font-bold'}`}>
          {fraction !== undefined && <span aria-hidden="true" className="absolute inset-0 -z-10 origin-left bg-current opacity-15"
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, fraction))})` }} />}
          <span aria-hidden="true">{mark}</span><span>{name}</span>
          {value && <span className="font-mono-num whitespace-nowrap">{value}</span>}
        </div>;
      })}
    </div>
  );
}
