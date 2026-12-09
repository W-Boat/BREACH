import type {
  AchievementDef,
  CustomThemeConfig,
  DailyMissionDef,
  FxStyleId,
  EquippedLoadout,
  GameMode,
  OrbSkinId,
  PlayerProfile,
  ProgressiveUnlockState,
  RunPerkDef,
  SkinItem,
  StageConfig,
  SpecialMode,
  TowerStyleId,
} from './types';
import { createPRNG, hashString } from './prng';

export const APP_VERSION = '3.0.0 Beta';
export const TWO_PI = Math.PI * 2;
export const HALF_PI = Math.PI / 2;

export const PHYSICS = {
  SLAB_PITCH: 26,
  SLAB_HEIGHT: 18,
  ORB_RADIUS: 14,
  GRAVITY: 2300,
  BOUNCE_IMPULSE: 548,
  DIVE_SPEED: 2550,
  SMASH_SPEED: 305,
  OVERDRIVE_SPEED: 425,
  OVERDRIVE_COMBO_REQ: 10,
  OVERDRIVE_DURATION: 1.35,
  OVERDRIVE_COOLDOWN: 1.8,
  HITSTOP_DURATION: 0.25,
  BLITZ_DURATION: 60,
  BLITZ_STUN_SEC: 0.8,
  SLOWMO_DURATION: 1.45,
  SLOWMO_FACTOR: 0.42,
  REVIVE_COST: 35,
} as const;

/**
 * 微信小游戏式「渐进式揭露」解锁计算器：
 * - Stage 0（刚进游戏）：聚焦纯粹破层体验，只展示核心开玩界面 + 悬赏与设置，零认知负担
 * - Stage 1（完成 1 局 或 突破 6 层）：解锁外观工坊、成就殿堂、今日同图模式
 * - Stage 2（完成 2 局 或 突破 15 层）：解锁极速六十秒、节拍试炼、战绩排行与剪辑难度滑杆
 */
export function computeProgressiveUnlock(profile: PlayerProfile): ProgressiveUnlockState {
  const s = profile.stats;
  const bestOverall = Math.max(
    s.bestDepthByMode.daily,
    s.bestDepthByMode.endless,
    s.bestDepthByMode.blitz,
    s.dailyBestDepth,
    s.highestStageCleared * 16
  );

  const stage2 = s.totalRuns >= 2 || bestOverall >= 15 || s.highestStageCleared >= 1;
  const stage1 = stage2 || s.totalRuns >= 1 || bestOverall >= 6 || profile.unlockedSkins.length > 3;

  if (stage2) {
    return {
      stage: 2,
      skinsUnlocked: true,
      achievementsUnlocked: true,
      dailyModeUnlocked: true,
      allModesUnlocked: true,
      difficultyRulerUnlocked: true,
      statsAndLeaderboardUnlocked: true,
      nextMilestoneHint: null,
    };
  }

  if (stage1) {
    return {
      stage: 1,
      skinsUnlocked: true,
      achievementsUnlocked: true,
      dailyModeUnlocked: true,
      allModesUnlocked: false,
      difficultyRulerUnlocked: false,
      statsAndLeaderboardUnlocked: false,
      nextMilestoneHint: '再玩 1 局或突破 15 层，解锁全部模式与难度滑杆',
    };
  }

  return {
    stage: 0,
    skinsUnlocked: false,
    achievementsUnlocked: false,
    dailyModeUnlocked: false,
    allModesUnlocked: false,
    difficultyRulerUnlocked: false,
    statsAndLeaderboardUnlocked: false,
    nextMilestoneHint: '完成首局挑战，解锁外观工坊与成就殿堂',
  };
}

export interface DifficultyProfile {
  value: number;
  tierIndex: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  tierCode: string;
  tierLabel: string;
  shortLabel: string;
  feelDesc: string;
  easyRunwayLayers: number;
  speedMult: number;
  hazardDelta: number;
  edgeForgiveness: number;
  gravityMult: number;
  overdriveComboReq: number;
  overdriveDuration: number;
  overdriveCooldown: number;
  rewardMult: number;
  scoreMult: number;
}

/**
 * 将 0-100 剪辑滑杆难度映射为体感差异极其鲜明的 5 档曲线（得分倍率与难度深度挂钩）：
 * 得分倍率：畅爽 0.30–0.45，简单 0.58–0.80，进阶 1.05–1.55，极难 2.20–3.20，地狱 4.00–6.50。
 */
