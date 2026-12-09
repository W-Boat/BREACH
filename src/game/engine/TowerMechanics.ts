import type { PerkId } from '../types';

export const GENIUS_RUNS = 5;
export const GENIUS_MIN = 0;
export const GENIUS_MAX = 140;
export const LEVEL_SIX = 101;
export const LEVEL_SEVEN = 121;

export function clampDifficulty(value: number, genius = false): number {
  return Math.min(genius ? GENIUS_MAX : 100, Math.max(genius ? GENIUS_MIN : 0, Math.round(value)));
}

export const TOWER_MECHANICS = {
  conveyor: { name: '箭头传送带', mark: '→', seconds: 2.4, minimumTier: 1, cue: '落点沿箭头缓慢推移，留意球下准星' },
  spikes: { name: '刺板', mark: '▲', seconds: 0, minimumTier: 1, cue: '避开尖刺，护盾可以挡住一次撞击' },
  slow: { name: '全场慢动作', mark: 'Ⅱ', seconds: 4, minimumTier: 1, cue: '砸中标记，全场放慢，倒计时照常走' },
  invert: { name: '天地反转', mark: '↕', seconds: 3.5, minimumTier: 1, cue: '球来到塔下方，继续朝塔破层' },
  tilt: { name: '塔身倾斜', mark: '╱', seconds: 3.2, minimumTier: 1, cue: '塔向一侧倾斜，落点仍以准星为准' },
  ricochet: { name: '横冲直撞', mark: '↔', seconds: 3.8, minimumTier: 1, cue: '球左右来回冲撞，等它对准缺口再砸' },
  stasis: { name: '停住塔环', mark: '⊥', seconds: 2.8, minimumTier: 6, cue: '命中暂停标记，塔环冻结，球仍可正常下砸。' },
  surge: { name: '超频摆动', mark: '»', seconds: 3.3, minimumTier: 7, cue: '塔环提速并向相反方向旋转' },
  spikeBloom: { name: '全变成刺', mark: '▲', seconds: 4.5, minimumTier: 6, cue: '破层后，红斜纹全部长刺。等安全块转到球下再砸。' },
  swap: { name: '出人意料', mark: '⇄', seconds: 4, minimumTier: 6, cue: '破层后，安全区与红斜纹互换。认准换位后的安全块。' },
  blink: { name: '秒速瞬移', mark: '↯', seconds: 4.2, minimumTier: 7, cue: '破层后，每次下砸都会瞬移。轻点观察下一层的落点。' },
  echo: { name: '回声落点', mark: '◌', seconds: 2.2, minimumTier: 6, cue: '破层会在下一层留下红色影子，等它转开再砸。' },
  spring: { name: '弹射板', mark: '⇈', seconds: 0, minimumTier: 7, cue: '砸中弹簧标记会弹出屏幕。等顶部准星收紧，再按一下穿透两层。' },
  timedGate: { name: '定时门', mark: '◷', seconds: 3, minimumTier: 7, cue: '轮到定时门时开始倒计时。超时封死，得消耗一面护盾才能强穿。' },
} as const;
export type TowerMechanic = keyof typeof TOWER_MECHANICS;
export const MECHANIC_TRIGGER = {
  conveyor: 'breach', spikes: 'contact', slow: 'target', invert: 'breach', tilt: 'breach',
  ricochet: 'breach', stasis: 'target', surge: 'breach', spikeBloom: 'breach', swap: 'breach',
  blink: 'breach', echo: 'breach', spring: 'target', timedGate: 'arrival',
} as const satisfies Record<TowerMechanic, 'breach' | 'contact' | 'target' | 'arrival'>;

export function isDebuffMechanic(id: TowerMechanic): boolean {
  return MECHANIC_TRIGGER[id] === 'breach' || MECHANIC_TRIGGER[id] === 'arrival';
}
export const MECHANIC_IDS = Object.keys(TOWER_MECHANICS) as TowerMechanic[];
export const STRUCTURE_FIXTURES = {
  offset: { name: '错位断层', mark: '◧', cue: '相邻缺口错开，逐层等转正' },
  scissors: { name: '剪刀对旋', mark: '⇄', cue: '相邻两层反向旋转' },
  breathing: { name: '伸缩斜纹', mark: '⌁', cue: '斜纹会收缩和扩张' },
} as const;
export type StructureFixture = keyof typeof STRUCTURE_FIXTURES;
export const MECHANIC_PLACEMENTS = [
  ['center', '居中'], ['random', '随机落位'], ['moving', '左右游移'],
  ['breathing', '宽度伸缩'], ['mixed', '混合刷新'],
] as const;
export type MechanicPlacement = (typeof MECHANIC_PLACEMENTS)[number][0];
export interface MechanicGeometry {
  placement: MechanicPlacement;
  widthScale: number;
}
export interface MechanicBand {
  segment: number;
  center: number;
  width: number;
  drift: number;
  pulse: number;
  speed: number;
  phase: number;
}
export interface MechanicTile { id: TowerMechanic; direction: -1 | 1; band?: MechanicBand }
export interface ActiveMechanic extends MechanicTile { remaining: number; duration: number }
export interface StatusDuration {
  id: string;
  name: string;
  mark: string;
  direction?: -1 | 1;
  seconds?: number;
  layers?: number;
  hits?: number;
  wholeRun?: boolean;
  lasting?: string;
  fraction?: number;
}

export const STANDARD_SUPPLIES: readonly PerkId[] = ['last_stand', 'overclock', 'armor_breaker', 'flow_surge'];
export const supplyDepth = (tier: number) => [40, 36, 30, 26, 22][tier - 1] ?? 30;
export const supplyInterval = (tier: number) => [68, 62, 58, 52, 46][tier - 1] ?? 46;
export const shieldDepth = (tier: number) => supplyDepth(tier) + 14;
export const GENIUS_DRILLS = ['choice', 'stasis', 'spikeBloom', 'swap', 'surge', 'blink', 'echo', 'spring', 'timedGate'] as const;
export const GENIUS_DRILL_LAYERS = 4;
export const GENIUS_TUTORIAL_REVISION = 3;
export const SPRING_APEX_WINDOW = .32;
export type GeniusDrill = (typeof GENIUS_DRILLS)[number];
