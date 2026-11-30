import { createPRNG, hashString } from '../prng';
import type { Slab } from '../types';

export const TOWER_EVENTS = {
  autopilot: { title: '带薪摸鱼', cue: '老板查岗 · 系统自动代打十层', layers: 10, seconds: 3 },
  silence: { title: '已读不回', cue: '不回消息也是一种态度，盲猜几层？', layers: 5 },
  thursday: { title: '疯狂星期四', cue: '今日破层，V 我 50 狂热能量', layers: 6 },
  overtime: { title: '临时加班', cue: '紧急需求 · 限时三秒交付', layers: 3, seconds: 3 },
  dayoff: { title: '调休补偿', cue: '先欠着，后面连本带利还你', layers: 0, seconds: 1.5 },
  sleepy: { title: '早八困意', cue: '闹钟响了第三遍，眼皮有点沉', layers: 5 },
  wall: { title: '心墙崩塌', cue: '有些路看似堵死了，硬撞过去就开了', layers: 1 },
  fragile: { title: '豆腐渣工程', cue: '质检放假了，放心往下砸', layers: 6 },
  reverse: { title: '反向操作', cue: '大脑反接 · 松手即下坠', layers: 5 },
  drift: { title: '信号漂移', cue: '网络波动 460ms · 注意预判落点', layers: 6 },
  domino: { title: '多米诺骨牌', cue: '轻点一下，连碎八层', layers: 8 },
  gravity: { title: '重力失控', cue: '引力过载 · 准备起飞', layers: 7 },
  quantum: { title: '薛定谔的陷阱', cue: '观测者效应生效中', layers: 6 },
  reminder: { title: '防沉迷彩蛋', cue: '检测到手速过快，请深呼吸', layers: 1 },
} satisfies Record<string, { title: string; cue: string; layers: number; seconds?: number }>;

export type TowerEventId = keyof typeof TOWER_EVENTS;
export type ActiveTowerEvent = { id: TowerEventId; endDepth: number; time: number | null };
const POOL = Object.keys(TOWER_EVENTS) as TowerEventId[];

export function chooseTowerEvent(seed: number, depth: number, allowed = POOL): TowerEventId | null {
  const rng = createPRNG(hashString(`${seed}:${depth}:event`));
  if (rng() >= 0.12) return null;
  return allowed[Math.floor(rng() * allowed.length)];
}

export const TRIAL_SAFE_EVENTS: TowerEventId[] = ['silence', 'thursday', 'overtime', 'dayoff', 'sleepy', 'fragile', 'drift', 'gravity', 'reminder'];

export function eventSlab(slab: Slab, event: TowerEventId | undefined, elapsed: number): Slab {
  if (event !== 'quantum' || Math.floor(elapsed / 0.6) % 2 === 0 ||
    slab.segments.some(({ type }) => type.startsWith('perk_'))) return slab;
  return { ...slab, segments: slab.segments.map((segment) => segment.type === 'hazard'
    ? { ...segment, type: 'safe' }
    : segment.type === 'safe' ? { ...segment, type: 'hazard' } : segment) };
}