export function getDifficultyProfile(raw: number): DifficultyProfile {
  if (raw > 100) {
    const base = getDifficultyProfile(100);
    const value = Math.min(140, Math.round(raw));
    const expert = value >= 121;
    const climb = (value - 100) / 40;
    return {
      ...base, value, tierIndex: expert ? 7 : 6, tierCode: expert ? 'LV.7' : 'LV.6',
      tierLabel: expert ? '瞬域' : '裂序', shortLabel: expert ? '瞬域' : '裂序',
      feelDesc: expert ? '秒速瞬移 · 反向超频' : '斜纹长刺 · 区域换位',
      speedMult: base.speedMult + climb * .65, scoreMult: base.scoreMult + climb * 2,
      overdriveComboReq: base.overdriveComboReq + (expert ? 3 : 1), edgeForgiveness: 0,
    };
  }
  const value = Math.max(0, Math.min(100, Math.round(raw)));

  if (value < 20) {
    const p = value / 19;
    return {
      value,
      tierIndex: 1,
      tierCode: 'LV.1',
      tierLabel: '畅爽解压',
      shortLabel: '畅爽',
      feelDesc: '超缓转速 · 宽裕容错 · 休闲倍率',
      easyRunwayLayers: Math.round(34 - p * 6),
      speedMult: Number((0.44 + p * 0.1).toFixed(2)),
      hazardDelta: Number((-0.22 + p * 0.03).toFixed(3)),
      edgeForgiveness: 0.085,
      gravityMult: 0.88,
      overdriveComboReq: 5,
      overdriveDuration: 1.85,
      overdriveCooldown: 0.4,
      rewardMult: 1.0,
      scoreMult: Number((0.3 + p * 0.15).toFixed(2)),
    };
  }

  if (value < 40) {
    const p = (value - 20) / 19;
    return {
      value,
      tierIndex: 2,
      tierCode: 'LV.2',
      tierLabel: '标准简单',
      shortLabel: '简单',
      feelDesc: '舒适节拍 · 热身跑道 · 标准倍率',
      easyRunwayLayers: Math.round(16 - p * 4),
      speedMult: Number((0.78 + p * 0.14).toFixed(2)),
      hazardDelta: Number((-0.09 + p * 0.03).toFixed(3)),
      edgeForgiveness: 0.055,
      gravityMult: 0.96,
      overdriveComboReq: 7,
      overdriveDuration: 1.55,
      overdriveCooldown: 0.95,
      rewardMult: 1.15,
      scoreMult: Number((0.58 + p * 0.22).toFixed(2)),
    };
  }

  if (value < 65) {
    const p = (value - 40) / 24;
    return {
      value,
      tierIndex: 3,
      tierCode: 'LV.3',
      tierLabel: '进阶节奏',
      shortLabel: '进阶',
      feelDesc: '明显提速 · 全机关轮换 · 1.5×得分',
      easyRunwayLayers: Math.round(3 - p * 2),
      speedMult: Number((1.24 + p * 0.24).toFixed(2)),
      hazardDelta: Number((0.05 + p * 0.06).toFixed(3)),
      edgeForgiveness: 0.03,
      gravityMult: 1.06,
      overdriveComboReq: 10,
      overdriveDuration: 1.32,
      overdriveCooldown: 1.65,
      rewardMult: 1.4,
      scoreMult: Number((1.05 + p * 0.5).toFixed(2)),
    };
  }

  if (value < 85) {
    const p = (value - 65) / 19;
    return {
      value,
      tierIndex: 4,
      tierCode: 'LV.4',
      tierLabel: '高手极难',
      shortLabel: '极难',
      feelDesc: '零热身高速 · 窄窗高压 · 2.4×得分',
      easyRunwayLayers: 0,
      speedMult: Number((1.82 + p * 0.36).toFixed(2)),
      hazardDelta: Number((0.18 + p * 0.06).toFixed(3)),
      edgeForgiveness: 0.01,
      gravityMult: 1.16,
      overdriveComboReq: 13,
      overdriveDuration: 1.12,
      overdriveCooldown: 2.4,
      rewardMult: 1.8,
      scoreMult: Number((2.2 + p).toFixed(2)),
    };
  }

  const p = (value - 85) / 15;
  return {
    value,
    tierIndex: 5,
    tierCode: 'LV.5',
    tierLabel: '地狱破层',
    shortLabel: '地狱',
    feelDesc: '极限变速 · 零容错 · 3.5×+狂暴得分',
    easyRunwayLayers: 0,
    speedMult: Number((2.48 + p * 0.44).toFixed(2)),
    hazardDelta: Number((0.28 + p * 0.07).toFixed(3)),
    edgeForgiveness: 0,
    gravityMult: 1.28,
    overdriveComboReq: 16,
    overdriveDuration: 0.92,
    overdriveCooldown: 3.2,
    rewardMult: 2.4,
    scoreMult: Number((4 + p * 2.5).toFixed(2)),
  };
}

export function getTowerDifficulty(raw: number, genius: boolean, daily = false): DifficultyProfile {
  const profile = getDifficultyProfile(raw);
  if (daily || profile.tierIndex < 4) return profile;
  const climb = (profile.value - 65) / 75;
  const extended = genius && profile.value > 100;
  return {
    ...profile,
    easyRunwayLayers: extended ? 7 : 9,
    speedMult: 1.52 + climb * .83 + (extended ? .16 : 0),
    hazardDelta: .12 + climb * .175 + (extended ? .03 : 0),
    edgeForgiveness: extended ? .027 - climb * .012 : .04 - climb * .015,
    gravityMult: extended ? 1.13 + climb * .11 : 1.09 + climb * .085,
  };
}

export const DEFAULT_THEME: CustomThemeConfig = {
  id: 'morning_mint',
  name: '薄荷晨光',
  bg: '#F1F6F4',
  fg: '#203B3C',
  hazard: '#AB4439',
};

export const MINT_DARK_THEME: CustomThemeConfig = {
  id: 'morning_mint_dark',
  name: DEFAULT_THEME.name,
  bg: '#172427',
  fg: '#D6ECE6',
  hazard: '#F4978E',
};

export const MONO_THEME: CustomThemeConfig = {
  id: 'mono_ink',
  name: '经典反差黑白',
  bg: '#FFFFFF',
  fg: '#0A0A0A',
  hazard: '#0A0A0A',
};

export const NIGHT_THEME: CustomThemeConfig = {
  id: 'obsidian_night',
  name: '深空暗黑',
  bg: '#0E1014',
  fg: '#ECEFF4',
  hazard: '#ECEFF4',
};

export const NAIWA_THEME: CustomThemeConfig = {
  id: 'naiwa_custard',
  name: '奶娃布丁',
  bg: '#FFF3DE',
  fg: '#49392F',
  hazard: '#A34650',
};

export const NAIWA_DARK_THEME: CustomThemeConfig = {
  id: 'naiwa_night',
  name: '奶娃晚安',
  bg: '#25211E',
  fg: '#FFEDCF',
  hazard: '#F3A9AF',
};

export const SOFT_LIGHT_THEME: CustomThemeConfig = {
  id: 'soft_mist',
  name: '清雾柔和',
  bg: '#F2F6F4',
  fg: '#2D4654',
  hazard: '#C96A50',
};

export const SOFT_DARK_THEME: CustomThemeConfig = {
  id: 'soft_night',
  name: '静夜柔和',
  bg: '#131920',
  fg: '#A2BACD',
  hazard: '#D88569',
};

const TOWER_COLORS: Readonly<Record<string, {
  slab: string;
  slabAlt: string;
  hazardBg: string;
}>> = {
  [DEFAULT_THEME.id]: { slab: '#75B99F', slabAlt: '#84AFC7', hazardBg: '#F9DFDA' },
  [MINT_DARK_THEME.id]: { slab: '#6EB49D', slabAlt: '#779EBB', hazardBg: '#5B3338' },
  [NAIWA_THEME.id]: { slab: '#E7B65A', slabAlt: '#A8BE80', hazardBg: '#FAD8D8' },
  [NAIWA_DARK_THEME.id]: { slab: '#B78542', slabAlt: '#748B52', hazardBg: '#613D42' },
};

