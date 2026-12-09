import { clampDifficulty, isDebuffMechanic, MECHANIC_IDS, MECHANIC_TRIGGER, TOWER_MECHANICS, shieldDepth, STANDARD_SUPPLIES, supplyDepth, supplyInterval,
  type GeniusDrill, type MechanicBand, type MechanicGeometry, type StructureFixture, type TowerMechanic } from './TowerMechanics';
import { isSpecialMode, getTowerDifficulty, getStageConfig, RUN_PERKS, TWO_PI } from '../config';
import { BOSS_ARMOR, NEEDLE_SAFE_RATIO, getDistortionRule } from './SpecialRules';
import { createPRNG, hashString, normalizeAngle } from '../prng';
import type { GameMode, RotationMod, Slab, SlabSegment, SpecialMode } from '../types';
import { SHIELD_TUTORIAL_INDEX, TUTORIAL_GATE_CLOSED_ANGLE, TUTORIAL_GATE_INDEX } from './TutorialRules';

type SetPieceKind =
  | 'phase-wall'       // 错位断层墙：上下层安全区错开 145°~215°，长按必撞斜纹！
  | 'counter-scissors' // 反向剪刀门：相邻层方向相反，必须卡窗口对齐！
  | 'needle-gate'      // 穿针窄门：极窄高回报通道，四周大面积斜纹
  | 'gear-flip'        // 齿轮转向阵：穿插转向齿轮，打乱常规惯性
  | 'armor-trap'       // 铁甲诱饵：铁甲后紧接斜纹，考验二次起跳或高点重砸
  | 'breathing-ring'   // 呼吸伸缩禁区：斜纹扇区随节拍张合
  | 'burst-spiral';    // 顺势连砸爽段，紧接相位反制墙！

const WAVE_TITLES = [
  '第一波 · 错位断层',
  '第二波 · 剪刀对旋',
  '第三波 · 铁甲急停',
  '第四波 · 呼吸禁区',
  '第五波 · 深渊混编',
];

/**
 * 战术机关塔层生成器（支持 0–100 剪辑难度动态曲线）
 * - 简单档位（0–44）：开局自动铺设一大段宽裕顺滑的「长按直穿爽道」，让上手极具连破爽感，随后平稳切入机关博弈
 * - 高难档位（45–100）：零缓冲直接切入错位断层、剪刀门、穿针窄门、呼吸禁区与高速变速，极高操作上限
 */
export class TowerGenerator {
  private readonly rng: () => number;
  private readonly mode: GameMode;
  private readonly stageNumber: number;
  private readonly isTutorial: boolean;
  private readonly difficulty: number;
  private readonly runwayDrift: number;
  private readonly runwayStretch: number;
  private readonly runwayStarOffset: number;
  private readonly runwaySpeedScale: number;
  private readonly assisted: boolean;

  private nextIndex = 0;
  private prevSafeMid = 0;
  private setPieceQueue: SetPieceKind[] = [];
  private activeSetPiece: SetPieceKind = 'burst-spiral';
  private pieceRemaining = 0;
  private pieceDir = 1;
  private pieceSpeed = 1.85;
  private pieceMod: RotationMod = 'steady';
  private readonly mechanicsRng: () => number;
  private previousMechanic?: TowerMechanic;
  private nextMechanic = 7;
  private nextDebuff: number;
  private nextOtherMechanic = 7;
  private readonly baseProfile: ReturnType<typeof getTowerDifficulty>;
  private readonly dailyCliff = getTowerDifficulty(76, false, true);
  private readonly perkDepths: number[];
  private readonly perkInterval: number;

  constructor(
    private readonly seed: number,
    mode: GameMode,
    stageNumber = 1,
    isTutorial = false,
    difficulty = 25,
    assisted = false,
    private readonly genius = false,
    private readonly mechanicSpacing = 1,
    private readonly mechanicGeometry: MechanicGeometry = { placement: 'mixed', widthScale: 1 },
    private readonly disabledMechanics: readonly TowerMechanic[] = [],
  ) {
    this.rng = createPRNG(seed);
    this.mechanicsRng = createPRNG(hashString('mechanics:' + seed));
    this.mode = mode;
    this.stageNumber = stageNumber;
    this.isTutorial = isTutorial;
    this.difficulty = mode === 'daily' ? 25 : clampDifficulty(difficulty, genius);
    this.baseProfile = getTowerDifficulty(this.difficulty, genius, mode === 'daily');
    const tier = this.baseProfile.tierIndex;
    this.nextDebuff = [15, 12, 10, 9, 8, 7, 7][tier - 1];
    const intervalScale = [1.18, 1.11, 1.05, 1, .94, .86, .77][tier - 1];
    this.perkDepths = [12, 28, 47, 70, 97, 128, 162].map(depth => Math.round(depth * intervalScale));
    this.perkInterval = Math.round(37 * intervalScale);
    this.assisted = assisted;
    this.prevSafeMid = this.rng() * TWO_PI;
    this.runwayDrift = (this.rng() < 0.5 ? -1 : 1) * (0.7 + this.rng() * 0.5);
    this.runwayStretch = Math.floor(this.rng() * 5) - 2;
    this.runwayStarOffset = Math.floor(this.rng() * 5) - 2;
    this.runwaySpeedScale = 0.88 + this.rng() * 0.24;
  }

  public nextSlab(): Slab {
    const slab = this.generateSlab();
    if (this.assisted && slab.index < 15) {
      slab.baseSpeed *= 0.92;
      slab.currentVel *= 0.92;
      const safe = slab.segments.reduce((span, segment) => segment.type === 'hazard' ? span : span + segment.end - segment.start, 0);
      const room = TWO_PI - safe;
      if (room > 0 && safe > 0) {
        const gain = Math.min(room * 0.75, safe * 0.12);
        let cursor = 0;
        slab.segments = slab.segments.map((segment, index) => {
          const start = cursor;
          cursor += (segment.end - segment.start) * (segment.type === 'hazard' ? 1 - gain / room : 1 + gain / safe);
          return { ...segment, start, end: index === slab.segments.length - 1 ? TWO_PI : cursor };
        });
        slab.angle = normalizeAngle(slab.angle + (safe - (safe + gain)) / 2);
      }
    }
    this.placeMechanic(slab);
    return slab;
  }

