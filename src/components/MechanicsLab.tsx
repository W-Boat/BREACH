import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, Dice5, RotateCcw } from 'lucide-react';
import { isSpecialMode, DEFAULT_THEME, MODE_LIST, MINT_DARK_THEME, MONO_THEME, NAIWA_THEME, resolveThemePalette } from '../game/config';
import { SoundEngine } from '../game/audio/SoundEngine';
import { GameEngine, type MechanicSandbox } from '../game/engine/GameEngine';
import { TOWER_EVENTS, type TowerEventId } from '../game/engine/TowerEvents';
import { MECHANIC_IDS, MECHANIC_PLACEMENTS, MECHANIC_TRIGGER, STRUCTURE_FIXTURES, TOWER_MECHANICS, type MechanicPlacement } from '../game/engine/TowerMechanics';
import { LocalBackendAdapter } from '../game/services/BackendService';
import { ProgressionStore } from '../game/services/ProgressionStore';
import type { EngineHudSnapshot, GameMode, PlatformBridge } from '../game/types';
import { DefenseHud } from './DefenseHud';
import { MechanicIcon } from './MechanicIcon';
import { ARCADE_CONTROL, ARCADE_PRIMARY, ArcadeSegments } from './ArcadeControls';
import './mechanics-lab.css';

const coreFixtures = [
  ...Object.entries(STRUCTURE_FIXTURES).map(([id, info]) => ({ id: id as keyof typeof STRUCTURE_FIXTURES, ...info })),
  ...MECHANIC_IDS.map(id => ({ id, ...TOWER_MECHANICS[id],
    cue: `${MECHANIC_TRIGGER[id] === 'breach' ? '本层为整层演示。实战中，局部红标须踩中，整层红线在破层时触发。' : ''}${TOWER_MECHANICS[id].cue}` })),
] as const;
const supplyFixtures = [
  { id: 'shield', name: '护盾', mark: '◈', cue: '命中图标取盾，再砸破层。砸空白处可直接下行。' },
  { id: 'timedShield', name: '限时护盾', mark: '◷', cue: '命中图标取盾，倒计时显示在 HUD。' },
  { id: 'supply', name: '强化补给', mark: '✚', cue: '命中图标才能领取强化。' },
  { id: 'choice', name: '三选一强化', mark: '123', cue: '按住编号领取，或瞄准空白区直接穿过。' },
  { id: 'fever', name: '超神', mark: 'ϟ', cue: '下一击充满超神。HUD 同时显示剩余秒数和可穿层数。' },
  { id: 'armor', name: '护甲', mark: '2', cue: '第一击破甲，第二击贯穿。' },
  { id: 'star', name: '星标', mark: '◆', cue: '命中后加分并减速。' },
  { id: 'gate', name: '窄门', mark: '◇', cue: '对准缺口，砸中窄门得分。' },
  { id: 'gear', name: '转向齿轮', mark: '↻', cue: '砸中后改变旋向。' },
] as const;
const fixtures = [...coreFixtures, ...supplyFixtures];
const tuning = [
  { key: 'gravity', label: '重力', min: .15, max: 3, step: .05 },
  { key: 'rotation', label: '转速', min: 0, max: 3, step: .05 },
  { key: 'density', label: '机关密度', min: 0, max: 3, step: .05 },
  { key: 'durationScale', label: '持续时间倍率', min: .2, max: 3, step: .05 },
] as const;

type Fixture = NonNullable<MechanicSandbox['fixture']>;
type Selection = { kind: 'fixture'; id: Fixture } | { kind: 'event'; id: TowerEventId } | null;
const themes = [DEFAULT_THEME, MINT_DARK_THEME, MONO_THEME, NAIWA_THEME];
const initialConfig = {
  seed: 250107, mode: 'endless', difficulty: 25, gravity: 1, rotation: 1, density: 1, durationScale: 1,
  geometry: { placement: 'center', widthScale: 1 },
} satisfies MechanicSandbox;
const choiceClass = `${ARCADE_CONTROL} arcade-control-left min-w-0`;
const sandboxKeys = new Set(['Space', 'ArrowUp', 'ArrowDown', 'Enter']);