export function resolveThemePalette(
  theme: CustomThemeConfig,
  isOverdrive = false,
  softMode = false
): {
  bg: string;
  fg: string;
  hazard: string;
  slab: string;
  slabAlt: string;
  hazardBg: string;
} {
  const invert = isOverdrive && !softMode;
  const bg = invert ? theme.fg : theme.bg;
  const fg = invert ? theme.bg : theme.fg;
  const tower = invert ? undefined : TOWER_COLORS[theme.id];
  return {
    bg,
    fg,
    hazard: invert ? fg : theme.hazard || fg,
    slab: invert ? fg : theme.slab ?? tower?.slab ?? fg,
    slabAlt: invert ? fg : theme.slabAlt ?? tower?.slabAlt ?? fg,
    hazardBg: invert ? bg : theme.hazardBg ?? tower?.hazardBg ?? bg,
  };
}

/** 判断任意十六进制颜色是否为深色背景 */
export function isDarkHexColor(hex: string): boolean {
  const clean = (hex || '#ffffff').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return false;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.45;
}

/** 柔和模式下允许使用的低刺激、利落外观白名单（高刺激/花哨特效与纹理将被锁定） */
export const SOFT_MODE_ALLOWED_ORBS: ReadonlySet<OrbSkinId> = new Set([
  'classic',
  'naiwa',
  'slime',
  'dafeiyu',
  'hollow',
  'hex_core',
  'pixel',
]);

export const SOFT_MODE_ALLOWED_FX: ReadonlySet<FxStyleId> = new Set([
  'blocks',
  'ink',
]);

export const SOFT_MODE_ALLOWED_TOWERS: ReadonlySet<TowerStyleId> = new Set([
  'hatch',
  'dots',
  'bars',
]);

export function isSkinAllowedInSoftMode(
  category: 'orb' | 'fx' | 'tower',
  skinId: string
): boolean {
  if (category === 'orb') return SOFT_MODE_ALLOWED_ORBS.has(skinId as OrbSkinId);
  if (category === 'fx') return SOFT_MODE_ALLOWED_FX.has(skinId as FxStyleId);
  return SOFT_MODE_ALLOWED_TOWERS.has(skinId as TowerStyleId);
}

/** 结算页面根据难度分档生成极具个性与激励感的语录 */
export function getDifficultyResultQuote(opts: {
  difficulty: number;
  depth: number;
  isNewBest: boolean;
  stageCleared: boolean;
  isTutorialRun?: boolean;
  seed?: number;
}): { tag: string; text: string } {
  if (opts.isTutorialRun) {
    return {
      tag: '热身锁定',
      text: '热身目标分已为你刻下，接下来进入正式塔柱，去刷新属于你的纪录吧！',
    };
  }

  const diff = getDifficultyProfile(opts.difficulty);
  const idx = Math.abs((opts.seed ?? 0) + opts.depth * 7) % 3;

  if (diff.tierIndex === 1) {
    const quotes = [
      '一直待在畅爽档可不算真本事，敢不敢把难度往上拉一档试试？',
      '畅爽模式只是手指热身——把难度滑杆向右推，真正的破层节拍才刚开始！',
      '在这里顺风顺水可赢不了高倍得分，敢不敢迎战更高难度的塔柱？',
    ];
    return { tag: '难度挑衅', text: quotes[idx] };
  }

  if (diff.tierIndex === 2) {
    const quotes =
      opts.depth >= 25
        ? [
            '简单难度已经拦不住你了——敢不敢挑战 LV.3 进阶，别只在这里找手感！',
            '待在简单档刷分算什么真本事？往上拉一档，得分倍率立刻起飞！',
            '手已经热透了，简单模式只是开胃菜，敢不敢去进阶档见识全机关？',
          ]
        : [
            '简单难度只是起步热身，稳住节奏后记得把难度往上推一档，挑战真本事！',
            '刚摸清塔柱脾气？等手感上来，别忘了去更高难度拿双倍、三倍高分！',
            '先在简单档找准松手节拍，下一步就去进阶档检验真正实力！',
          ];
    return { tag: '进阶邀战', text: quotes[idx] };
  }

  if (diff.tierIndex === 3) {
    const quotes =
      opts.depth >= 35
        ? [
            '进阶高速照样稳如节拍器，已经摸到高手门槛——敢不敢直面 LV.4 极难？',
            '不躲在简单档养老、凭硬实力杀穿进阶塔柱，这才是真本事的起点！',
            '全机关轮换也挡不住你的节奏，下一局试试极难档的 2.4× 狂暴倍率吧！',
          ]
        : [
            '敢告别简单舒适区、站上进阶赛场，你已经比大多数人更有锋芒！',
            '进阶档的速度与机关才是真正的试金石，稳住落点，再冲一局必破纪录！',
            '不再待在简单档原地踏步——适应这股提速感，高分马上成倍爆发！',
          ];
    return { tag: '实力试金', text: quotes[idx] };
  }

  if (diff.tierIndex === 4) {
    const quotes =
      opts.depth >= 28 || opts.isNewBest
        ? [
            '零热身、极窄窗还能杀出重围，这份刀尖反应才是货真价实的真本事！',
            '在高手极难档打出这份战绩，你的指尖已经自带反重力雷达！',
            '高压高速下每一次松手都精准卡点——距离地狱之门只差临门一脚！',
          ]
        : [
            '敢把滑杆拉到极难档就已经足够硬核，顶住这股压迫感，下次直接撕穿！',
            '极难档零容错起步，能在这里站稳脚跟的每一层都含金量拉满！',
            '高手都在这里磨刀——适应这股紧促弹跳节拍，你很快就能统治极难！',
          ];
    return { tag: '硬核锋芒', text: quotes[idx] };
  }

  const quotes =
    opts.depth >= 18 || opts.isNewBest
      ? [
          '在零容错的地狱修罗场杀出这条血路，无需多言，你就是真正的破层怪物！',
          '3× 以上狂暴倍率、极限变速下依然稳如磐石——这座塔为你立碑！',
          '敢在地狱档登顶的绝非凡人，这份极限操作配得上最高敬意！',
        ]
      : [
          '直面最凶险的地狱难度毫不退缩，能在这里砸穿的每一层都是硬骨头！',
          '地狱档没有任何侥幸空间，敢来挑战本身就是顶尖玩家的魄力！',
          '修罗场从不温柔，记下刚才那一拍的节奏，下一次直接掀翻地狱塔顶！',
        ];
  return { tag: '地狱敬意', text: quotes[idx] };
}

