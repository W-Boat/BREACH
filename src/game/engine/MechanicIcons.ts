import type { StructureFixture, TowerMechanic } from './TowerMechanics';

// All paths share a 24-unit viewbox so the canvas, HUD and workbench show the same silhouettes.
export const MECHANIC_ICON_PATHS = {
  conveyor: 'M3 5h8m-8 14h8M3 12h17m-6-6 6 6-6 6',
  spikes: 'M2 20 7 9l5 11L17 9l5 11Z',
  slow: 'M5 3h14M5 21h14M7 3v3c0 4 4 4 5 6 1-2 5-2 5-6V3M7 21v-3c0-4 4-4 5-6 1 2 5 2 5 6v3',
  invert: 'M7 19V5M3 9l4-4 4 4m6-4v14m-4-4 4 4 4-4',
  tilt: 'M3 17 21 7M5 20l-2-3 3-2m13-11 2 3-3 2M10 17l2-3 2 3Z',
  ricochet: 'M3 6v12M21 6v12M3 12l5-4 4 8 4-8 5 4',
  stasis: 'M3 6h18M3 18h18M9 9v6m6-6v6',
  surge: 'm17 5-7 7 7 7M10 5l-7 7 7 7M21 8l-4 4 4 4',
  spikeBloom: 'm3 19 4-8 5 8 5-8 4 8ZM12 2v6M9 5h6',
  swap: 'M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4',
  blink: 'm13 2-8 12h6l-1 8 9-12h-6l1-8ZM3 5h4m10 14h4',
  echo: 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM7 7a7 7 0 0 0 0 10m10-10a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16m16-16a11 11 0 0 1 0 16',
  spring: 'm6 8 6-6 6 6M12 2v10M5 19h14M7 16l10 3m-9-6 8 3',
  timedGate: 'M3 21V4h18v17m-18 0h18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 1v3h2',
  sealedGate: 'M3 21V4h18v17m-18 0h18M8 9l8 8m0-8-8 8',
  offset: 'M3 5h12v5H3ZM9 14h12v5H9Z',
  scissors: 'M5 4l15 15M19 4 4 19m2-1v3h4m8-3v3h-4',
  breathing: 'M3 12h18m-13-5-5 5 5 5m8-10 5 5-5 5M12 5v14',
  shield: 'm12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6Z',
  timedShield: 'm12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6Zm0 5v4l3 2',
  supply: 'M3 12h18M12 3v18M6 6h12v12H6Z',
  choice: 'M3 5h4v14H3ZM10 5h4v14h-4ZM17 5h4v14h-4Z',
  fever: 'M12 2c1 5-5 6-5 10 0-2-1-3-3-4-2 8 1 14 8 14 6 0 9-4 8-9-1 2-2 2-3 3 2-5-1-10-5-14Z',
  armor: 'M3 5h18v14H3Zm5 3v8m4-8v8m4-8v8',
  star: 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z',
  gate: 'M3 4h6v16H3m18-16h-6v16h6M9 12h6',
  gear: 'M12 3a9 9 0 1 0 9 9M12 3h-4m4 0-2 4m2 1v4l-3 2',
} satisfies Record<TowerMechanic | StructureFixture, string> & Record<string, string>;

export type MechanicIconId = keyof typeof MECHANIC_ICON_PATHS;
const canvasPaths = new Map<MechanicIconId, Path2D>();

export function paintMechanicIcon(ctx: CanvasRenderingContext2D, id: MechanicIconId,
  cx: number, cy: number, diameter: number, color: string, mirrored = false) {
  let path = canvasPaths.get(id);
  if (!path) {
    path = new Path2D(MECHANIC_ICON_PATHS[id]);
    canvasPaths.set(id, path);
  }
  ctx.save();
  ctx.translate(cx, cy);
  const scale = diameter / 24;
  ctx.scale(mirrored ? -scale : scale, scale);
  ctx.translate(-12, -12);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.25;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(path);
  ctx.restore();
}