export function MechanicsLab() {
  const [draft, setDraft] = useState<MechanicSandbox>(initialConfig);
  const [applied, setApplied] = useState<MechanicSandbox>(initialConfig);
  const [hud, setHud] = useState<EngineHudSnapshot>();
  const [selection, setSelection] = useState<Selection>(null);
  const [mode, setMode] = useState<'catalog' | 'parameters'>('catalog');
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const viewport = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const engine = useRef<GameEngine>(null);
  const sandboxStore = useRef<ProgressionStore>(null);
  const selectedFixture = selection?.kind === 'fixture' && fixtures.find(({ id }) => id === selection.id);
  const selectedEvent = selection?.kind === 'event' ? TOWER_EVENTS[selection.id] : undefined;
  const palette = resolveThemePalette(theme);

  useEffect(() => {
    if (!viewport.current || !surface.current) return;
    const memory = new Map<string, string>();
    const platform: PlatformBridge = {
      getStorage: key => memory.get(key) ?? null, setStorage: (key, value) => { memory.set(key, value); },
      getHapticMode: () => 'off', setHapticMode() {}, vibrate() {},
      async copyText() { return false; }, async shareText() { return false; },
    };
    const store = new ProgressionStore(platform, new LocalBackendAdapter());
    sandboxStore.current = store;
    const canvas = surface.current;
    const host = viewport.current;
    const game = new GameEngine(canvas, new SoundEngine(platform), platform, store, {
      onHudChange: setHud, onRunFinished: () => {}, onReviveOffer: () => game.declineReviveOffer(),
      onOverdriveChange: () => {}, onTutorialComplete: () => {},
    }, host);
    game.startSandbox(initialConfig);
    game.startLoop();
    engine.current = game;
    const resize = new ResizeObserver(() => game.resize());
    resize.observe(host);
    const cancel = () => game.endHold({ cancelled: true });
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      resize.disconnect();
      game.destroy();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    const loadout = sandboxStore.current?.getProfile().equipped;
    if (loadout) engine.current?.setLoadout({ ...loadout, theme });
  }, [theme]);

  const launch = useCallback((config: MechanicSandbox, pick: Selection) => {
    setApplied(config);
    setSelection(pick);
    engine.current?.startSandbox({
      ...config, mode: pick ? 'endless' : config.mode,
      fixture: pick?.kind === 'fixture' ? pick.id : undefined, event: pick?.kind === 'event' ? pick.id : undefined,
    });
    surface.current?.focus({ preventScroll: true });
  }, []);
  const choose = useCallback((pick: Selection) => launch(draft, pick), [draft, launch]);
  const setGameMode = useCallback((next: GameMode) => {
    const config = { ...draft, mode: next };
    setDraft(config);
    launch(config, null);
  }, [draft, launch]);
  const apply = useCallback(() => launch(draft, selection), [draft, launch, selection]);
  const style = {
    '--bg': palette.bg, '--surface': palette.bg, '--fg': palette.fg, '--inv-bg': palette.fg, '--inv-fg': palette.bg,
    '--slab': palette.slab, '--slab-alt': palette.slabAlt, '--hazard': palette.hazard, '--hazard-bg': palette.hazardBg,
    '--border': palette.fg,
    '--hairline': 'color-mix(in srgb, var(--fg) 22%, transparent)',
    '--surface-subtle': 'color-mix(in srgb, var(--fg) 7%, var(--bg))',
    '--muted': 'color-mix(in srgb, var(--fg) 74%, var(--bg))',
  } as CSSProperties;

  return <main className="breach-lab" style={style}>
    <header className="flex items-center gap-3 border-b border-[var(--hairline)] pb-2 sm:gap-4">
      <a href={window.location.pathname} className={`${ARCADE_PRIMARY} lab-back`}><ArrowLeft size={20} aria-hidden="true" />返回游戏</a>
      <h1 className="text-lg leading-tight font-black sm:text-2xl">调试工作台</h1>
    </header>
    <div className="lab-grid">
      <section aria-label="沙盒实机" className="lab-stage lab-panel">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--hairline)] px-2 py-1.5 sm:px-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-black">{(selectedFixture && selectedFixture.name) || selectedEvent?.title || '自由预览'}</h2>
            <p className="font-mono-num text-xs font-semibold">{hud?.depth ?? 0} 层 · {hud?.score ?? 0} 分{hud?.phase === 'GAMEOVER' ? ' · 已结束' : ''}</p>
          </div>
          <button type="button" onClick={() => launch(applied, selection)} className={`${ARCADE_CONTROL} shrink-0`}><RotateCcw size={15} aria-hidden="true" />复现</button>
        </div>
        <div ref={viewport} className="relative isolate min-h-0 flex-1 overflow-hidden">
        <canvas ref={surface} aria-label="沙盒画布" tabIndex={0} className="block touch-none"
          onPointerDown={event => { if (event.button === 0 && event.isPrimary) {
            event.currentTarget.setPointerCapture(event.pointerId); engine.current?.beginHold();
          } }}
          onPointerUp={() => engine.current?.endHold()} onPointerCancel={() => engine.current?.endHold({ cancelled: true })}
          onKeyDown={event => { if (sandboxKeys.has(event.code)) {
            event.preventDefault(); if (!event.repeat) engine.current?.beginHold();
          } }}
          onKeyUp={event => { if (sandboxKeys.has(event.code)) engine.current?.endHold(); }}
          onBlur={() => engine.current?.endHold({ cancelled: true })} />
        {hud && <DefenseHud hud={hud} visible={hud.phase === 'PLAYING'} inPreview />}
        </div>
        <p className="shrink-0 border-t border-[var(--hairline)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold">
          {(selectedFixture && selectedFixture.cue) || selectedEvent?.cue || '轻点或长按画面，可用空格键操作'}
        </p>
      </section>
      <div className="lab-tabs"><ArcadeSegments label="调试面板" options={[[ 'catalog', '机关目录' ], [ 'parameters', '参数' ]]}
        value={mode} onChange={setMode} /></div>
      <LabPanels mode={mode} draft={draft} setDraft={setDraft} selection={selection} choose={choose} setGameMode={setGameMode}
        theme={theme} setTheme={setTheme} apply={apply} />
    </div>
  </main>;
}