export const THEME_PRESETS: CustomThemeConfig[] = [
  DEFAULT_THEME,
  NAIWA_THEME,
  {
    id: 'paper_ink',
    name: '宣纸炭墨',
    bg: '#F6F4EE',
    fg: '#181715',
    hazard: '#181715',
  },
  NIGHT_THEME,
  SOFT_DARK_THEME,
  {
    id: 'crimson_alert',
    name: '赤线警戒',
    bg: '#FFFFFF',
    fg: '#111111',
    hazard: '#DC2626',
  },
  {
    id: 'blueprint',
    name: '建筑蓝图',
    bg: '#F4F8FF',
    fg: '#0F294A',
    hazard: '#1D4ED8',
  },
  {
    id: 'amber_foundry',
    name: '工业琥珀',
    bg: '#FAF7F2',
    fg: '#1C1917',
    hazard: '#D97706',
  },
  {
    id: 'forest_mono',
    name: '松烟黛绿',
    bg: '#F4F7F4',
    fg: '#10231B',
    hazard: '#15803D',
  },
  {
    id: 'cobalt_studio',
    name: '电光钴蓝',
    bg: '#FFFFFF',
    fg: '#0B132B',
    hazard: '#2563EB',
  },
  {
    id: 'slate_steel',
    name: '冷灰工业',
    bg: '#EEF0F3',
    fg: '#181C22',
    hazard: '#334155',
  },
  {
    id: 'obsidian_gold',
    name: '黑金曜石',
    bg: '#0D0D0F',
    fg: '#F3F0E6',
    hazard: '#D97706',
  },
];

export function getThemeEquipmentKey(profile: PlayerProfile): string {
  if (profile.naiwaMode) return 'naiwa';
  if (profile.softMode) return 'soft';
  return profile.equipped.theme.id;
}

export function getThemeLoadout(profile: PlayerProfile): EquippedLoadout {
  const loadout: EquippedLoadout = {
    ...profile.equipped,
    orb: profile.naiwaMode ? 'naiwa' : 'classic',
    fx: 'blocks',
    tower: 'hatch',
    ...profile.appearanceOverrides,
  };
  if (loadout.orb === 'custom_image' && !loadout.customOrbImage) {
    loadout.orb = profile.naiwaMode ? 'naiwa' : 'classic';
  }
  return loadout;
}

export const RUN_PERKS: RunPerkDef[] = [
  {
    id: 'heavy_cleave',
    name: '重砸多穿一层',
    desc: '高点重砸额外多贯穿 1 层安全块，并直接震碎铁甲',
    tag: '爆发',
    tier: 'core',
  },
  {
    id: 'bullet_time',
    name: '命中延长减速',
    desc: '命中刀尖星标或穿针窄门时，慢动作时长翻倍',
    tag: '控速',
    tier: 'core',
  },
  {
    id: 'edge_dancer',
    name: '擦边多得分',
    desc: '危险擦边判定窗口扩大，每次擦边额外充能 25% 狂热并 +4 分',
    tag: '擦边',
    tier: 'core',
  },
  {
    id: 'armor_breaker',
    name: '连击加快破甲',
    desc: '达到 3 连击即可直接一击粉碎铁甲块，破甲得分 +3',
    tag: '攻坚',
    tier: 'core',
  },
  {
    id: 'aegis_loop',
    name: '挡击延长保护',
    desc: '护盾挡住撞击后，多保护你 0.7 秒。',
    tag: '容错',
    tier: 'core',
  },
  {
    id: 'overclock',
    name: '连破更快进入超神',
    desc: '狂热所需连击降低 2 层，但结束时弹跳高度更高',
    tag: '节奏',
    tier: 'core',
  },
  {
    id: 'greed_multiplier',
    name: '破层多得分',
    desc: '本局所有得分与碎晶收益提升 60%，但狂热时间缩减 0.25 秒',
    tag: '高回报',
    tier: 'rare',
  },
  {
    id: 'gear_master',
    name: '击中齿轮减速',
    desc: '砸穿转向齿轮时额外 +5 分并触发 0.9 秒微减速',
    tag: '机关',
    tier: 'core',
  },
  {
    id: 'shockwave_core',
    name: '挡击震碎两层',
    desc: '触发狂热穿透或护盾偏折瞬间，额外震碎下方 2 层',
    tag: '爆发',
    tier: 'rare',
  },
  {
    id: 'apex_magnet',
    name: '跃起扩大重砸窗口',
    desc: '高点重砸节拍窗口延长 65%，暴击砸层额外 +4 分',
    tag: '节拍',
    tier: 'core',
  },
  {
    id: 'phantom_step',
    name: '结束超神短暂无敌',
    desc: '狂热结束与续关后的无敌安全期延长 0.9 秒，容错拉满',
    tag: '容错',
    tier: 'core',
  },
  {
    id: 'crystal_siphon',
    name: '连破赚取碎晶',
    desc: '每次击碎星标或达成 8 连击，局内直接掠夺 +2 碎晶',
    tag: '收益',
    tier: 'rare',
  },
  {
    id: 'needle_sniper',
    name: '穿窄门多破一层',
    desc: '命中穿针窄门额外 +10 分、直充 55% 狂热并多穿 1 层',
    tag: '攻坚',
    tier: 'rare',
  },
  {
    id: 'flow_surge',
    name: '连破提升下坠速度',
    desc: '连破穿透速度上限提升 30%，8 连击起每层额外 +2 分',
    tag: '节奏',
    tier: 'core',
  },
  {
    id: 'time_bank',
    name: '每破十二层减速',
    desc: '每砸穿 12 层自动开启 0.85 秒免费子弹时间，轻松读秒',
    tag: '控速',
    tier: 'rare',
  },
  {
    id: 'last_stand',
    name: '挡一次撞击',
    desc: '本局首次撞上斜纹免死弹起，并立刻反手开启 1.2 秒狂热',
    tag: '奇袭',
    tier: 'rare',
  },
];

export interface ModeMeta {
  id: GameMode;
  name: string;
  shortName: string;
  subtitle: string;
  ruleSummary: string;
}