  private placeMechanic(slab: Slab): void {
    if (this.isTutorial || this.mode === 'daily' || isSpecialMode(this.mode) || this.mechanicSpacing <= 0 || slab.index < this.nextMechanic) return;
    if (slab.supplyPerk || slab.shieldPickup || slab.core || slab.segments.some(part => part.type !== 'safe' && part.type !== 'hazard')) return;
    const tier = this.baseProfile.tierIndex;
    const supplyAt = supplyDepth(tier);
    const shieldAt = shieldDepth(tier);
    const level = slab.index + 1;
    const near = (first: number, interval: number) => {
      const offset = ((level - first) % interval + interval) % interval;
      return level >= first - 3 && Math.min(offset, interval - offset) <= 3;
    };
    if (near(shieldAt, 68) || (!this.genius && near(supplyAt, supplyInterval(tier))) ||
      (this.genius && this.isScheduledPerk(slab.index, 3))) return;
    const available = MECHANIC_IDS.filter(id => {
      if (id === this.previousMechanic || this.disabledMechanics.includes(id) || tier < TOWER_MECHANICS[id].minimumTier) return false;
      if (id === 'spikes' && !slab.segments.some(part => part.type === 'hazard')) return false;
      return slab.index >= (isDebuffMechanic(id) ? this.nextDebuff : this.nextOtherMechanic);
    });
    if (!available.length) return;
    // Serve whichever group has been waiting longer so the other group keeps its own cadence.
    const debuffFirst = this.nextDebuff <= this.nextOtherMechanic;
    const preferred = available.filter(id => isDebuffMechanic(id) === debuffFirst);
    const pool = preferred.length ? preferred : available;
    if (tier >= 6) pool.push(...pool.filter(id => TOWER_MECHANICS[id].minimumTier > 1));
    const random = this.mechanicsRng;
    const id = pool[Math.floor(random() * pool.length)];
    const band = this.makeMechanicBand(slab, id, this.mechanicGeometry);
    if (!band) return;
    const direction = id !== 'spikes' && random() < .5 ? -1 : 1;
    const trigger = MECHANIC_TRIGGER[id];
    const usesBand = trigger === 'contact' || (trigger === 'target' && !this.autoCollectBenefits) ||
      (trigger === 'breach' && this.usesLocalDebuff(slab.index));
    slab.mechanic = { id, direction, band: usesBand ? band : undefined };
    if (id === 'timedGate') {
      // The deadline is the challenge. Every approach angle is open until the gate closes.
      slab.segments = [{ start: 0, end: TWO_PI, type: 'safe' }];
      slab.breatheAmp = 0;
    }
    this.previousMechanic = id;
    const debuff = isDebuffMechanic(id);
    const interval = debuff ? [39, 32, 26, 16, 11, 8, 5][tier - 1] + random() * 4 : 20 + random() * 7;
    const next = slab.index + Math.max(5, Math.round(interval / this.mechanicSpacing));
    if (debuff) this.nextDebuff = next;
    else this.nextOtherMechanic = next;
    const recovery = tier === 7 ? 4 : tier === 6 ? 5 : 6;
    this.nextMechanic = slab.index + Math.max(4, Math.round(recovery / this.mechanicSpacing));
  }

  private get autoCollectBenefits() {
    return !this.genius && this.baseProfile.tierIndex === 1;
  }

  private usesLocalDebuff(index: number): boolean {
    const wholeLayerChance = [.10, .16, .28, .58, .72, .85, .92][this.baseProfile.tierIndex - 1];
    return createPRNG(hashString(`debuff-trigger:${this.seed}:${index}`))() >= wholeLayerChance;
  }

  private makeMechanicBand(slab: Slab, id: TowerMechanic | 'pickup', geometry: MechanicGeometry): MechanicBand | undefined {
    let segment = -1;
    let available = .78;
    slab.segments.forEach((part, index) => {
      if (part.type === 'safe' && part.end - part.start > available) {
        segment = index;
        available = part.end - part.start;
      }
    });
    if (segment < 0) return;
    const random = createPRNG(hashString(`mechanic-band:${this.seed}:${slab.index}:${id}`));
    const mix = Math.floor(random() * 5);
    const placement = geometry.placement;
    const mixed = placement === 'mixed';
    const moving = placement === 'moving' || (mixed && (mix === 2 || mix === 4));
    const breathing = placement === 'breathing' || (mixed && (mix === 3 || mix === 4));
    const centered = placement === 'center' || (mixed && mix === 0);
    const size = id === 'spikes' ? .13 + random() * .09 : .22 + random() * .14;
    const width = Math.max(.08, Math.min(.54, size * geometry.widthScale));
    const pulse = breathing ? .28 + random() * .13 : 0;
    const room = .46 - width * (1 + pulse) / 2;
    const drift = moving ? room * (.46 + random() * .27) : 0;
    const center = centered ? .5 : .5 + (random() * 2 - 1) * (room - drift);
    return { segment, center, width, drift, pulse, speed: 1.45 + random() * 1.25, phase: random() * TWO_PI };
  }

