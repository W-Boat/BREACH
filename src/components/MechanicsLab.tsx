import { useEffect, useRef, useState } from 'react';
import { AppWindow, Beaker, Layers, RotateCcw } from 'lucide-react';
import { DEFAULT_THEME, MODE_LIST, PHYSICS } from '../game/config';
import { SoundEngine } from '../game/audio/SoundEngine';
import { GameEngine, type MechanicSandbox } from '../game/engine/GameEngine';
import { TOWER_EVENTS, type TowerEventId } from '../game/engine/TowerEvents';
import { MECHANIC_IDS, STRUCTURE_FIXTURES, TOWER_MECHANICS } from '../game/engine/TowerMechanics';
import { LocalBackendAdapter } from '../game/services/BackendService';
import { ProgressionStore } from '../game/services/ProgressionStore';
import type { EngineHudSnapshot, GameMode, PlatformBridge } from '../game/types';
import { DefenseHud } from './DefenseHud';

const fixtures = [
  ...Object.entries(STRUCTURE_FIXTURES).map(([id, info]) => ({ id: id as keyof typeof STRUCTURE_FIXTURES, ...info })),
  ...MECHANIC_IDS.map(id => ({ id, name: TOWER_MECHANICS[id].name, mark: TOWER_MECHANICS[id].mark, cue: TOWER_MECHANICS[id].cue })),
  { id: 'shield', name: '护盾', mark: '◈', cue: '第一击取盾，第二击破层。' },
  { id: 'timedShield', name: '限时护盾', mark: '◷', cue: '第一击取盾，倒计时显示在 HUD。' },
  { id: 'supply', name: '强化补给', mark: '✚', cue: '砸穿即领取已经标明的强化。' },
  { id: 'choice', name: '三选一强化', mark: '123', cue: '选定编号，按住领取。' },
  { id: 'fever', name: '超神', mark: 'ϟ', cue: '下一击充满超神。HUD 同时显示剩余秒数和可穿层数。' },
  { id: 'armor', name: '护甲', mark: '2', cue: '第一击破甲，第二击贯穿。' },
  { id: 'star', name: '星标', mark: '◆', cue: '命中后加分并减速。' },
  { id: 'gate', name: '窄门', mark: '◇', cue: '对准缺口，砸中窄门得分。' },
  { id: 'gear', name: '转向齿轮', mark: '↻', cue: '砸中后改变旋向。' },
] as const;
const tuning = [
  { key: 'gravity', label: '重力', min: .15, max: 3, step: .05 },
  { key: 'rotation', label: '转速', min: 0, max: 3, step: .05 },
  { key: 'density', label: '机关密度', min: 0, max: 3, step: .05 },
  { key: 'durationScale', label: '持续时间倍率', min: .2, max: 3, step: .05 },
] as const;