export const SPECIAL_MODES: readonly (ModeMeta & { id: SpecialMode })[] = [
  { id: 'bank', name: '落袋为安', shortName: '落袋为安', subtitle: '90 秒押注',
    ruleSummary: '轻点拿基础分。长按让待结算分指数增长，松手入账，撞斜纹烧掉整波分。' },
  { id: 'resonance', name: '双色共振', shortName: '双色共振', subtitle: '同色连消',
    ruleSummary: '同色连破翻倍，换色重新计数。连满 5 层炸穿下方 6 层，撞斜纹扣一条命。' },
  { id: 'rhythm', name: '卡拍破甲', shortName: '卡拍破甲', subtitle: '节拍打击',
    ruleSummary: '跟着鼓点轻点，准拍一击破除三格护甲。漏拍会让塔身上升，破层可退压。' },
  { id: 'freeze', name: '时停破层', shortName: '时停破层', subtitle: '动静切换',
    ruleSummary: '松手时世界只以 5% 流速前进，按下全速执行。先看清斜纹，再一口气破层。' },
  { id: 'needle', name: '穿针引线', shortName: '穿针引线', subtitle: '极窄靶心',
    ruleSummary: '85% 的圆环都是陷阱。只允许单点，命中绿口正中央可额外贯通两层。' },
  { id: 'distortion', name: '规则畸变', shortName: '规则畸变', subtitle: '十层变法',
    ruleSummary: '每 10 层换一条规则。跟着提示应对红绿反转、按停松破、护甲隐身和重力骤变。' },
  { id: 'sonar', name: '声呐盲潜', shortName: '声呐盲潜', subtitle: '回声记忆',
    ruleSummary: '轻点破层发出回声，照亮下方 5 层共 0.8 秒。趁雾散记住安全块的走向。' },
  { id: 'core', name: '核心攻坚', shortName: '核心攻坚', subtitle: '三层首领',
    ruleSummary: '破 15 层后迎战 30 点核心。长按打旋转弱点，看到预警马上松手。' },
  { id: 'community', name: '全服共掘', shortName: '全服共掘', subtitle: '本地赛季',
    ruleSummary: '凿穿本地百万层母塔。每万层记下尾刀者，每十万层解锁一款配色。' },
  { id: 'heat', name: '过热警戒', shortName: '过热警戒', subtitle: '温度控分',
    ruleSummary: '按住和破层都会升温。70% 起破层得分 ×2.5，满温会停砸并断连，松手可散热。' },
  { id: 'collapse', name: '坍塌逃生', shortName: '坍塌逃生', subtitle: '向下逃生',
    ruleSummary: '塌方线越追越快。每连破 4 层就能震退它，撞上斜纹会被反弹并让它逼近。' },
];

export function isSpecialMode(mode: GameMode): mode is SpecialMode {
  return SPECIAL_MODES.some((item) => item.id === mode);
}

export const BANK_DURATION = 90;
export const RHYTHM_BEAT_SECONDS = 0.6;
export const RHYTHM_HIT_WINDOW = 0.085;
export const RESONANCE_COLORS = { green: '#69C49E', blue: '#83AEE7' } as const;

export const MODE_LIST: ModeMeta[] = [
  {
    id: 'endless',
    name: '无尽破层',
    shortName: '无尽',
    subtitle: '随机机关 + 芯片构筑',
    ruleSummary: '每局全新随机塔阵，突破节点可无打断刺破三选一强化层',
  },
  {
    id: 'daily',
    name: '今日同图',
    shortName: '今日同图',
    subtitle: '全网同日同机关竞技',
    ruleSummary: '每日固定种子公平冲榜，纯拼节奏判断与刀尖操作',
  },
  {
    id: 'blitz',
    name: '极速六十秒',
    shortName: '极速',
    subtitle: '60 秒极限抢层',
    ruleSummary: '撞上斜纹会眩晕 0.8 秒并向上回弹两层',
  },
  {
    id: 'stage',
    name: '节拍试炼',
    shortName: '试炼',
    subtitle: '主题机关阶梯闯关',
    ruleSummary: '逐关攻破剪刀门、铁甲阵与呼吸禁区，赢取碎晶',
  },
  ...SPECIAL_MODES,
];

export const MILESTONES = [10, 20, 30, 50, 75, 100, 130, 160, 200, 300, 500];

export const RANK_TIERS = [
  { min: 200, title: '虚空造物主' },
  { min: 140, title: '无重力传说' },
  { min: 100, title: '反重力怪物' },
  { min: 70, title: '失重破坏王' },
  { min: 45, title: '人形节拍器' },
  { min: 28, title: '擦边艺术家' },
  { min: 15, title: '破层行者' },
  { min: 6, title: '节奏学徒' },
  { min: 0, title: '初入塔顶' },
] as const;

export function getRankTitle(depth: number): string {
  for (const tier of RANK_TIERS) {
    if (depth >= tier.min) return tier.title;
  }
  return '初入塔顶';
}

export function computePercentile(depth: number): string {
  if (depth <= 0) return '1.2';
  const raw = 100 * (1 - Math.exp(-depth / 22));
  const clamped = Math.min(99.9, Math.max(1.2, raw));
  return clamped.toFixed(1);
}

export function computeMilestoneHook(
  depth: number,
  prevBest: number,
  isNewBest: boolean
): { text: string; tag: string } {
  if (!isNewBest && prevBest > 5 && depth < prevBest && prevBest - depth <= 6) {
    return {
      text: `距离打破个人纪录（${prevBest} 层）仅差 ${prevBest - depth} 层`,
      tag: '差一点',
    };
  }
  for (const m of MILESTONES) {
    if (depth < m) {
      return {
        text: `距离突破 ${m} 层仅差 ${m - depth} 层`,
        tag: `目标 ${m} 层`,
      };
    }
  }
  return {
    text: '已超越 500 层极限，继续刷新最高深度',
    tag: '巅峰',
  };
}