  public trainingSlab(index: number, lesson: GeniusDrill | TowerMechanic | StructureFixture | 'shield' | 'supply' | 'armor' | 'star' | 'gate' | 'gear',
    geometry?: MechanicGeometry): Slab {
    if (lesson === 'choice') return this.buildPerkSlab(index, -TWO_PI * .13);
    const slab = this.makeSafeSlab(index);
    if (lesson === 'shield') slab.shieldPickup = 'charge';
    else if (lesson === 'supply') slab.supplyPerk = 'overclock';
    else if (lesson === 'offset' || lesson === 'scissors' || lesson === 'breathing') {
      slab.segments = [{ start: 0, end: Math.PI * 1.24, type: 'safe' },
        { start: Math.PI * 1.24, end: TWO_PI, type: 'hazard' }];
      slab.angle = normalizeAngle(-Math.PI * .62 + (lesson === 'offset' && index % 2 ? Math.PI * .8 : 0));
      slab.baseSpeed = slab.currentVel = lesson === 'scissors' && index % 2 ? -1.25 : 1.25;
      if (lesson === 'breathing') { slab.breatheAmp = .36; slab.breatheSpeed = 2.25; }
    } else if (lesson === 'armor' || lesson === 'star' || lesson === 'gate' || lesson === 'gear') {
      slab.segments[0].type = lesson;
      if (lesson === 'armor') slab.segments[0].hp = 2;
    } else if (MECHANIC_TRIGGER[lesson] === 'target' || (geometry && MECHANIC_TRIGGER[lesson] === 'contact')) {
      const visibleArc = Math.PI * 1.025;
      slab.segments = [{ start: 0, end: visibleArc, type: 'safe' }, { start: visibleArc, end: TWO_PI, type: 'safe' }];
      const band = this.makeMechanicBand(slab, lesson, geometry ?? { placement: 'center', widthScale: 1 });
      slab.mechanic = { id: lesson, direction: 1, band };
      slab.angle = normalizeAngle(-visibleArc / 2);
      slab.baseSpeed = slab.currentVel = 0;
    } else if (lesson === 'spikes') {
      slab.segments = [{ start: 0, end: Math.PI * 1.5, type: 'safe' }, { start: Math.PI * 1.5, end: TWO_PI, type: 'spikes' }];
    } else slab.mechanic = { id: lesson, direction: 1 };
    if (geometry && (slab.shieldPickup || slab.supplyPerk)) {
      slab.pickupBand = this.makeMechanicBand(slab, 'pickup', geometry);
      slab.angle = Math.PI;
      slab.baseSpeed = slab.currentVel = 0;
    }
    return slab;
  }

  private makeSafeSlab(index: number): Slab {
    return { index, angle: 0, baseSpeed: .45, currentVel: .45, modType: 'steady',
      modPhase: 0, breatheAmp: 0, breatheSpeed: 0, segments: [{ start: 0, end: TWO_PI, type: 'safe' }] };
  }

  private isScheduledPerk(index: number, padding = 0): boolean {
    if (this.perkDepths.some(depth => Math.abs(depth - index) <= padding)) return true;
    const sinceLast = index - this.perkDepths[this.perkDepths.length - 1];
    if (sinceLast <= 0) return false;
    const offset = sinceLast % this.perkInterval;
    return offset <= padding || offset >= this.perkInterval - padding;
  }

  private get layoutProfile(): ReturnType<typeof getTowerDifficulty> {
    return this.mode === 'daily' && this.nextIndex > 15 ? this.dailyCliff : this.baseProfile;
  }