const LabPanels = memo(function LabPanels({ mode, draft, setDraft, selection, choose, setGameMode, theme, setTheme, apply }: {
  mode: 'catalog' | 'parameters'; draft: MechanicSandbox; setDraft: (config: MechanicSandbox) => void;
  selection: Selection; choose: (selection: Selection) => void; setGameMode: (mode: GameMode) => void;
  theme: typeof DEFAULT_THEME; setTheme: (theme: typeof DEFAULT_THEME) => void; apply: () => void;
}) {
  const geometry = draft.geometry ?? initialConfig.geometry;
  const fixtureButtons = (items: typeof coreFixtures | typeof supplyFixtures) => items.map(({ id, name }) =>
    <button key={id} type="button" className={choiceClass} aria-pressed={selection?.kind === 'fixture' && selection.id === id}
      onClick={() => choose({ kind: 'fixture', id })}><span className="lab-mark"><MechanicIcon id={id} size={18} /></span>{name}</button>);
  return <>
    <section className="lab-catalog lab-panel" aria-label="机关目录" data-current={mode === 'catalog'}>
      <div className="lab-panel-title"><h2>机关目录</h2><button type="button" className={ARCADE_CONTROL} onClick={() => choose(null)}>自由预览</button></div>
      <div className="lab-scroll mono-scroll">
        <LabGroup name="机关">{fixtureButtons(coreFixtures)}</LabGroup>
        <LabGroup name="补给与强化">{fixtureButtons(supplyFixtures)}</LabGroup>
        <LabGroup name="意外事件">{(Object.keys(TOWER_EVENTS) as TowerEventId[]).map(id => <button key={id} type="button"
          className={choiceClass} aria-pressed={selection?.kind === 'event' && selection.id === id}
          onClick={() => choose({ kind: 'event', id })}>{TOWER_EVENTS[id].title}</button>)}</LabGroup>
        <LabGroup name="特殊玩法">{MODE_LIST.filter(item => isSpecialMode(item.id)).map(item => <button key={item.id} type="button"
          className={choiceClass} aria-pressed={!selection && draft.mode === item.id} onClick={() => setGameMode(item.id)}>{item.name}</button>)}</LabGroup>
      </div>
    </section>
    <section className="lab-parameters lab-panel" aria-label="模拟参数" data-current={mode === 'parameters'}>
      <div className="lab-panel-title"><h2>模拟参数</h2><button type="button" className={ARCADE_CONTROL} onClick={() => setDraft(initialConfig)}>恢复参数</button></div>
      <div className="lab-scroll mono-scroll space-y-3">
        <label className="lab-field">机关布局<select value={geometry.placement} onChange={event => setDraft({
          ...draft, geometry: { ...geometry, placement: event.target.value as MechanicPlacement },
        })}>{MECHANIC_PLACEMENTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="lab-field"><span>机关宽度 <output>×{geometry.widthScale}</output></span>
          <input type="range" min={.6} max={1.6} step={.05} value={geometry.widthScale}
            onChange={event => setDraft({ ...draft, geometry: { ...geometry, widthScale: event.target.valueAsNumber } })} /></label>
        <label className="lab-field">玩法<select value={draft.mode} onChange={event => setGameMode(event.target.value as GameMode)}>
          {MODE_LIST.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="lab-field">预览主题<select value={theme.id} onChange={event => setTheme(themes.find(item => item.id === event.target.value) ?? DEFAULT_THEME)}>
          {themes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <div className="lab-field">
          <label htmlFor="lab-seed">种子</label>
          <div className="flex gap-1.5">
            <input id="lab-seed" type="number" value={draft.seed} min={0} max={4294967295}
              onChange={event => setDraft({ ...draft, seed: Math.min(4294967295, Math.max(0, event.target.valueAsNumber || 0)) >>> 0 })} />
            <button type="button" className={ARCADE_CONTROL} aria-label="随机种子" onClick={() => setDraft({ ...draft, seed: crypto.getRandomValues(new Uint32Array(1))[0] })}>
              <Dice5 size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
        <label className="lab-field"><span>难度 <output>{draft.difficulty}</output></span><input type="range" min={0} max={140}
          value={draft.difficulty} onChange={event => setDraft({ ...draft, difficulty: event.target.valueAsNumber })} /></label>
        {tuning.map(({ key, label, ...bounds }) => <label className="lab-field" key={key}><span>{label} <output>×{draft[key]}</output></span>
          <input type="range" {...bounds} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.valueAsNumber })} /></label>)}
      </div>
      <footer className="shrink-0 border-t border-[var(--hairline)] p-2"><button type="button" onClick={apply}
        className={`${ARCADE_PRIMARY} w-full`}>应用参数并生成塔</button></footer>
    </section>
  </>;
});

function LabGroup({ name, children }: { name: string; children: ReactNode }) {
  return <section className="mb-3">
    <h3 className="mb-2 border-b border-[var(--hairline)] pb-1.5 text-xs font-black">{name}</h3>
    <div className="grid grid-cols-2 gap-x-2 gap-y-2.5">{children}</div>
  </section>;
}