export const ORB_SKINS: SkinItem<OrbSkinId>[] = [
  {
    id: 'classic',
    category: 'orb',
    name: '经典原点',
    desc: '经典实心球体，利落几何高光',
    price: 0,
  },
  {
    id: 'naiwa',
    category: 'orb',
    name: '奶娃球球',
    desc: '圆滚滚的奶蛙，破层时捧腹大笑',
    price: 0,
  },
  {
    id: 'slime',
    category: 'orb',
    name: '像素史莱姆',
    desc: '像素果冻，回弹时咕啵一声',
    price: 0,
  },
  {
    id: 'dafeiyu',
    category: 'orb',
    name: '像素大肥鱼',
    desc: '蓝色像素鲸鱼娘，回弹时叮一下',
    price: 0,
  },
  {
    id: 'hollow',
    category: 'orb',
    name: '空心靶环',
    desc: '双层同心圆环，内嵌悬浮核心',
    price: 60,
  },
  {
    id: 'diamond',
    category: 'orb',
    name: '棱镜切面',
    desc: '旋转八面菱晶，下砸时锐利延展',
    price: 90,
  },
  {
    id: 'hex_core',
    category: 'orb',
    name: '六角蜂核',
    desc: '正六边形几何装甲外壳，内嵌呼吸核',
    price: 110,
  },
  {
    id: 'crosshair',
    category: 'orb',
    name: '准星标尺',
    desc: '自带十字瞄准刻度的精密球体',
    price: 120,
  },
  {
    id: 'sawblade',
    category: 'orb',
    name: '锯齿飞轮',
    desc: '高速自转工业切刃，下砸凌厉切割',
    price: 140,
  },
  {
    id: 'pixel',
    category: 'orb',
    name: '墨方积木',
    desc: '硬朗直角方块核心，复古像素质感',
    price: 150,
  },
  {
    id: 'shuriken',
    category: 'orb',
    name: '十字手里剑',
    desc: '高速疾转的四刃几何飞镖核心',
    price: 160,
  },
  {
    id: 'prism_eye',
    category: 'orb',
    name: '全视棱瞳',
    desc: '极简几何竖瞳，随塔身旋转实时凝视',
    price: 180,
  },
  {
    id: 'eclipse',
    category: 'orb',
    name: '日蚀双环',
    desc: '偏心日蚀新月影，外绕极细轨道光环',
    price: 190,
  },
  {
    id: 'orbit',
    category: 'orb',
    name: '双星伴轨',
    desc: '两枚微型卫星环绕主核公转',
    price: 200,
  },
  {
    id: 'radar',
    category: 'orb',
    name: '声纳扫描',
    desc: '内置实时旋转雷达扫描扇面与十字尺',
    price: 210,
  },
  {
    id: 'cube_wire',
    category: 'orb',
    name: '线框立方',
    desc: '双层错位旋转的建筑几何线框立方核',
    price: 240,
  },
  {
    id: 'taiji',
    category: 'orb',
    name: '阴阳流转',
    desc: '黑白互嵌旋转太极，反色时反转极性',
    price: 0,
    unlockHint: '达成「反色行者」成就解锁',
    achievementId: 'ach_overdrive_3',
  },
  {
    id: 'comet',
    category: 'orb',
    name: '残影彗核',
    desc: '高速下坠时拖出多层几何残影',
    price: 0,
    unlockHint: '达成「百层破界」成就解锁',
    achievementId: 'ach_depth_100',
  },
  {
    id: 'singularity',
    category: 'orb',
    name: '黑洞视界',
    desc: '双层交叉吸积轨道环绕黑曜奇点',
    price: 0,
    unlockHint: '达成「天穹穿行者」成就解锁',
    achievementId: 'ach_depth_250',
  },
];

export const FX_SKINS: SkinItem<FxStyleId>[] = [
  {
    id: 'blocks',
    category: 'fx',
    name: '几何碎块',
    desc: '经典方正石板飞溅效果',
    price: 0,
  },
  {
    id: 'shards',
    category: 'fx',
    name: '锋利三角',
    desc: '高速旋转的锐角玻璃碎片',
    price: 80,
  },
  {
    id: 'ink',
    category: 'fx',
    name: '墨点涟漪',
    desc: '水墨圆滴与扩散同心冲击环',
    price: 120,
  },
  {
    id: 'confetti',
    category: 'fx',
    name: '几何飘带',
    desc: '细长翻飞的黑白建筑彩带切片',
    price: 130,
  },
  {
    id: 'sparks',
    category: 'fx',
    name: '星芒射线',
    desc: '击碎瞬间迸发锐利短线射线',
    price: 160,
  },
  {
    id: 'cross',
    category: 'fx',
    name: '十字星尘',
    desc: '凌厉旋转的几何十字星标四散飞溅',
    price: 170,
  },
  {
    id: 'rings',
    category: 'fx',
    name: '声波音环',
    desc: '空心圆环四散飞跃，节奏感极强',
    price: 190,
  },
  {
    id: 'hex',
    category: 'fx',
    name: '六边晶屑',
    desc: '蜂窝六边形棱片高速旋裂飞出',
    price: 200,
  },
  {
    id: 'glitch',
    category: 'fx',
    name: '横向切片',
    desc: '长短错落的扫描条高速横向撕裂',
    price: 220,
  },
  {
    id: 'lightning',
    category: 'fx',
    name: '量子电弧',
    desc: '高压折线闪电瞬间撕裂整层塔面',
    price: 0,
    unlockHint: '达成「穿针圣手」成就解锁',
    achievementId: 'ach_gate_10',
  },
];

export const TOWER_SKINS: SkinItem<TowerStyleId>[] = [
  {
    id: 'hatch',
    category: 'tower',
    name: '经典斜纹',
    desc: '高辨识度 45° 建筑剖面斜线',
    price: 0,
  },
  {
    id: 'grid',
    category: 'tower',
    name: '精密网格',
    desc: '正交十字格栅警示纹路',
    price: 75,
  },
  {
    id: 'dots',
    category: 'tower',
    name: '波点矩阵',
    desc: '随圆柱曲率疏密渐变的半调波点',
    price: 95,
  },
  {
    id: 'bars',
    category: 'tower',
    name: '竖向栅栏',
    desc: '随圆柱曲率收缩的等距竖条',
    price: 110,
  },
  {
    id: 'zigzag',
    category: 'tower',
    name: '锯齿闪电',
    desc: '连续尖锐锯齿警示波纹，极高辨识度',
    price: 140,
  },
  {
    id: 'double',
    category: 'tower',
    name: '双线禁区',
    desc: '粗细交替的建筑双线斜纹',
    price: 150,
  },
  {
    id: 'bricks',
    category: 'tower',
    name: '工业砖砌',
    desc: '错缝建筑石砖砌体结构剖面',
    price: 175,
  },
  {
    id: 'chevron',
    category: 'tower',
    name: '警报折箭',
    desc: '锐利连续人字折纹，视觉冲击力拉满',
    price: 190,
  },
  {
    id: 'pulse_wave',
    category: 'tower',
    name: '脉冲波形',
    desc: '高低错落的示波器声波柱阵列',
    price: 0,
    unlockHint: '达成「硬核试炼」成就解锁',
    achievementId: 'ach_hard_30',
  },
];