  private generateSlab(): Slab {
    const i = this.nextIndex++;
    if (this.isTutorial) {
      return this.buildTutorialSlab(i);
    }

    if (isSpecialMode(this.mode)) {
      return this.buildSpecialSlab(i, this.mode);
    }

    const tier = this.baseProfile.tierIndex;
    const shieldInterval = shieldDepth(tier);
    if (i + 1 >= shieldInterval && (i + 1 - shieldInterval) % 68 === 0) {
      const speed = this.runwaySpeedScale * Math.sign(this.runwayDrift);
      const slab: Slab = {
        index: i, angle: Math.PI, baseSpeed: speed, currentVel: speed,
        modType: 'steady', modPhase: 0, breatheAmp: 0, breatheSpeed: 0,
        shieldPickup: Math.floor((i + 1 - shieldInterval) / 68) % 2 === 0 ? 'charge' : 'timed',
        segments: [{ start: 0, end: TWO_PI, type: 'safe' }],
      };
      if (!this.autoCollectBenefits) slab.pickupBand = this.makeMechanicBand(slab, 'pickup', this.mechanicGeometry);
      return slab;
    }

    // 无尽模式强化里程碑层：直接生成三等分 1 / 2 / 3 独立样式强化层，不打断游戏进程！
    if (this.mode !== 'daily' && this.genius && this.isScheduledPerk(i)) {
      return this.buildPerkSlab(i, this.rng() * TWO_PI);
    }
    const supply = i + 1 - supplyDepth(tier);
    const interval = supplyInterval(tier);
    if (this.mode !== 'daily' && !this.genius && supply >= 0 && supply % interval === 0) {
      const slab = { ...this.makeSafeSlab(i), angle: Math.PI,
        supplyPerk: STANDARD_SUPPLIES[(supply / interval) % STANDARD_SUPPLIES.length] };
      return { ...slab, pickupBand: this.autoCollectBenefits ? undefined : this.makeMechanicBand(slab, 'pickup', this.mechanicGeometry) };
    }

    const diff = this.layoutProfile;
    const baseRunway = this.mode === 'stage'
      ? Math.min(diff.easyRunwayLayers, 6)
      : diff.easyRunwayLayers;
    const runwayLayers = this.mode === 'daily' ? 15 : Math.max(6, baseRunway + this.runwayStretch);

    // 畅爽 / 简单 / 进阶起步：根据档位安排体感差异极大的速度与直穿宽裕度
    if (runwayLayers > 0 && i < runwayLayers) {
      const safeRatio =
        this.mode === 'daily' || diff.tierIndex === 1
          ? 0.86
          : diff.tierIndex === 2
          ? 0.74
          : 0.56;
      const safeSpan = (safeRatio + (this.rng() - 0.5) * 0.07) * TWO_PI;
      const baseSpeed =
        (diff.tierIndex === 1 ? 0.62 : diff.tierIndex === 2 ? 1.15 : 1.72) *
        (this.mode === 'blitz' ? 1.12 : 1) * this.runwaySpeedScale * Math.sign(this.runwayDrift);
      // 紧贴正前方对齐并伴随轻盈顺势螺旋，长按即可一口气连破
      const drift = i * this.runwayDrift * (diff.tierIndex === 1 ? 0.025 : diff.tierIndex === 2 ? 0.048 : 0.08);
      const angle = normalizeAngle(-safeSpan * 0.52 + drift);
      this.prevSafeMid = normalizeAngle(angle + safeSpan * 0.5);

      let segments: SlabSegment[] = [
        { start: 0, end: safeSpan, type: 'safe' },
        { start: safeSpan, end: TWO_PI, type: 'hazard' },
      ];

      if (i === Math.max(this.mode === 'daily' ? 3 : 6, Math.floor(runwayLayers * 0.55) + this.runwayStarOffset)) {
        segments = this.injectSegment(segments, 'star', 0.26);
      }

      return {
        index: i,
        angle,
        baseSpeed,
        currentVel: baseSpeed,
        modType: 'steady',
        modPhase: 0,
        breatheAmp: 0,
        breatheSpeed: 0,
        segments,
      };
    }

    // 极难 / 地狱零热身首层：第一眼即以高速双/三斜纹与呼吸禁区建立极强压迫感！
    if (i === 0) {
      const hRatio = Math.max(0.28, Math.min(0.74, 0.36 + diff.hazardDelta));
      const hSpan = hRatio * TWO_PI;
      const safeSpan = TWO_PI - hSpan;
      this.prevSafeMid = safeSpan * 0.5;
      const spd = 1.65 * diff.speedMult * this.runwaySpeedScale * Math.sign(this.runwayDrift);
      const segments =
        diff.tierIndex === 5
          ? this.buildTripleHazard(Math.min(0.25, hRatio * 0.34) * TWO_PI)
          : diff.tierIndex === 4
          ? this.buildDualHazard(hSpan * 0.5)
          : [
              { start: 0, end: safeSpan, type: 'safe' as const },
              { start: safeSpan, end: TWO_PI, type: 'hazard' as const },
            ];
      return {
        index: 0,
        angle: normalizeAngle(-(segments[0].end - segments[0].start) * 0.5),
        baseSpeed: spd,
        currentVel: spd,
        modType: diff.tierIndex === 5 ? 'pulse' : 'steady',
        modPhase: this.rng() * TWO_PI,
        breatheAmp: diff.tierIndex === 5 ? 0.22 : diff.tierIndex === 4 ? 0.12 : 0,
        breatheSpeed: diff.tierIndex === 5 ? 3.8 : diff.tierIndex === 4 ? 2.6 : 0,
        segments,
      };
    }

    if (this.pieceRemaining <= 0) {
      this.pickNextSetPiece(i);
    }
    this.pieceRemaining--;

    return this.buildSetPieceSlab(i);
  }

  private buildPerkSlab(index: number, angle: number): Slab {
    const third = TWO_PI * .26;
    return {
      index, angle, baseSpeed: 0.82, currentVel: 0.82, modType: 'steady', modPhase: 0, breatheAmp: 0, breatheSpeed: 0,
      segments: [
        { start: 0, end: third, type: 'perk_1' },
        { start: third, end: third * 2, type: 'perk_2' },
        { start: third * 2, end: third * 3, type: 'perk_3' },
        { start: third * 3, end: TWO_PI, type: 'safe' },
      ],
      waveTag: '破层强化 · 长按刺破 1 / 2 / 3',
    };
  }

  private buildTutorialSlab(i: number): Slab {
    if (i === TUTORIAL_GATE_INDEX + 1) {
      return { ...this.makeSafeSlab(i), supplyPerk: 'overclock' };
    }
    const isGate = i === TUTORIAL_GATE_INDEX;
    const safeSpan = TWO_PI * (isGate ? 0.5 : 0.78);
    const speed = i > TUTORIAL_GATE_INDEX ? 0.9 : 0;
    return {
      index: i,
      angle: isGate ? TUTORIAL_GATE_CLOSED_ANGLE : i === SHIELD_TUTORIAL_INDEX + 6 ? 0.8 : normalizeAngle(-safeSpan / 2 + i * 0.042),
      baseSpeed: speed,
      currentVel: speed,
      modType: 'steady',
      modPhase: 0,
      breatheAmp: 0,
      breatheSpeed: 0,
      shieldPickup: i === SHIELD_TUTORIAL_INDEX ? 'charge' : undefined,
      segments: i >= SHIELD_TUTORIAL_INDEX && i < SHIELD_TUTORIAL_INDEX + 6
        ? [{ start: 0, end: TWO_PI, type: 'safe' }]
        : [
        { start: 0, end: safeSpan, type: 'safe' },
        { start: safeSpan, end: TWO_PI, type: 'hazard' },
      ],
    };
  }