export function MechanicsLab() {
  const [draft, setDraft] = useState<MechanicSandbox>({
    seed: 250107, mode: 'endless', difficulty: 25, gravity: 1, rotation: 1, density: 1, durationScale: 1,
  });
  const [hud, setHud] = useState<EngineHudSnapshot>();
  const [selected, setSelected] = useState<MechanicSandbox['fixture']>();
  const [eventFixture, setEventFixture] = useState<TowerEventId>();
  const [mode, setMode] = useState<'catalog' | 'parameters'>('catalog');
  const viewport = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const engine = useRef<GameEngine>(null);
  const selectedFixture = fixtures.find(({ id }) => id === selected);
  const defaultConfig = useRef(draft);

  useEffect(() => {
    if (!viewport.current || !surface.current) return;
    const memory = new Map<string, string>();
    const platform: PlatformBridge = {
      getStorage: key => memory.get(key) ?? null, setStorage: (key, value) => { memory.set(key, value); },
      getHapticMode: () => 'off', setHapticMode() {}, vibrate() {},
      async copyText() { return false; }, async shareText() { return false; },
    };
    const store = new ProgressionStore(platform, new LocalBackendAdapter());
    const canvas = surface.current;
    const host = viewport.current;
    const game = new GameEngine(canvas, new SoundEngine(platform), platform, store, {
      onHudChange: setHud, onRunFinished: () => {}, onReviveOffer: () => game.declineReviveOffer(),
      onOverdriveChange: () => {}, onTutorialComplete: () => {},
    }, host);
    game.startSandbox(defaultConfig.current);
    game.startLoop();
    engine.current = game;
    const resize = new ResizeObserver(() => game.resize());
    resize.observe(host);
    return () => { resize.disconnect(); game.destroy(); engine.current = null; };
  }, []);

  const replay = (fixture: MechanicSandbox['fixture'] | null = selected, event: TowerEventId | null | undefined = eventFixture) => {
    setSelected(fixture ?? undefined);
    setEventFixture(event ?? undefined);
    engine.current?.startSandbox({ ...draft, mode: fixture || event ? 'endless' : draft.mode, fixture: fixture ?? undefined, event: event ?? undefined });
    surface.current?.focus({ preventScroll: true });
  };

  return <main className="breach-lab h-[100dvh] overflow-hidden bg-[var(--bg)] p-2 text-[var(--fg)] sm:p-4">
    <header className="flex min-h-11 items-center justify-between gap-2 border-b border-[var(--hairline)] pb-2">
      <a href={window.location.pathname} className="arcade-key inline-flex min-h-11 items-center gap-2 px-2"><AppWindow size={16} /> 返回游戏</a>
      <strong className="font-black">调试工作台</strong>
    </header>
    <div className="grid h-[calc(100%-3.3rem)] min-h-0 grid-rows-[minmax(200px,56%)_minmax(0,1fr)] gap-2 pt-2 md:grid-cols-[minmax(0,1fr)_minmax(300px,36%)] md:grid-rows-[minmax(0,1fr)]">
      <section aria-label="沙盒实机" ref={viewport} className="relative isolate min-h-0 overflow-hidden rounded-xl border border-[var(--hairline)]">
        <canvas ref={surface} aria-label="沙盒画布" tabIndex={0} className="block touch-none"
          onPointerDown={event => { if (event.button === 0 && event.isPrimary) {
            event.currentTarget.setPointerCapture(event.pointerId); engine.current?.beginHold();
          } }}
          onPointerUp={() => engine.current?.endHold()} onPointerCancel={() => engine.current?.endHold({ cancelled: true })}
          onKeyDown={event => { if (['Space', 'ArrowDown', 'Enter'].includes(event.code)) {
            event.preventDefault(); if (!event.repeat) engine.current?.beginHold();
          } }}
          onKeyUp={event => { if (['Space', 'ArrowDown', 'Enter'].includes(event.code)) engine.current?.endHold(); }}
          onBlur={() => engine.current?.endHold({ cancelled: true })} />
        {hud && <DefenseHud hud={hud} visible={hud.phase === 'PLAYING'} inPreview />}
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap items-center gap-2 rounded-lg bg-[var(--surface)] px-2 py-1 text-sm font-bold shadow">
          <span className="flex-1">{selectedFixture?.name ?? (eventFixture ? TOWER_EVENTS[eventFixture].title : '自由预览')} · {hud?.depth ?? 0} 层 · {hud?.score ?? 0} 分 {hud?.phase === 'GAMEOVER' ? '· 已结束' : ''}</span>
          <button type="button" onClick={() => replay()} className="arcade-key pointer-events-auto inline-flex min-h-11 items-center gap-1 px-2"><RotateCcw size={15} /> 复现</button>
          {selectedFixture && <p className="w-full text-xs">{selectedFixture.cue}</p>}
        </div>
      </section>
      <section className="flex min-h-0 min-w-0 flex-col rounded-xl border border-[var(--hairline)] p-2">
        <div className="grid shrink-0 grid-cols-2 gap-2" aria-label="调试面板">
          <button className="arcade-key inline-flex min-h-11 items-center justify-center gap-1" aria-pressed={mode === 'catalog'} type="button" onClick={() => setMode('catalog')}><Layers size={16} /> 机关目录</button>
          <button className="arcade-key inline-flex min-h-11 items-center justify-center gap-1" aria-pressed={mode === 'parameters'} type="button" onClick={() => setMode('parameters')}><Beaker size={16} /> 参数</button>
        </div>
        <div className="mono-scroll mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain p-1" style={{ touchAction: 'pan-y' }}>
          {mode === 'catalog' ? <div className="grid grid-cols-2 gap-2">
            {fixtures.map(({ id, name, mark }) => <button key={id} type="button" className="arcade-key flex min-h-11 items-center gap-2 px-2 text-left text-sm"
              aria-pressed={selected === id} onClick={() => replay(id, null)}><span aria-hidden="true">{mark}</span>{name}</button>)}
            <h3 className="col-span-2 border-b border-[var(--hairline)] py-2 font-bold">意外事件</h3>
            {(Object.keys(TOWER_EVENTS) as TowerEventId[]).map(id => <button key={id} type="button"
              className="arcade-key min-h-11 px-2 text-left text-sm" aria-pressed={eventFixture === id}
              onClick={() => replay(null, id)}>{TOWER_EVENTS[id].title}</button>)}
          </div> : <div className="space-y-3">
            <label className="block">种子<input type="number" value={draft.seed} min={0} max={4294967295}
              onChange={event => setDraft({ ...draft, seed: Number(event.target.value) >>> 0 })} className="ml-2 max-w-40 border p-1" /></label>
            <label className="block">玩法<select className="ml-2 max-w-44 border p-1" value={draft.mode} onChange={event => setDraft({ ...draft, mode: event.target.value as GameMode })}>
              {MODE_LIST.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="block">难度 {draft.difficulty}<input className="block w-full accent-current" type="range" min={0} max={140}
              value={draft.difficulty} onChange={event => setDraft({ ...draft, difficulty: Number(event.target.value) })} /></label>
            {tuning.map(({ key, label, ...bounds }) => <label className="block" key={key}>{label} ×{draft[key]}
              <input className="block w-full accent-current" type="range" {...bounds} value={draft[key]}
                onChange={event => setDraft({ ...draft, [key]: Number(event.target.value) })} /></label>)}
            <button type="button" onClick={() => { setSelected(undefined); setEventFixture(undefined); engine.current?.startSandbox(draft); }}
              className="arcade-key min-h-11 w-full bg-[var(--fg)] text-[var(--bg)]">应用参数并生成塔</button>
          </div>}
        </div>
      </section>
    </div>
  </main>;
}