export const ALL_SKINS: SkinItem[] = [...ORB_SKINS, ...FX_SKINS, ...TOWER_SKINS];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach_core_3',
    category: 'mode',
    title: '核心拆解员',
    desc: '在核心攻坚累计击破 3 个核心',
    reward: 60,
    target: 3,
    unit: '个',
    badgeIcon: 'shield',
  },
  // 深度（6 枚）
  {
    id: 'ach_depth_10',
    category: 'depth',
    title: '破冰起步',
    desc: '单局突破 10 层，正式踏入塔柱挑战',
    reward: 20,
    target: 10,
    unit: '层',
    badgeIcon: 'layers',
  },
  {
    id: 'ach_depth_20',
    category: 'depth',
    title: '初见锋芒',
    desc: '单局突破 20 层',
    reward: 25,
    target: 20,
    unit: '层',
    badgeIcon: 'layers',
  },
  {
    id: 'ach_depth_50',
    category: 'depth',
    title: '半百贯通',
    desc: '单局突破 50 层',
    reward: 60,
    target: 50,
    unit: '层',
    badgeIcon: 'layers',
  },
  {
    id: 'ach_depth_100',
    category: 'depth',
    title: '百层破界',
    desc: '单局突破 100 层（解锁「残影彗核」）',
    reward: 150,
    target: 100,
    unit: '层',
    badgeIcon: 'crown',
  },
  {
    id: 'ach_depth_150',
    category: 'depth',
    title: '深渊统治者',
    desc: '单局突破 150 层',
    reward: 240,
    target: 150,
    unit: '层',
    badgeIcon: 'crown',
  },
  {
    id: 'ach_depth_250',
    category: 'depth',
    title: '天穹穿行者',
    desc: '单局突破 250 层（解锁「黑洞视界」）',
    reward: 400,
    target: 250,
    unit: '层',
    badgeIcon: 'crown',
  },

  // 技巧（11 枚）
  {
    id: 'ach_tutorial_beat',
    category: 'skill',
    title: '超越自我',
    desc: '单局得分超越自己在新手引导锁定的目标分',
    reward: 45,
    target: 1,
    unit: '次',
    badgeIcon: 'target',
  },
  {
    id: 'ach_combo_12',
    category: 'skill',
    title: '一气呵成',
    desc: '单次长按连击达到 12 层',
    reward: 35,
    target: 12,
    unit: '连击',
    badgeIcon: 'zap',
  },
  {
    id: 'ach_combo_25',
    category: 'skill',
    title: '停不下来',
    desc: '单次长按连击达到 25 层',
    reward: 90,
    target: 25,
    unit: '连击',
    badgeIcon: 'zap',
  },
  {
    id: 'ach_nearmiss_5',
    category: 'skill',
    title: '刀尖舞者',
    desc: '单局完成 5 次危险擦边',
    reward: 50,
    target: 5,
    unit: '次',
    badgeIcon: 'target',
  },
  {
    id: 'ach_overdrive_3',
    category: 'skill',
    title: '反色行者',
    desc: '单局触发 3 次狂热穿透（解锁「阴阳流转」）',
    reward: 80,
    target: 3,
    unit: '次',
    badgeIcon: 'flame',
  },
  {
    id: 'ach_crit_5',
    category: 'skill',
    title: '重锤节拍',
    desc: '累计触发 10 次高点重砸',
    reward: 45,
    target: 10,
    unit: '次',
    badgeIcon: 'zap',
  },
  {
    id: 'ach_shield_save',
    category: 'skill',
    title: '绝处逢生',
    desc: '触发偏折护盾挡下致命斜纹',
    reward: 40,
    target: 1,
    unit: '次',
    badgeIcon: 'shield',
  },
  {
    id: 'ach_star_20',
    category: 'skill',
    title: '星标猎手',
    desc: '累计击碎 20 个刀尖星标',
    reward: 65,
    target: 20,
    unit: '个',
    badgeIcon: 'star',
  },
  {
    id: 'ach_gate_10',
    category: 'skill',
    title: '穿针圣手',
    desc: '累计命中 10 次穿针窄门（解锁「量子电弧」）',
    reward: 85,
    target: 10,
    unit: '次',
    badgeIcon: 'target',
  },
  {
    id: 'ach_gear_15',
    category: 'skill',
    title: '逆流掌控',
    desc: '累计击碎 15 个转向齿轮',
    reward: 75,
    target: 15,
    unit: '个',
    badgeIcon: 'zap',
  },
  {
    id: 'ach_perk_3',
    category: 'skill',
    title: '芯片构筑师',
    desc: '在无尽模式单局装配 3 枚破层强化芯片',
    reward: 70,
    target: 3,
    unit: '枚',
    badgeIcon: 'star',
  },

  // 模式与难度（8 枚）
  {
    id: 'ach_daily_30',
    category: 'mode',
    title: '每日先锋',
    desc: '在今日同图模式突破 30 层',
    reward: 45,
    target: 30,
    unit: '层',
    badgeIcon: 'target',
  },
  {
    id: 'ach_daily_streak_3',
    category: 'mode',
    title: '连日打卡',
    desc: '连续 3 天完成今日同图挑战',
    reward: 85,
    target: 3,
    unit: '天',
    badgeIcon: 'clock',
  },
  {
    id: 'ach_blitz_60',
    category: 'mode',
    title: '极速狂飙',
    desc: '在极速六十秒模式突破 60 层',
    reward: 70,
    target: 60,
    unit: '层',
    badgeIcon: 'clock',
  },
  {
    id: 'ach_stage_5',
    category: 'mode',
    title: '试炼新星',
    desc: '通过节拍试炼第 5 关',
    reward: 60,
    target: 5,
    unit: '关',
    badgeIcon: 'star',
  },
  {
    id: 'ach_stage_15',
    category: 'mode',
    title: '试炼大师',
    desc: '通过节拍试炼第 15 关',
    reward: 160,
    target: 15,
    unit: '关',
    badgeIcon: 'crown',
  },
  {
    id: 'ach_stage_25',
    category: 'mode',
    title: '终极试炼官',
    desc: '通过节拍试炼第 25 关',
    reward: 260,
    target: 25,
    unit: '关',
    badgeIcon: 'crown',
  },
  {
    id: 'ach_hard_30',
    category: 'mode',
    title: '硬核试炼',
    desc: '难度滑杆 ≥ 75 下单局突破 30 层（解锁「脉冲波形」）',
    reward: 110,
    target: 30,
    unit: '层',
    badgeIcon: 'flame',
  },
  {
    id: 'ach_hell_20',
    category: 'mode',
    title: '地狱生还',
    desc: '难度滑杆 ≥ 90 下单局突破 20 层',
    reward: 150,
    target: 20,
    unit: '层',
    badgeIcon: 'flame',
  },

  // 生涯（5 枚）
  {
    id: 'ach_career_200',
    category: 'career',
    title: '破层常客',
    desc: '累计砸穿 200 层',
    reward: 35,
    target: 200,
    unit: '层',
    badgeIcon: 'layers',
  },
  {
    id: 'ach_career_1000',
    category: 'career',
    title: '千层凿穿',
    desc: '累计砸穿 1000 层',
    reward: 120,
    target: 1000,
    unit: '层',
    badgeIcon: 'flame',
  },
  {
    id: 'ach_career_3000',
    category: 'career',
    title: '无尽穿凿者',
    desc: '累计砸穿 3000 层',
    reward: 240,
    target: 3000,
    unit: '层',
    badgeIcon: 'crown',
  },
  {
    id: 'ach_career_runs_20',
    category: 'career',
    title: '越战越勇',
    desc: '累计完成 20 局挑战',
    reward: 50,
    target: 20,
    unit: '局',
    badgeIcon: 'shield',
  },
  {
    id: 'ach_skins_6',
    category: 'career',
    title: '收藏行家',
    desc: '在外观工坊累计解锁 6 款外观',
    reward: 65,
    target: 6,
    unit: '款',
    badgeIcon: 'star',
  },
];