  private pickNextSetPiece(depth: number): void {
    const r = this.rng;
    const diff = this.layoutProfile;
    const tier = diff.tierIndex;

    if (this.setPieceQueue.length === 0) {
      let bag: SetPieceKind[];
      if (tier >= 5) {
        // LV.5 地狱：全程高压机关，零缓冲直穿段
        bag = [
          'phase-wall',
          'counter-scissors',
          'needle-gate',
          'breathing-ring',
          'gear-flip',
          'armor-trap',
          'counter-scissors',
          'needle-gate',
        ];
      } else if (tier === 4) {
        // LV.4 极难：高密度双/三斜纹与窄门
        bag = [
          'phase-wall',
          'counter-scissors',
          'needle-gate',
          'breathing-ring',
          'gear-flip',
          'armor-trap',
          'phase-wall',
        ];
      } else if (tier === 1) {
        // LV.1 畅爽：以大段顺势连破为主，点缀温和错位与铁甲
        bag = [
          'burst-spiral',
          'burst-spiral',
          'burst-spiral',
          'phase-wall',
          'armor-trap',
        ];
      } else if (tier === 2) {
        // LV.2 简单：爽快连破与基础机关均衡交替
        bag = [
          'burst-spiral',
          'burst-spiral',
          'phase-wall',
          'counter-scissors',
          'armor-trap',
          'gear-flip',
        ];
      } else {
        // LV.3 进阶：标准高博弈全机关池
        bag = [
          'phase-wall',
          'counter-scissors',
          'needle-gate',
          'gear-flip',
          'armor-trap',
          'breathing-ring',
          'burst-spiral',
        ];
      }

      for (let k = bag.length - 1; k > 0; k--) {
        const j = Math.floor(r() * (k + 1));
        [bag[k], bag[j]] = [bag[j], bag[k]];
      }
      this.setPieceQueue = bag;
    }

    this.activeSetPiece = this.setPieceQueue.pop()!;

    if (this.activeSetPiece === 'needle-gate') {
      this.pieceRemaining = 1 + (r() < (tier >= 4 ? 0.72 : 0.35) ? 1 : 0);
    } else if (this.activeSetPiece === 'burst-spiral') {
      this.pieceRemaining =
        tier === 1
          ? 5 + Math.floor(r() * 3)
          : tier === 2
          ? 3 + Math.floor(r() * 3)
          : 2 + Math.floor(r() * 2);
    } else {
      this.pieceRemaining = tier >= 4 ? 2 + Math.floor(r() * 3) : 2 + Math.floor(r() * 2);
    }

    this.pieceDir = r() < 0.5 ? 1 : -1;

    const stageMult = this.mode === 'stage' ? getStageConfig(this.stageNumber).speedMult : 1;
    const blitzBoost = this.mode === 'blitz' ? 1.14 : 1;
    const depthSlope = tier === 1 ? 0.014 : tier === 2 ? 0.02 : tier === 3 ? 0.026 : 0.032;
    const depthSpeed = 1.62 + Math.min(2.1, depth * depthSlope) + (r() * 0.45 - 0.12);
    this.pieceSpeed = depthSpeed * stageMult * blitzBoost * diff.speedMult;

    if (this.mode === 'stage') {
      const cfg = getStageConfig(this.stageNumber);
      if (cfg.preferredMod === 'mixed') {
        const mods: RotationMod[] = ['steady', 'pulse', 'pause', 'oscillate'];
        this.pieceMod = mods[Math.floor(r() * mods.length)];
      } else {
        this.pieceMod = depth < 3 ? 'steady' : cfg.preferredMod;
      }
    } else if (tier >= 5) {
      const mRoll = r();
      if (mRoll < 0.1) this.pieceMod = 'steady';
      else if (mRoll < 0.36) this.pieceMod = 'pulse';
      else if (mRoll < 0.68) this.pieceMod = 'pause';
      else this.pieceMod = 'oscillate';
    } else if (tier === 4) {
      const mRoll = r();
      if (mRoll < 0.2) this.pieceMod = 'steady';
      else if (mRoll < 0.5) this.pieceMod = 'pulse';
      else if (mRoll < 0.78) this.pieceMod = 'pause';
      else this.pieceMod = 'oscillate';
    } else if (tier === 1) {
      this.pieceMod = r() < 0.9 ? 'steady' : 'pulse';
    } else if (tier === 2) {
      const mRoll = r();
      this.pieceMod = mRoll < 0.68 ? 'steady' : mRoll < 0.92 ? 'pulse' : 'pause';
    } else {
      const mRoll = r();
      if (mRoll < 0.32) this.pieceMod = 'steady';
      else if (mRoll < 0.62) this.pieceMod = 'pulse';
      else if (mRoll < 0.84) this.pieceMod = 'pause';
      else this.pieceMod = 'oscillate';
    }
  }

