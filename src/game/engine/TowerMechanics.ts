import type { PerkId } from '../types';

export const GENIUS_RUNS = 5;
export const GENIUS_MIN = 40;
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
  stasis: { name: '停住塔环', mark: '⊥', seconds: 2.8, minimumTier: 6, cue: '塔环冻结，球仍可正常下砸' },
  surge: { name: '超频摆动', mark: '»', seconds: 3.3, minimumTier: 7, cue: '塔环提速并向相反方向旋转' },
} as const;
export type TowerMechanic = keyof typeof TOWER_MECHANICS;
export const MECHANIC_IDS = Object.keys(TOWER_MECHANICS) as TowerMechanic[];
export const STRUCTURE_FIXTURES = {
  offset: { name: '错位断层', mark: '◧', cue: '相邻缺口错开，逐层等转正' },
  scissors: { name: '剪刀对旋', mark: '⇄', cue: '相邻两层反向旋转' },
  breathing: { name: '伸缩斜纹', mark: '⌁', cue: '斜纹会收缩和扩张' },
} as const;
export type StructureFixture = keyof typeof STRUCTURE_FIXTURES;
export interface MechanicTile { id: TowerMechanic; direction: -1 | 1 }
export interface ActiveMechanic extends MechanicTile { remaining: number; duration: number }
export interface StatusDuration {
  id: string;
  name: string;
  mark: string;
  seconds?: number;
  layers?: number;
  hits?: number;
  wholeRun?: boolean;
  lasting?: string;
  fraction?: number;
}

export const STANDARD_SUPPLIES: readonly PerkId[] = ['last_stand', 'overclock', 'armor_breaker', 'flow_surge'];
export const supplyDepth = (tier: number) => [40, 36, 30, 26, 22][tier - 1] ?? 30;
export const shieldDepth = (tier: number) => supplyDepth(tier) + 14;
export const GENIUS_DRILLS = ['choice', 'stasis', 'surge'] as const;
export type GeniusDrill = (typeof GENIUS_DRILLS)[number];