const DAILY_MISSION_POOL: DailyMissionDef[] = [
  { id: 'm_depth_60', title: '累计砸穿 60 层', type: 'depth', target: 60, reward: 30 },
  { id: 'm_depth_150', title: '累计砸穿 150 层', type: 'depth', target: 150, reward: 55 },
  { id: 'm_combo_10', title: '单局达成 10 连击', type: 'combo', target: 10, reward: 35 },
  { id: 'm_combo_18', title: '单局达成 18 连击', type: 'combo', target: 18, reward: 60 },
  { id: 'm_nearmiss_4', title: '累计完成 4 次擦边', type: 'nearMiss', target: 4, reward: 40 },
  { id: 'm_overdrive_3', title: '累计触发 3 次狂热穿透', type: 'overdrive', target: 3, reward: 40 },
  { id: 'm_runs_4', title: '完成 4 局任意模式', type: 'runs', target: 4, reward: 30 },
  { id: 'm_stars_5', title: '累计击碎 5 个刀尖星标', type: 'stars', target: 5, reward: 45 },
  { id: 'm_blitz_35', title: '极速模式单局突破 35 层', type: 'blitzDepth', target: 35, reward: 50 },
];

export function generateDailyMissions(dateIso: string): DailyMissionDef[] {
  const rng = createPRNG(hashString(`BREACH-MISSIONS-${dateIso}`));
  const pool = [...DAILY_MISSION_POOL];
  const picked: DailyMissionDef[] = [];
  const usedTypes = new Set<string>();

  while (picked.length < 3 && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    const candidate = pool.splice(idx, 1)[0];
    if (usedTypes.has(candidate.type) && pool.length >= 3 - picked.length) {
      continue;
    }
    usedTypes.add(candidate.type);
    picked.push(candidate);
  }
  return picked;
}

const STAGE_THEMES: Array<{
  name: string;
  ruleDesc: string;
  preferredMod: StageConfig['preferredMod'];
  armorChance: number;
  starChance: number;
  gearChance: number;
}> = [
  {
    name: '错位初阵',
    ruleDesc: '相间断层与剪刀门，考验急停与再次切入',
    preferredMod: 'steady',
    armorChance: 0.08,
    starChance: 0.16,
    gearChance: 0.1,
  },
  {
    name: '呼吸变速',
    ruleDesc: '塔层速度周期起伏，找准慢拍重砸突破',
    preferredMod: 'pulse',
    armorChance: 0.14,
    starChance: 0.16,
    gearChance: 0.12,
  },
  {
    name: '铁甲重阵',
    ruleDesc: '大量双层铁甲，利用高点重砸一击劈穿',
    preferredMod: 'steady',
    armorChance: 0.36,
    starChance: 0.16,
    gearChance: 0.1,
  },
  {
    name: '欺骗急停',
    ruleDesc: '斜纹会突然刹停后猛甩，切忌无脑长按',
    preferredMod: 'pause',
    armorChance: 0.18,
    starChance: 0.18,
    gearChance: 0.14,
  },
  {
    name: '逆转齿轮',
    ruleDesc: '频繁触发全塔转向齿轮与钟摆反转',
    preferredMod: 'oscillate',
    armorChance: 0.2,
    starChance: 0.18,
    gearChance: 0.24,
  },
  {
    name: '深渊混编',
    ruleDesc: '呼吸禁区、穿针窄门与全机关混合试炼',
    preferredMod: 'mixed',
    armorChance: 0.26,
    starChance: 0.2,
    gearChance: 0.18,
  },
];

export const DAILY_CLEAR_DEPTH = 45;

export function getStageConfig(stageNumber: number, timeTrials = true): StageConfig {
  const n = Math.max(1, Math.floor(stageNumber));
  const theme = STAGE_THEMES[(n - 1) % STAGE_THEMES.length];
  const cycle = Math.floor((n - 1) / STAGE_THEMES.length);
  const targetDepth = Math.min(90, 16 + (n - 1) * 4);
  const speedMult = Math.min(1.68, 0.96 + (n - 1) * 0.055);
  const hazardDensity = Math.min(0.54, 0.28 + (n - 1) * 0.016);
  const reward = 30 + n * 10;
  const specialRule = timeTrials && n % 6 === 3 ? 'freeze' : n % 6 === 0 ? 'bank' : undefined;

  return {
    stage: n,
    name: specialRule === 'freeze' ? '时停破层' : specialRule === 'bank' ? '落袋为安' : cycle === 0 ? theme.name : `${theme.name} · 进阶 ${cycle + 1}`,
    specialRule,
    targetDepth,
    ruleDesc: specialRule === 'freeze' ? '松手时塔层以 5% 转速慢放，按下后加速至 120%' :
      specialRule === 'bank' ? '长按叠加悬空分，安全松手入账，撞斜纹烧掉押注' : theme.ruleDesc,
    reward,
    speedMult,
    hazardDensity,
    armorChance: Math.min(0.45, theme.armorChance + cycle * 0.05),
    starChance: theme.starChance,
    gearChance: theme.gearChance,
    preferredMod: theme.preferredMod,
  };
}