  private buildSetPieceSlab(i: number): Slab {
    const r = this.rng;
    const diff = this.layoutProfile;
    const tier = diff.tierIndex;
    const tierHaz = Math.max(
      0.13,
      Math.min(0.76, 0.32 + i * (tier <= 2 ? 0.003 : 0.0052) + diff.hazardDelta + (r() * 0.06 - 0.02))
    );

    let dir = this.pieceDir;
    let speed = this.pieceSpeed;
    let mod: RotationMod = this.pieceMod;
    let breatheAmp = 0;
    let breatheSpeed = 0;
    let segments: SlabSegment[] = [];
    let angle = 0;

    switch (this.activeSetPiece) {
      case 'phase-wall': {
        const jump =
          tier === 1
            ? Math.PI * (0.45 + r() * 0.3)
            : Math.PI * (0.85 + r() * 0.4);
        this.prevSafeMid = normalizeAngle(this.prevSafeMid + jump);
        const hRatio = Math.min(0.76, tierHaz + (tier >= 4 ? 0.07 : 0.04));
        segments =
          tier >= 5 && r() < 0.62
            ? this.buildTripleHazard(Math.min(0.25, hRatio * 0.34) * TWO_PI)
            : tier >= 4 && r() < 0.35
            ? this.buildTripleHazard(Math.min(0.23, hRatio * 0.33) * TWO_PI)
            : r() < (tier >= 4 ? 0.2 : tier <= 2 ? 0.72 : 0.45)
            ? this.buildSingleHazard(hRatio * TWO_PI)
            : this.buildDualHazard(hRatio * 0.52 * TWO_PI);
        angle = normalizeAngle(this.prevSafeMid - (segments[0].end - segments[0].start) * 0.5);
        break;
      }

      case 'counter-scissors': {
        dir = i % 2 === 0 ? 1 : -1;
        speed *= (tier >= 4 ? 1.06 : 0.9) + (i % 2) * (tier >= 4 ? 0.32 : 0.2);
        mod = tier === 5 ? 'pulse' : 'steady';
        const hEach = Math.min(0.35, tierHaz * 0.56 + (tier >= 4 ? 0.04 : 0.02)) * TWO_PI;
        segments =
          tier === 5 && r() < 0.45
            ? this.buildTripleHazard(Math.min(0.24, tierHaz * 0.34) * TWO_PI)
            : this.buildDualHazard(hEach);
        this.prevSafeMid = normalizeAngle(this.prevSafeMid + (r() * 2.2 - 1.1));
        angle = this.prevSafeMid;
        break;
      }

      case 'needle-gate': {
        const gateTighten = (this.difficulty / 100) * 0.32;
        const gateSpan = Math.max(0.32, 0.9 - gateTighten - i * 0.0038) * (0.92 + r() * 0.16);
        segments = [
          { start: 0, end: gateSpan, type: 'gate' },
          { start: gateSpan, end: TWO_PI, type: 'hazard' },
        ];
        this.prevSafeMid = normalizeAngle(this.prevSafeMid + Math.PI * (0.65 + r() * 0.7));
        angle = normalizeAngle(this.prevSafeMid - gateSpan * 0.5);
        speed *= tier >= 4 ? 0.92 : 0.76;
        mod = 'steady';
        break;
      }

      case 'gear-flip': {
        const hRatio = Math.min(0.64, tierHaz);
        segments =
          tier >= 4
            ? this.buildDualHazard(hRatio * 0.5 * TWO_PI)
            : this.buildSingleHazard(hRatio * TWO_PI);
        segments = this.injectSegment(segments, 'gear', 0.45);
        this.prevSafeMid = normalizeAngle(this.prevSafeMid + (r() * 1.9 - 0.95));
        angle = normalizeAngle(this.prevSafeMid - 0.8);
        break;
      }

      case 'armor-trap': {
        const hRatio = Math.min(0.64, tierHaz);
        segments =
          r() < (tier >= 4 ? 0.28 : 0.55)
            ? this.buildSingleHazard(hRatio * TWO_PI)
            : this.buildDualHazard(hRatio * 0.5 * TWO_PI);
        segments[0] = { ...segments[0], type: 'armor', hp: 2 };
        this.prevSafeMid = normalizeAngle(this.prevSafeMid + Math.PI * (0.5 + r() * 0.8));
        angle = this.prevSafeMid;
        break;
      }

      case 'breathing-ring': {
        const hRatio = Math.min(0.6, tierHaz);
        segments =
          tier === 5 && r() < 0.4
            ? this.buildTripleHazard(Math.min(0.22, hRatio * 0.33) * TWO_PI)
            : this.buildDualHazard(hRatio * 0.5 * TWO_PI);
        breatheAmp = 0.22 + (this.difficulty / 100) * 0.16 + r() * 0.1;
        breatheSpeed = 2.6 + (this.difficulty / 100) * 1.8 + r() * 1.1;
        this.prevSafeMid = normalizeAngle(this.prevSafeMid + r() * TWO_PI);
        angle = this.prevSafeMid;
        speed *= tier >= 4 ? 0.96 : 0.82;
        break;
      }

      case 'burst-spiral':
      default: {
        const hRatio = Math.min(0.5, tierHaz * (tier === 1 ? 0.72 : 0.84));
        segments =
          tier >= 3 && i >= 14 && r() < 0.38
            ? this.buildTripleHazard(Math.min(0.18, hRatio * 0.36) * TWO_PI)
            : this.buildSingleHazard(hRatio * TWO_PI);
        const stepShift = tier === 1 ? 0.08 : tier === 2 ? 0.14 : 0.26;
        this.prevSafeMid = normalizeAngle(this.prevSafeMid + stepShift * dir);
        angle = normalizeAngle(this.prevSafeMid - (segments[0].end - segments[0].start) * 0.5);
        break;
      }
    }

    if (
      this.activeSetPiece !== 'needle-gate' &&
      this.activeSetPiece !== 'gear-flip' &&
      r() < 0.24
    ) {
      segments = this.injectEdgeStar(segments);
    }

    let waveTag: string | undefined;
    if (this.mode === 'endless' && i > 0 && i % 25 === 0) {
      waveTag = WAVE_TITLES[Math.min(WAVE_TITLES.length - 1, Math.floor(i / 25))];
    }

    return {
      index: i,
      angle,
      baseSpeed: speed * dir,
      currentVel: speed * dir,
      modType: mod,
      modPhase: r() * TWO_PI,
      breatheAmp,
      breatheSpeed,
      segments,
      waveTag,
    };
  }

  private buildSpecialSlab(index: number, mode: SpecialMode): Slab {
    if (mode !== 'bank' && mode !== 'resonance' && mode !== 'rhythm') {
      return this.buildAdvancedSlab(index, mode);
    }
    const rhythm = mode === 'rhythm';
    const variation = (this.rng() - 0.5) * 0.12;
    const safeEnd = TWO_PI * ((mode === 'bank' ? (index < 4 ? 0.91 : 0.76) : 0.84) + variation);
    const middle = safeEnd * (mode === 'resonance' ? 0.4 + this.rng() * 0.2 : 0.5);
    const greenFirst = index === 0 || this.rng() < 0.5;
    const segments: SlabSegment[] = mode === 'resonance'
      ? [
          { start: 0, end: middle, type: 'safe', color: greenFirst ? 'green' : 'blue' },
          { start: middle, end: safeEnd, type: 'safe', color: greenFirst ? 'blue' : 'green' },
        ]
      : [{ start: 0, end: safeEnd, type: rhythm ? 'armor' : 'safe', hp: rhythm ? 3 : undefined }];
    segments.push({ start: safeEnd, end: TWO_PI, type: 'hazard' });
    const lead = index < 4;
    const angle = lead ? -middle * 0.7 : -safeEnd * (0.25 + this.rng() * 0.5);
    const speed = rhythm ? 0 : (0.65 + this.rng() * 0.48) * (index < 4 ? Math.sign(this.runwayDrift) : this.rng() < 0.5 ? 1 : -1);
    return {
      index,
      angle: normalizeAngle(angle),
      baseSpeed: speed,
      currentVel: speed,
      modType: 'steady',
      modPhase: 0,
      breatheAmp: 0,
      breatheSpeed: 0,
      segments,
    };
  }

  private buildAdvancedSlab(index: number, mode: SpecialMode): Slab {
    const needle = mode === 'needle';
    const rule = mode === 'distortion' ? getDistortionRule(index) : 'normal';
    const coreDepth = mode === 'core' ? index % 18 : -1;
    const core = coreDepth === 15 ? 'head' : coreDepth > 15 ? 'body' : undefined;
    const escape = mode === 'collapse';
    const runway = escape && index < 5;
    const safeSpan = TWO_PI * (needle ? NEEDLE_SAFE_RATIO : core ? 0.19 + this.rng() * 0.08
      : runway ? 0.9 : escape ? 0.65 + this.rng() * 0.13 : 0.68 + this.rng() * 0.16);
    const armor = Boolean(core) || rule === 'armor' || (index >= 3 &&
      ((mode === 'freeze' && this.rng() < 0.17) || (mode === 'sonar' && this.rng() < 0.12)));
    const segments: SlabSegment[] = [
      { start: 0, end: safeSpan, type: armor ? 'armor' : 'safe', hp: core ? BOSS_ARMOR : armor ? 3 : undefined,
        color: needle ? 'green' : undefined },
      { start: safeSpan, end: TWO_PI, type: 'hazard' },
    ];
    if (mode === 'freeze' && index >= 3 && !armor && this.rng() < 0.16) {
      const mid = safeSpan / 2;
      segments.splice(0, 1,
        { start: 0, end: mid - 0.2, type: 'safe' },
        { start: mid - 0.2, end: mid + 0.2, type: 'star' },
        { start: mid + 0.2, end: safeSpan, type: 'safe' }
      );
    }
    const speed = (needle ? 1.9 + this.rng() * 0.6 : core ? 1 + this.rng() * 0.3
      : runway ? 0.45 : escape ? 0.9 + this.rng() * 0.6 : 0.65 + this.rng() * 0.55) *
      (this.rng() < 0.5 ? 1 : -1);
    const aim = rule === 'reverse'
      ? safeSpan + (TWO_PI - safeSpan) * 0.55
      : safeSpan * (index === 0 || core || runway ? 0.5 : 0.2 + this.rng() * 0.6);
    return {
      index, core, angle: normalizeAngle(-aim), baseSpeed: speed, currentVel: speed,
      modType: 'steady', modPhase: 0, breatheAmp: 0, breatheSpeed: 0, segments,
    };
  }

  private injectEdgeStar(segments: SlabSegment[]): SlabSegment[] {
    const idx = segments.findIndex((s) => s.type === 'safe' && s.end - s.start > 0.85);
    if (idx === -1) return segments;
    const seg = segments[idx];
    const starW = 0.42;
    const next = [...segments];
    const splitAt = seg.end - starW;
    next.splice(
      idx,
      1,
      { start: seg.start, end: splitAt, type: 'safe' },
      { start: splitAt, end: seg.end, type: 'star' }
    );
    return next;
  }

  private injectSegment(
    segments: SlabSegment[],
    type: 'gear' | 'star',
    widthRatio: number
  ): SlabSegment[] {
    const idx = segments.findIndex((s) => s.type === 'safe' && s.end - s.start > 0.78);
    if (idx === -1) return segments;
    const seg = segments[idx];
    const span = seg.end - seg.start;
    const patchW = Math.min(span * widthRatio, 0.72);
    const mid = (seg.start + seg.end) * 0.5;
    const pStart = mid - patchW * 0.5;
    const pEnd = mid + patchW * 0.5;

    const rep: SlabSegment[] = [];
    if (pStart > seg.start + 0.05) rep.push({ start: seg.start, end: pStart, type: 'safe' });
    rep.push({ start: pStart, end: pEnd, type });
    if (seg.end > pEnd + 0.05) rep.push({ start: pEnd, end: seg.end, type: 'safe' });

    const next = [...segments];
    next.splice(idx, 1, ...rep);
    return next;
  }

  private buildSingleHazard(hSpan: number): SlabSegment[] {
    const safeSpan = TWO_PI - hSpan;
    return [
      { start: 0, end: safeSpan, type: 'safe' },
      { start: safeSpan, end: TWO_PI, type: 'hazard' },
    ];
  }

  private buildDualHazard(hEach: number): SlabSegment[] {
    const safeEach = (TWO_PI - hEach * 2) / 2;
    return [
      { start: 0, end: safeEach, type: 'safe' },
      { start: safeEach, end: safeEach + hEach, type: 'hazard' },
      { start: safeEach + hEach, end: safeEach * 2 + hEach, type: 'safe' },
      { start: safeEach * 2 + hEach, end: TWO_PI, type: 'hazard' },
    ];
  }

  private buildTripleHazard(hEach: number): SlabSegment[] {
    const safeEach = (TWO_PI - hEach * 3) / 3;
    const segs: SlabSegment[] = [];
    let cursor = 0;
    for (let k = 0; k < 3; k++) {
      segs.push({ start: cursor, end: cursor + safeEach, type: 'safe' });
      cursor += safeEach;
      const endH = k === 2 ? TWO_PI : cursor + hEach;
      segs.push({ start: cursor, end: endH, type: 'hazard' });
      cursor = endH;
    }
    return segs;
  }
}

export function computeSlabVelocity(
  slab: Slab,
  t: number,
  slowFactor = 1,
  globalDir = 1
): number {
  const phase = t * 2.5 + slab.modPhase;
  let vel = slab.baseSpeed * globalDir;
  if (slab.modType === 'pulse') {
    vel *= 0.65 + 0.68 * Math.sin(phase);
  } else if (slab.modType === 'pause') {
    const cycle = (t * 0.72 + slab.modPhase / TWO_PI) % 1;
    vel = cycle > 0.68 && cycle < 0.88 ? vel * 0.04 : vel * 1.22;
  } else if (slab.modType === 'oscillate') {
    vel *= 1.25 * Math.sin(t * 1.7 + slab.modPhase);
  }
  return vel * slowFactor;
}

const mechanicFrames = new WeakMap<Slab, { band: MechanicBand; time: number; source: SlabSegment[]; result: SlabSegment[] }>();

function echoSegments(segments: SlabSegment[], center: number): SlabSegment[] {
  const width = .8;
  const start = normalizeAngle(center - width / 2);
  const end = normalizeAngle(start + width);
  return segments.flatMap(segment => {
    if (segment.type !== 'safe' && segment.type !== 'hazard') return [segment];
    const cuts = [Math.min(start, end), Math.max(start, end)].filter(angle => angle > segment.start && angle < segment.end);
    const boundaries = [segment.start, ...cuts, segment.end];
    return boundaries.slice(1).map((right, index): SlabSegment => {
      const left = boundaries[index];
      return normalizeAngle((left + right) / 2 - start) < width
        ? { start: left, end: right, type: 'hazard', echo: true }
        : { ...segment, start: left, end: right };
    });
  });
}

export function getEffectiveSegments(slab: Slab, elapsed: number): SlabSegment[] {
  const segments = getSegmentsWithMechanicBand(slab, elapsed);
  return slab.echoAngle === undefined ? segments : echoSegments(segments, slab.echoAngle);
}

function getSegmentsWithMechanicBand(slab: Slab, elapsed: number): SlabSegment[] {
  const tile = slab.mechanic;
  const band = tile?.band ?? slab.pickupBand;
  if (!band) return slab.breatheAmp > 0 ? getBreathingSegments(slab, elapsed) : slab.segments;
  const time = slab.breatheAmp > 0 || band.drift || band.pulse ? elapsed : 0;
  const cached = mechanicFrames.get(slab);
  if (cached?.time === time && cached.band === band && cached.source === slab.segments) return cached.result;
  const segments = slab.breatheAmp > 0 ? getBreathingSegments(slab, elapsed) : slab.segments;
  const source = segments[band.segment];
  if (!source || source.type !== 'safe') return segments;
  const phase = elapsed * band.speed + band.phase;
  const center = band.center + band.drift * Math.sin(phase);
  const halfWidth = band.width * (1 + band.pulse * Math.sin(phase + Math.PI / 2)) / 2;
  const span = source.end - source.start;
  const start = source.start + span * (center - halfWidth);
  const end = source.start + span * (center + halfWidth);
  const result: SlabSegment[] = [
    ...segments.slice(0, band.segment),
    { ...source, end: start },
    { ...source, start, end, type: tile?.id === 'spikes' ? 'spikes' : 'safe', mechanic: true },
    { ...source, start: end },
    ...segments.slice(band.segment + 1),
  ];
  mechanicFrames.set(slab, { band, time, source: slab.segments, result });
  return result;
}

function getBreathingSegments(slab: Slab, elapsed: number): SlabSegment[] {

  const delta = Math.sin(elapsed * slab.breatheSpeed + slab.modPhase) * slab.breatheAmp;
  const out: SlabSegment[] = slab.segments.map((s) => ({ ...s }));

  for (let i = 0; i < out.length; i++) {
    if (out[i].type === 'hazard' || out[i].type === 'spikes') {
      const prev = out[(i - 1 + out.length) % out.length];
      const next = out[(i + 1) % out.length];
      const expand = Math.max(-0.18, Math.min(0.24, delta));
      const newStart = out[i].start - expand * 0.5;
      const newEnd = out[i].end + expand * 0.5;

      if (i > 0 && prev.type !== 'hazard' && prev.type !== 'spikes' && newStart > prev.start + 0.28) {
        out[i].start = newStart;
        prev.end = newStart;
      }
      if (i < out.length - 1 && next.type !== 'hazard' && next.type !== 'spikes' && newEnd < next.end - 0.28) {
        out[i].end = newEnd;
        next.start = newEnd;
      }
    }
  }
  return out;
}

export function getSegmentAt(
  slab: Slab,
  worldAngle: number,
  elapsed: number
): SlabSegment {
  return findSegment(getEffectiveSegments(slab, elapsed), worldAngle - slab.angle);
}

function findSegment(segs: SlabSegment[], angle: number): SlabSegment {
  const local = normalizeAngle(angle);
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (local >= seg.start && local < seg.end) {
      return seg;
    }
  }
  return segs[0];
}

export function resolveImpactSegment(
  slab: Slab,
  elapsed: number,
  forgiveness = 0.032,
  impactAngle = 0
): SlabSegment {
  const segments = getEffectiveSegments(slab, elapsed);
  const local = impactAngle - slab.angle;
  const center = findSegment(segments, local);
  if (center.type !== 'hazard' || center.echo || forgiveness <= 0) return center;
  const right = findSegment(segments, local + forgiveness);
  if (right.type !== 'hazard' && right.type !== 'spikes') return right;
  const left = findSegment(segments, local - forgiveness);
  if (left.type !== 'hazard' && left.type !== 'spikes') return left;
  return center;
}
