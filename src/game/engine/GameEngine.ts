import { clampDifficulty, GENIUS_DRILLS, GENIUS_DRILL_LAYERS, GENIUS_MAX, LEVEL_SIX, MECHANIC_TRIGGER, SPRING_APEX_WINDOW, STRUCTURE_FIXTURES, TOWER_MECHANICS,
  type ActiveMechanic, type MechanicGeometry, type MechanicTile, type StatusDuration, type StructureFixture, type TowerMechanic } from './TowerMechanics';
import { GAMEPLAY_RULESET } from '../services/GameplayContract';
import { SoundEngine } from '../audio/SoundEngine';
import { INSCRIPTION_INTERVAL, SHARED_TOWER_DEPTH, THEME_MILESTONE, type SharedTowerSnapshot } from '../services/SharedTower';
import {
  PHRASE_BEATS, beatLength, getRhythmPhrase,
  BOSS_ARMOR, BOSS_THICKNESS, DISTORTION_LABELS, getBossPhase, getDistortionRule,
  COLLAPSE_HIT_ADVANCE, COLLAPSE_MAX_LEAD, COLLAPSE_REPEL_CHAIN,
  HEAT_BONUS_MULTIPLIER, HEAT_BONUS_THRESHOLD, HEAT_LOCK_SECONDS, SONAR_REVEAL_LAYERS, SONAR_REVEAL_TIME,
} from './SpecialRules';
import { chooseTowerEvent, eventSlab, TOWER_EVENTS, TRIAL_SAFE_EVENTS, type ActiveTowerEvent, type HazardShift, type TowerEventId } from './TowerEvents';
import { TUTORIAL_GATE_INDEX, TUTORIAL_GATE_OPEN_ANGLE, TUTORIAL_RELEASE_WINDOW } from './TutorialRules';
import { MAX_SHIELD_CHARGES, TIMED_SHIELD_SECONDS } from './ShieldRules';
import { BLITZ_TRACE_LENGTH } from '../services/BlitzGhost';
import {
  BANK_DURATION,
  DAILY_CLEAR_DEPTH,
  getDifficultyProfile,
  getTowerDifficulty,
  isSpecialMode,

  RHYTHM_HIT_WINDOW,
  getStageConfig,
  isSkinAllowedInSoftMode,
  PHYSICS,
  RUN_PERKS,
  TWO_PI,
} from '../config';
import { createPRNG, getTodayInfo, hashString, normalizeAngle } from '../prng';
import type { ProgressionStore } from '../services/ProgressionStore';
import type {
  CorePhase,
  DistortionRule,
  EngineHudSnapshot,
  EquippedLoadout,
  GameMode,
  GamePhase,
  PerkClaimMode,
  PerkId,
  PlatformBridge,
  RunPerkDef,
  RunSummary,
  ResonanceColor,
  SlabSegment,
  SpecialHud,
  SegmentType,
  Slab,
  TutorialGate,
  TutorialStep,
  TowerEventNotice,
} from '../types';
import {
  CanvasRenderer,
  DEFAULT_TOWER_LENGTH,
  DEFAULT_TOWER_WIDTH,
  getSurfaceScreenY,
  getTowerWidth,
  type FloatTextEffect,
  type RippleEffect,
  type ShardParticle,
} from './CanvasRenderer';
import {
  computeSlabVelocity,
  getEffectiveSegments,
  resolveImpactSegment,
  TowerGenerator,
} from './TowerGenerator';

export interface MechanicSandbox {
  seed: number;
  difficulty: number;
  gravity: number;
  rotation: number;
  density: number;
  durationScale: number;
  mode: GameMode;
  geometry?: MechanicGeometry;
  event?: TowerEventId;
  fixture?: TowerMechanic | StructureFixture | 'choice' | 'shield' | 'supply' | 'timedShield' | 'fever' | 'armor' | 'star' | 'gate' | 'gear';
}

export interface GameEngineCallbacks {
  onHudChange: (snapshot: EngineHudSnapshot) => void;
  onRunFinished: (summary: RunSummary) => void;
  onReviveOffer: () => void;
  onOverdriveChange: (active: boolean) => void;
  onTutorialComplete: (goalScore: number) => void;
  onToast?: (msg: string) => void;
}

const SHORT_PRESS_WINDOW_MS = 110;
const TAP_DIVE_SPEED = 4800;
const MOBILE_PIXEL_SCALE = 1.25;
const MOBILE_LOW_PIXEL_SCALE = 0.9;

/**
 * 重构后的高操作性核心引擎：
 * - 彻底封死“无脑长按通关”漏洞（狂热高门槛 + 冷却期 + 结束强制起跳 + 相位断层/剪刀门拦截）
 * - 高点重砸（弹跳最高点按下触发双层贯穿与一击破甲）
 * - 转向齿轮（全塔急停反转）、穿针窄门（极窄高分+瞬时顿帧）、刀尖星标（子弹时间）
 * - 擦边微子弹时间 + 无尽模式局内芯片三选一构筑
 */
export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new CanvasRenderer();
  private sound: SoundEngine;
  private platform: PlatformBridge;
  private store: ProgressionStore;
  private callbacks: GameEngineCallbacks;

  private rafId: number | null = null;
  private loopStarted = false;
  private lastTimestamp = 0;
  private destroyed = false;
  private frameDirty = true;
  private updatingFrame = false;
  private queuedHud = false;
  private urgentHud = false;

  // Viewport
  private vw = 375;
  private vh = 667;
  private dpr = 1;
  private performanceMode: boolean;
  private compactRendering = false;
  private mobilePixelScale = MOBILE_PIXEL_SCALE;
  private slowFrameTime = 0;
  private smoothFrameTime = 0;

  // Mode & state
  private mode: GameMode = 'endless';
  private stageNumber = 1;
  private stageTarget = 0;
  private stageName = '';
  private runSeed = 0;
  private phase: GamePhase = 'PLAYING';
  private tutorialStep: TutorialStep = 'OFF';
  private tutorialGate: TutorialGate = 'release';
  private tutorialReleaseTime = 0;
  private temperature = 0;
  private coolingLock = 0;
  private runSeconds = 0;
  private collapseHits = 0;
  private collapseGrace = 0;
  private geniusRun = false;
  private disabledMechanics: readonly TowerMechanic[] = [];
  private geniusTraining = false;
  private geniusDrill = 0;
  private blinkLanding = -1;
  private echoShadow?: { index: number; angle: number };
  private springFlight?: 'rising' | 'ready';
  private timedGate?: { index: number; remaining: number };
  private sandbox?: MechanicSandbox;
  private deferredChoices: Slab[] = [];
  private activeMechanics = new Map<TowerMechanic, ActiveMechanic>();
  private orbAngle = 0;
  private orbAngleVelocity = 0;
  private boardTilt = 0;
  private boardFlip = 0;
  private collapseFront = -COLLAPSE_MAX_LEAD;
  private isTutorialRun = false;
  private isPausedByModal = false;

  // Input & Rhythm
  private isHolding = false;
  private pendingTapStrike = false;
  private critStrike: 'armed' | 'waitingForHold' | 'spring' | null = null;
  private holdStartedAt = 0;
  private holdHapticPending = false;
  private inputLockedUntilRelease = false;
  private hasStartedAction = false;
  private peakDropWindow = 0;
  private globalDir = 1; // 转向齿轮会翻转此值
  private difficulty = 25;
  private selectedDifficulty = 25;
  private dailyDate: string | undefined;
  private dailyRotationScale = 1;
  private trialRule: 'freeze' | 'bank' | undefined;
  private assisted = false;
  private towerEvent: ActiveTowerEvent | null = null;
  private eventNotice: TowerEventNotice | null = null;
  private hasTriggeredTowerEvent = false;
  private eventSequence = 0;
  private towerEventsEnabled = true;
  private eventSlabOriginals = new Map<Slab, Pick<Slab, 'segments' | 'angle' | 'breatheAmp'>>();
  private sleepyDelay = 0;
  private sleepyBonusUntil = 0;
  private fatalNearMiss: number | undefined;
  private fatalImpact = false;
  private impactStun = 0;
  private blitzTrace: number[] = [];
  private blitzElapsed = 0;
  private sharedGhost: number[] | null = null;
  private blitzGhost: number[] | null = null;
  private towerLength = DEFAULT_TOWER_LENGTH;
  private towerWidth = DEFAULT_TOWER_WIDTH;
  private perkClaimMode: PerkClaimMode = 'manual';
  private softMode = false;

  // Roguelike Perks (无尽破层局内三等分板面无缝强化)
  private activePerks: PerkId[] = [];
  private pendingPerkChoices: RunPerkDef[] = [];
  private perkChargeProgress = 0;
  private perkChargingSlot = -1;

  // Run stats
  private depth = 0;
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private nearMissCount = 0;
  private overdriveCount = 0;
  private starCount = 0;
  private critCount = 0;
  private shieldSaves = 0;
  private gateCount = 0;
  private gearCount = 0;
  private lastStandUsed = false;
  private siphonComboAwarded = false;
  private smashedThisHold = 0;
  private nearMissCooldown = 0;
  private prevBestAtRunStart = 0;
  private bestDepth = 0;
  private passedBestLine = false;
  private reviveUsed = false;

  // Mechanics timers
  private overdriveCharge = 0;
  private isOverdrive = false;
  private overdriveTimer = 0;
  private overdriveDuration = 0;
  private overdriveLayersRemaining = 0;
  private overdriveLayerLimit = 0;
  private overdriveCooldown = 0;
  private shieldCharges = 0;
  private timedShieldRemaining = 0;
  private slowMoTimer = 0;
  private slowMoAge = 0;
  private microFreezeTimer = 0; // 穿针引线/重砸爽感极短顿帧
  private nearMissFlash = 0;
  private invulnTimer = 0;
  private needleHit: { segment: SlabSegment; centered: boolean } | null = null;
  private needlePerfects = 0;
  private sonarUntil = 0;
  private sonarOrigin = -1;
  private coreStartedAt = 0;
  private nextCoreHitAt = 0;
  private coresDefeated = 0;
  private nextHeartbeatAt = 0;
  private sharedTower: SharedTowerSnapshot = { dug: 0, inscriptions: [] };
  private bankTime = BANK_DURATION;
  private pendingBankScore = 0;
  private bankMultiplier = 1;
  private resonanceColor: ResonanceColor | null = null;
  private resonanceChain = 0;
  private resonanceLives = 3;
  private rhythmTime = 0;
  private rhythmPressure = 0;
  private nextBeatSound = 0;
  private lastRotatedBeat = 0;
  private lastScoredBeat = -1;
  private lastCheckedBeat = -1;
  private beatAtPress = -1;
  private blitzTimeLeft: number = PHYSICS.BLITZ_DURATION;
  private waveBanner: string | null = null;
  private waveBannerTimer = 0;

  // World & physics
  private elapsed = 0;
  private activeIndex = 0;
  private slabs: Slab[] = [];
  private generator!: TowerGenerator;
  private camY = 0;
  private orbY = -54;
  private orbVy = 0;
  private orbScaleX = 1;
  private orbScaleY = 1;
  private orbAlive = true;
  private orbTrail: number[] = [];

  // Visual FX
  private hitstopTimer = 0;
  private shakeTime = 0;
  private shakeMag = 0;
  private depthPulse = 0;
  private depthMilestoneAt = -Infinity;
  private impactFlash = 0;
  private lastBreachAt = -Infinity;
  private shieldDeflectedAt = -Infinity;
  private shards: ShardParticle[] = [];
  private ripples: RippleEffect[] = [];
  private floatTexts: FloatTextEffect[] = [];

  private loadout: EquippedLoadout;
  private lastHudEmit = 0;
  private towerDifficulty = getTowerDifficulty(25, false);

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundEngine,
    platform: PlatformBridge,
    store: ProgressionStore,
    callbacks: GameEngineCallbacks,
    private readonly viewport?: HTMLElement,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('无法初始化 2D 画布上下文');
    }
    this.ctx = context;
    this.sound = sound;
    this.platform = platform;
    this.store = store;
    this.callbacks = callbacks;
    const initProfile = store.getProfile();
    this.loadout = initProfile.equipped;
    this.difficulty = initProfile.difficulty ?? 25;
    this.towerDifficulty = getTowerDifficulty(this.difficulty, initProfile.geniusEnabled === true);
    this.selectedDifficulty = this.difficulty;
    this.towerLength = initProfile.towerLength ?? DEFAULT_TOWER_LENGTH;
    this.towerWidth = initProfile.towerWidth ?? DEFAULT_TOWER_WIDTH;
    this.perkClaimMode = initProfile.perkClaimMode === 'auto' ? 'auto' : 'manual';
    this.softMode = initProfile.softMode === true;
    this.towerEventsEnabled = initProfile.towerEventsEnabled;
    this.performanceMode = initProfile.performanceMode;

    this.resize();
  }

  private getSurfaceY(): number {
    return getSurfaceScreenY(this.vh, this.vw, this.towerLength) - this.getRhythmRise();
  }

  private get bounceAcceleration(): number {
    const tempo = this.tutorialStep !== 'OFF' || isSpecialMode(this.mode) ? 1 : this.towerDifficulty.gravityMult;
    return PHYSICS.GRAVITY * tempo * (this.sandbox?.gravity ?? 1);
  }

  private get gateDuration(): number {
    return TOWER_MECHANICS.timedGate.seconds * (this.sandbox?.durationScale ?? 1);
  }

  private get gateRemaining(): number | undefined {
    if (this.slabs[this.activeIndex]?.mechanic?.id !== 'timedGate') return undefined;
    return this.timedGate?.index === this.activeIndex ? this.timedGate.remaining : this.gateDuration;
  }

  private getRhythmRise(): number {
    return this.mode === 'rhythm' ? this.rhythmPressure * Math.min(98, this.vh * 0.15) : 0;
  }

  private get rule(): DistortionRule {
    if (this.towerEvent?.id === 'reverse') return 'release';
    return this.mode === 'distortion' ? getDistortionRule(this.depth) : 'normal';
  }

  private get corePhase(): CorePhase | null {
    return this.slabs[this.activeIndex]?.core === 'head'
      ? getBossPhase(this.elapsed - this.coreStartedAt)
      : null;
  }

  private get timeRate(): number {
    if (this.mode !== 'freeze' && this.trialRule !== 'freeze') return 1;
    return this.isHolding || this.pendingTapStrike ? (this.trialRule === 'freeze' ? 1.2 : 1) : 0.05;
  }

  private getSpecialHud(): SpecialHud | undefined {
    if (this.mode === 'freeze' || this.trialRule === 'freeze') return { mode: 'freeze', rate: this.timeRate };
    if (this.mode === 'needle') return { mode: 'needle', perfects: this.needlePerfects };
    if (this.mode === 'distortion') return { mode: 'distortion', rule: this.rule, remaining: 10 - this.depth % 10 };
    if (this.mode === 'sonar') return { mode: 'sonar', remaining: Math.max(0, this.sonarUntil - this.elapsed) };
    if (this.mode === 'core') return {
      mode: 'core', phase: this.corePhase, defeated: this.coresDefeated,
      hp: this.corePhase ? this.slabs[this.activeIndex].segments[0].hp ?? BOSS_ARMOR : 0,
    };
    if (this.mode === 'community') return { mode: 'community', dug: this.sharedTower.dug };
    if (this.mode === 'heat') return { mode: 'heat', temperature: this.temperature, coolingLock: this.coolingLock };
    if (this.mode === 'collapse') {
      return { mode: 'collapse', gap: Math.max(0, this.depth - this.collapseFront), stunned: this.impactStun > 0 };
    }
    if (this.mode === 'bank' || this.trialRule === 'bank') return { mode: 'bank', time: this.mode === 'bank' ? this.bankTime : 0, pending: this.pendingBankScore, multiplier: this.bankMultiplier };
    if (this.mode === 'resonance') return { mode: 'resonance', color: this.resonanceColor, chain: this.resonanceChain, lives: this.resonanceLives };
    if (this.mode === 'rhythm') return {
      mode: 'rhythm',
      beat: this.rhythmTime % 1,
      pressure: this.rhythmPressure,
    };
  }

  private getTowerW(): number {
    return getTowerWidth(this.vw, this.vh, this.towerWidth);
  }

  private hasPerk(id: PerkId): boolean {
    return this.activePerks.includes(id);
  }

  public startLoop(): void {
    this.loopStarted = true;
    this.scheduleFrame();
  }

  private get isAnimating(): boolean {
    return !this.isPausedByModal && this.phase !== 'PERK_SELECT' &&
      this.phase !== 'REVIVE_OFFER' && this.phase !== 'GAMEOVER';
  }

  private scheduleFrame(): void {
    if (!this.loopStarted || this.destroyed || this.rafId !== null) return;
    if (this.frameDirty || this.isAnimating) this.rafId = window.requestAnimationFrame(this.tick);
  }

  private invalidateFrame(): void {
    this.frameDirty = true;
    this.scheduleFrame();
  }

  private readonly tick = (ts: number) => {
    if (this.destroyed) return;
    const animating = this.isAnimating;
    const frameMs = this.lastTimestamp ? ts - this.lastTimestamp : 0;
    this.lastTimestamp = ts;
    if (animating) {
      if (this.compactRendering && this.hasStartedAction) this.adjustRenderScale(frameMs);
      this.updatingFrame = true;
      this.update(Math.min(frameMs / 1000, 0.045));
      this.updatingFrame = false;
      if (this.queuedHud) {
        const urgent = this.urgentHud;
        this.queuedHud = false;
        this.urgentHud = false;
        this.emitHud(urgent);
      }
    }
    if (animating || this.frameDirty) {
      this.frameDirty = false;
      this.render();
    }
    this.rafId = null;
    if (!this.isAnimating) this.lastTimestamp = 0;
    this.scheduleFrame();
  };

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.sound.stopOverdriveDrone();
  }

  public setPausedByModal(paused: boolean): void {
    if (this.isPausedByModal === paused) return;
    this.isPausedByModal = paused;
    if (paused) {
      this.endHold({ cancelled: true });
    }
    this.scheduleFrame();
  }

  public setLoadout(loadout: EquippedLoadout): void {
    this.loadout = { ...loadout };
    this.invalidateFrame();
  }

  public setTowerGeometry(length: number, width: number): void {
    const nextLength = Math.max(0, Math.min(100, Math.round(length)));
    const nextWidth = Math.max(0, Math.min(100, Math.round(width)));
    if (this.towerLength === nextLength && this.towerWidth === nextWidth) return;
    this.towerLength = nextLength;
    this.towerWidth = nextWidth;
    this.invalidateFrame();
  }

  public setPerkClaimMode(mode: PerkClaimMode): void {
    this.perkClaimMode = mode === 'auto' ? 'auto' : 'manual';
  }

  public setSoftMode(enabled: boolean): void {
    if (this.softMode === enabled) return;
    this.softMode = enabled;
    this.invalidateFrame();
  }

  public setPerformanceMode(enabled: boolean): void {
    if (enabled === this.performanceMode) return;
    this.performanceMode = enabled;
    this.mobilePixelScale = MOBILE_PIXEL_SCALE;
    this.slowFrameTime = 0;
    this.smoothFrameTime = 0;
    this.resize();
    this.invalidateFrame();
  }

  public setTowerEventsEnabled(enabled: boolean): void {
    if (this.towerEventsEnabled === enabled) return;
    this.towerEventsEnabled = enabled;
    if (enabled || this.tutorialStep === 'TOWER_EVENT') return;
    this.clearTowerEvent();
    this.invalidateFrame();
    this.sleepyDelay = 0;
    this.sleepyBonusUntil = 0;
    this.emitHud(true);
  }

  public setDifficulty(level: number): void {
    const clamped = clampDifficulty(level, this.store.getProfile().geniusEnabled);
    if (this.selectedDifficulty === clamped) return;
    this.selectedDifficulty = clamped;
    if (this.mode === 'stage') {
      this.startRun('stage', 1);
    } else if (!this.geniusTraining && !this.hasStartedAction && this.phase === 'PLAYING' && this.tutorialStep === 'OFF') {
      this.startRun(this.mode);
    }
  }

  public resize(): void {
    const width = this.viewport ? Math.max(1, this.viewport.clientWidth) : window.innerWidth;
    const height = this.viewport ? Math.max(1, this.viewport.clientHeight) : window.innerHeight;
    const mobile = window.matchMedia('(pointer: coarse)').matches;
    this.compactRendering = mobile && this.performanceMode;
    const pixelBudget = mobile ? 850_000 : 2_500_000;
    const nativeScale = Math.min(window.devicePixelRatio || 1, 2);
    const dpr = this.performanceMode
      ? Math.min(nativeScale, mobile ? this.mobilePixelScale : 2, Math.sqrt(pixelBudget / (width * height)))
      : nativeScale;
    if (this.vw === width && this.vh === height && this.dpr === dpr && this.canvas.width === Math.floor(width * dpr) &&
      this.canvas.height === Math.floor(height * dpr)) return;
    this.vw = width;
    this.vh = height;
    this.dpr = dpr;

    this.canvas.width = Math.floor(this.vw * this.dpr);
    this.canvas.height = Math.floor(this.vh * this.dpr);
    this.canvas.style.width = `${this.vw}px`;
    this.canvas.style.height = `${this.vh}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.invalidateFrame();
  }

  private adjustRenderScale(frameMs: number): void {
    if (frameMs <= 0 || frameMs >= 250) return;
    if (this.mobilePixelScale === MOBILE_PIXEL_SCALE) {
      this.slowFrameTime = frameMs > 28 ? this.slowFrameTime + frameMs : Math.max(0, this.slowFrameTime - frameMs * 2);
      if (this.slowFrameTime < 500) return;
      this.mobilePixelScale = MOBILE_LOW_PIXEL_SCALE;
    } else {
      this.smoothFrameTime = frameMs < 18.5 ? this.smoothFrameTime + frameMs : 0;
      if (this.smoothFrameTime < 6000) return;
      this.mobilePixelScale = MOBILE_PIXEL_SCALE;
    }
    this.slowFrameTime = 0;
    this.smoothFrameTime = 0;
    this.resize();
  }

  public startInteractiveTutorial(): void {
    this.tutorialStep = 'TAP_SMASH';
    this.startRun('endless', 1, true);
  }

  private get tutorialAwaitingChoice(): boolean {
    return this.tutorialStep === 'EVENT_COMPLETE' || this.tutorialStep === 'PERFORMANCE';
  }

  private get tutorialRequiresTap(): boolean {
    return this.tutorialStep === 'TAP_SMASH' || this.tutorialStep === 'PERK_LAYER' || this.tutorialStep === 'TOWER_EVENT' || this.tutorialStep === 'SUPPLY' ||
      (this.tutorialStep === 'RELEASE_DODGE' && this.tutorialGate === 'safe');
  }

  public showTutorialPerformancePrompt(): void {
    if (this.tutorialStep !== 'EVENT_COMPLETE') return;
    this.tutorialStep = 'SUPPLY';
    this.emitHud(true);
  }

  public startTutorialWarmup(enablePerformanceMode: boolean): void {
    if (this.tutorialStep !== 'PERFORMANCE') return;
    if (enablePerformanceMode) this.store.setPerformanceMode(true);
    this.tutorialStep = 'OFF';
    this.store.markTutorialDone(Math.max(15, this.score));
    this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.88;
    this.emitHud(true);
  }

  public skipTutorial(): void {
    this.tutorialStep = 'OFF';
    this.store.markTutorialDone(0);
    this.callbacks.onTutorialComplete(0);
    this.startRun(this.mode, this.stageNumber, false);
  }

  public startGeniusTraining(): void {
    this.tutorialStep = 'OFF';
    this.startRun('endless', 1, false, true);
  }

  public setDisabledMechanics(mechanics: readonly TowerMechanic[]): void {
    this.disabledMechanics = [...mechanics];
  }

  public startSandbox(config: MechanicSandbox): void {
    this.startRun(config.mode, 1, false, false, config);
  }

  public startRun(mode: GameMode = this.mode, stageNumber?: number, asTutorial = false, geniusTraining = false, sandbox?: MechanicSandbox): void {
    const profile = this.store.getProfile();
    this.geniusTraining = geniusTraining;
    this.geniusDrill = 0;
    this.blinkLanding = -1;
    this.echoShadow = undefined;
    this.springFlight = undefined;
    this.timedGate = undefined;
    this.sandbox = sandbox;
    this.geniusRun = !asTutorial && mode !== 'daily' && (geniusTraining || profile.geniusEnabled === true || (sandbox?.difficulty ?? 0) >= LEVEL_SIX);
    this.activeMechanics.clear();
    this.deferredChoices.length = 0;
    this.orbAngle = this.orbAngleVelocity = this.boardTilt = this.boardFlip = 0;
    this.collapseHits = this.collapseGrace = this.runSeconds = 0;
    this.clearTowerEvent();
    this.difficulty = asTutorial || mode === 'daily' ? 25 : geniusTraining ? GENIUS_MAX : clampDifficulty(sandbox?.difficulty ?? this.selectedDifficulty, this.geniusRun);
    this.towerDifficulty = getTowerDifficulty(this.difficulty, this.geniusRun, mode === 'daily');
    if (mode === 'freeze' && !sandbox && this.difficulty < LEVEL_SIX) mode = 'endless';
    this.mode = mode;
    this.trialRule = undefined;
    if (mode === 'stage') {
      const profile = this.store.getProfile();
      this.stageNumber = stageNumber ?? profile.trialCleared + 1;
      const cfg = getStageConfig(this.stageNumber, this.difficulty >= LEVEL_SIX);
      this.trialRule = cfg.specialRule;
      this.stageTarget = cfg.targetDepth;
      this.stageName = `第 ${cfg.stage} 关 · ${cfg.name}`;
    } else {
      this.stageNumber = stageNumber ?? this.stageNumber;
      this.stageTarget = 0;
      this.stageName = '';
    }

    this.isTutorialRun = asTutorial;
    this.tutorialGate = 'release';
    this.tutorialReleaseTime = 0;
    this.temperature = 0;
    this.coolingLock = 0;
    this.collapseFront = -COLLAPSE_MAX_LEAD;
    this.assisted = !asTutorial && !this.geniusRun && !sandbox && this.store.shouldAssistRun(mode, this.difficulty);
    this.hasTriggeredTowerEvent = false;
    this.invalidateFrame();
    this.sleepyDelay = 0;
    this.sleepyBonusUntil = 0;
    this.fatalNearMiss = undefined;
    this.fatalImpact = false;
    this.impactStun = 0;
    this.blitzTrace = [0];
    this.blitzElapsed = 0;
    this.blitzGhost = mode === 'blitz' ? this.sharedGhost ?? this.store.getBlitzGhost(this.difficulty) : null;
    if (!asTutorial) {
      this.tutorialStep = 'OFF';
    }

    const today = getTodayInfo();
    this.dailyDate = mode === 'daily' ? today.iso : undefined;
    this.dailyRotationScale = this.dailyDate
      ? getDifficultyProfile(this.difficulty).speedMult / getDifficultyProfile(25).speedMult
      : 1;
    this.bestDepth = this.store.getBestForMode(mode);
    this.prevBestAtRunStart = mode === 'stage'
      ? this.store.getProfile().recentRuns.reduce((best, run) =>
        run.mode === 'stage' && run.stageNumber === this.stageNumber && run.difficulty === this.difficulty
          ? Math.max(best, run.depth) : best, 0)
      : this.bestDepth;
    this.passedBestLine = false;

    // 真高熵随机种子（无尽/极速每局截然不同；今日同图同日一致）
    if (sandbox) {
      this.runSeed = sandbox.seed;
    } else if (geniusTraining) {
      this.runSeed = 250107;
    } else if (asTutorial) {
      this.runSeed = 20260888;
    } else if (mode === 'daily') {
      this.runSeed = hashString(`BREACH-DAILY-V4-${this.dailyDate}`);
    } else {
      const entropy =
        typeof crypto !== 'undefined' && crypto.getRandomValues
          ? crypto.getRandomValues(new Uint32Array(1))[0]
          : Math.floor(Math.random() * 0xffffffff);
      this.runSeed = (Date.now() ^ entropy ^ Math.floor(performance.now() * 1000)) >>> 0;
    }

    this.generator = new TowerGenerator(
      this.runSeed,
      mode,
      this.stageNumber,
      asTutorial,
      this.difficulty,
      this.assisted, this.geniusRun, sandbox?.density, sandbox?.geometry, sandbox ? [] : this.disabledMechanics
    );
    this.slabs = [];
    for (let i = 0; i < 58; i++) {
      this.slabs.push(this.generator.nextSlab());
    }

    if (geniusTraining) {
      for (let index = 0; index < GENIUS_DRILLS.length * GENIUS_DRILL_LAYERS; index++) {
        const drill = GENIUS_DRILLS[Math.floor(index / GENIUS_DRILL_LAYERS)];
        const first = index % GENIUS_DRILL_LAYERS === 0;
        const demonstration = drill === 'spikeBloom' || drill === 'swap';
        this.slabs[index] = this.generator.trainingSlab(index, first ? drill : demonstration ? 'breathing' : 'supply');
        if (!first) {
          const slab = this.slabs[index];
          slab.supplyPerk = undefined;
          if (drill === 'swap') slab.angle = Math.PI * .38;
          if (demonstration) slab.baseSpeed = slab.currentVel = .26;
        }
      }
    } else if (sandbox?.fixture) {
      const fixture = sandbox.fixture;
      this.slabs[0] = this.generator.trainingSlab(0, fixture === 'timedShield' || fixture === 'fever' ? 'shield' : fixture, sandbox.geometry);
      if (fixture === 'timedShield') this.slabs[0].shieldPickup = 'timed';
      if (fixture === 'fever') {
        this.slabs[0].shieldPickup = undefined;
        this.slabs[0].pickupBand = undefined;
      }
      if (fixture === 'offset' || fixture === 'scissors' || fixture === 'breathing') {
        for (let index = 1; index < 6; index++) this.slabs[index] = this.generator.trainingSlab(index, fixture);
      }
      if (fixture === 'spikeBloom' || fixture === 'swap') {
        for (let index = 1; index < 6; index++) {
          const slab = this.generator.trainingSlab(index, 'breathing');
          if (fixture === 'swap') slab.angle = Math.PI * .38;
          slab.baseSpeed = slab.currentVel = .26;
          this.slabs[index] = slab;
        }
      }
    }

    this.phase = 'PLAYING';
    this.isHolding = false;
    this.pendingTapStrike = false;
    this.critStrike = null;
    this.holdStartedAt = 0;
    this.holdHapticPending = false;
    this.inputLockedUntilRelease = false;
    this.hasStartedAction = false;
    this.peakDropWindow = 0;
    this.globalDir = 1;

    this.activePerks = [];
    this.pendingPerkChoices = [];
    this.perkChargeProgress = 0;
    this.perkChargingSlot = -1;

    this.depth = 0;
    this.depthMilestoneAt = -Infinity;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.nearMissCount = 0;
    this.overdriveCount = 0;
    this.starCount = 0;
    this.critCount = 0;
    this.shieldSaves = 0;
    this.gateCount = 0;
    this.gearCount = 0;
    this.lastStandUsed = false;
    this.siphonComboAwarded = false;
    this.smashedThisHold = 0;
    this.nearMissCooldown = 0;
    this.reviveUsed = false;

    this.overdriveCharge = 0;
    this.isOverdrive = false;
    this.overdriveTimer = 0;
    this.overdriveDuration = 0;
    this.overdriveLayersRemaining = 0;
    this.overdriveLayerLimit = 0;
    this.overdriveCooldown = 0;
    this.shieldCharges = 0;
    this.timedShieldRemaining = 0;
    this.slowMoTimer = 0;
    this.slowMoAge = 0;
    this.microFreezeTimer = 0;
    this.nearMissFlash = 0;
    this.invulnTimer = 0;
    this.blitzTimeLeft = PHYSICS.BLITZ_DURATION;
    this.bankTime = BANK_DURATION;
    this.needleHit = null;
    this.needlePerfects = 0;
    this.sonarUntil = 0;
    this.sonarOrigin = -1;
    this.coreStartedAt = 0;
    this.nextCoreHitAt = 0;
    this.coresDefeated = 0;
    this.nextHeartbeatAt = 0;
    if (mode === 'community') this.sharedTower = this.store.getSharedTower();
    this.pendingBankScore = 0;
    this.bankMultiplier = 1;
    this.resonanceColor = null;
    this.resonanceChain = 0;
    this.resonanceLives = 3;
    this.rhythmTime = 0;
    if (this.sandbox?.fixture === 'fever') this.overdriveCharge = .98;
    this.rhythmPressure = 0;
    this.nextBeatSound = 0;
    this.lastRotatedBeat = 0;
    this.lastScoredBeat = -1;
    this.lastCheckedBeat = -1;
    this.beatAtPress = -1;
    this.waveBanner = mode === 'stage' ? this.stageName : null;
    this.waveBannerTimer = mode === 'stage' ? 2.2 : 0;

    this.callbacks.onOverdriveChange(false);
    this.sound.stopOverdriveDrone();

    this.elapsed = 0;
    this.activeIndex = 0;
    this.camY = 0;
    this.orbY = -54;
    this.orbVy = 0;
    this.orbScaleX = 1;
    this.orbScaleY = 1;
    this.orbAlive = true;
    this.orbTrail = [];

    this.hitstopTimer = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.depthPulse = 0;
    this.impactFlash = 0;
    this.lastBreachAt = -Infinity;
    this.shieldDeflectedAt = -Infinity;
    this.shards = [];
    this.ripples = [];
    this.floatTexts = [];
    if (this.sandbox?.event) this.startTowerEvent(this.sandbox.event);

    this.emitHud(true);
  }

  /**
   * 玩家在无尽模式选择局内强化芯片后立即恢复弹跳续战
   */
  public selectPerk(perkId: PerkId): void {
    if (this.phase !== 'PERK_SELECT') return;
    if (!this.activePerks.includes(perkId)) {
      this.activePerks.push(perkId);
    }

    const picked = RUN_PERKS.find((p) => p.id === perkId);
    this.pendingPerkChoices = [];
    this.phase = 'PLAYING';
    this.isHolding = false;
    this.inputLockedUntilRelease = false;
    // 选完芯片给一个清脆安全起跳 + 0.9s 短暂保护，避免恢复瞬间误触
    this.invulnTimer = 0.9;
    const surfaceY = this.activeIndex * PHYSICS.SLAB_PITCH;
    this.orbY = surfaceY - PHYSICS.ORB_RADIUS - 42;
    this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.7;
    this.sound.playStarHit();
    this.platform.vibrate('light');
    if (picked) {
      this.spawnFloatText(`强化 · ${picked.name}`, this.vw * 0.5, this.getSurfaceY() - 62, true);
    }
    this.emitHud(true);
    this.scheduleFrame();
  }

  public declineReviveOffer(): void {
    if (this.phase !== 'REVIVE_OFFER') return;
    this.orbAlive = false;
    this.invalidateFrame();
    this.finishRunAsGameOver();
  }

  public reviveWithCrystals(): boolean {
    if ((this.phase !== 'GAMEOVER' && this.phase !== 'REVIVE_OFFER') || this.isTutorialRun || !this.fatalImpact ||
      !this.store.canReviveRun(this.mode, this.depth, this.reviveUsed)) return false;
    if (!this.store.spendCrystals(PHYSICS.REVIVE_COST)) {
      return false;
    }

    this.reviveUsed = true;
    this.fatalImpact = false;
    this.fatalNearMiss = undefined;
    this.phase = 'PLAYING';
    this.orbAlive = true;
    this.lastBreachAt = -Infinity;
    this.shieldDeflectedAt = -Infinity;
    this.isHolding = false;
    this.inputLockedUntilRelease = false;
    this.invulnTimer = this.hasPerk('phantom_step') ? 2.9 : 2.0;
    this.combo = 0;
    this.siphonComboAwarded = false;
    this.overdriveCharge = 0;

    const current = this.slabs[this.activeIndex];
    if (current) {
      this.spawnSlabShards(current, true);
      this.activeIndex += 1;
      this.ensureSlabsAhead();
    }

    const surfaceY = this.activeIndex * PHYSICS.SLAB_PITCH;
    this.orbY = surfaceY - PHYSICS.ORB_RADIUS - 44;
    this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.65;
    this.sound.playShieldDeflect();
    this.platform.vibrate('medium');
    this.spawnFloatText('碎晶续关', this.vw * 0.5, this.getSurfaceY() - 60, true);
    this.emitHud(true);
    this.scheduleFrame();
    return true;
  }

  public beginHold(): void {
    this.sound.ensureContext();
    if (this.isPausedByModal || this.tutorialAwaitingChoice) return;
    if (this.phase !== 'PLAYING') return;
    if (this.impactStun > 0 || this.coolingLock > 0 || this.towerEvent?.id === 'dayoff') return;
    if (this.mode === 'daily' && !this.hasStartedAction && this.dailyDate !== getTodayInfo().iso) {
      this.startRun('daily');
    }
    if (this.mode === 'community') {
      this.sharedTower = this.store.getSharedTower();
      if (this.sharedTower.dug >= SHARED_TOWER_DEPTH) {
        this.callbacks.onToast?.('本地赛季已完成，尾刀记录可在特殊玩法查看');
        this.emitHud(true);
        return;
      }
    }
    if (this.springFlight === 'rising' ||
      ((this.tutorialStep !== 'OFF' || this.geniusTraining || this.springFlight || this.echoShadow) && this.inputLockedUntilRelease)) return;
    if (this.tutorialStep === 'RELEASE_DODGE' && this.tutorialGate === 'turning') return;
    this.inputLockedUntilRelease = false;

    if (!this.hasStartedAction) {
      this.hasStartedAction = true;
      this.emitHud(true);
    }

    if (!this.isHolding) {
      this.isHolding = true;
      this.sleepyDelay = this.towerEvent?.id === 'sleepy' ? 0.045 : 0;
      this.pendingTapStrike = false;
      this.holdStartedAt = performance.now();
      this.holdHapticPending = true;
      this.smashedThisHold = 0;
      this.microFreezeTimer = 0;
      this.platform.vibrate('light');
      const surfaceY = this.activeIndex * PHYSICS.SLAB_PITCH;
      const distAbove = surfaceY - (this.orbY + PHYSICS.ORB_RADIUS);
      const powered = this.springFlight === 'ready';
      this.springFlight = undefined;
      this.critStrike = powered ? 'spring' : this.tutorialStep === 'OFF' && !isSpecialMode(this.mode) &&
        this.peakDropWindow > 0 && distAbove > 18 ? 'armed' : null;
      if (powered) {
        this.peakDropWindow = 0;
        this.emitHud(true);
      }
      if (this.tutorialRequiresTap || this.tutorialStep === 'HOLD_SMASH') {
        this.emitHud(true);
        return;
      }
      if (this.mode === 'needle') {
        const slab = this.slabs[this.activeIndex];
        const segment = resolveImpactSegment(slab, this.elapsed, 0);
        const center = (segment.start + segment.end) / 2;
        const centered = segment.type === 'safe' &&
          Math.abs(normalizeAngle(-slab.angle) - center) < (segment.end - segment.start) * 0.1;
        this.needleHit = { segment, centered };
        this.pendingTapStrike = true;
        return;
      }
      if (this.rule === 'release') {
        this.orbVy = 0;
        return;
      }
      if (this.mode === 'rhythm') {
        const beat = Math.round(this.rhythmTime);
        const error = Math.abs(this.rhythmTime - beat) * beatLength(this.runSeed, Math.floor(this.rhythmTime));
        this.beatAtPress = error <= RHYTHM_HIT_WINDOW && beat > this.lastScoredBeat ? beat : -1;
        return;
      }
      // 首帧全速下劈初速度 + 即时弹性压缩，极速跟手零迟滞
      this.orbVy = Math.max(this.orbVy, PHYSICS.DIVE_SPEED);
      this.orbScaleX = 0.84;
      this.orbScaleY = 1.22;
      if (this.tutorialStep !== 'OFF') {
        this.emitHud(true);
      }
    }
  }

  public endHold({ cancelled = false } = {}): void {
    if (this.isHolding && this.combo > 0) this.sound.releaseSmashPitch();
    const realRelease = this.isHolding && !cancelled;
    const quickPress = realRelease && this.isInShortPressWindow();
    this.holdHapticPending = false;
    // A touch release can be the first gesture that unlocks browser vibration.
    if (realRelease) this.platform.vibrate('light');
    const wasLocked = this.inputLockedUntilRelease;
    this.inputLockedUntilRelease = false;

    if (!cancelled && this.tutorialStep === 'RELEASE_DODGE' && this.tutorialGate === 'release' &&
      (this.isHolding || wasLocked)) {
      this.isHolding = false;
      this.pendingTapStrike = false;
      this.critStrike = null;
      this.combo = 0;
      this.siphonComboAwarded = false;
      this.smashedThisHold = 0;
      this.tutorialGate = 'turning';
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.86;
      this.playBounceSound();
      this.emitHud(true);
      return;
    }

    if (!this.isHolding && !(cancelled && this.pendingTapStrike)) return;

    if (this.tutorialRequiresTap) {
      this.pendingTapStrike = quickPress;
      this.isHolding = false;
      this.emitHud(true);
      return;
    }

    if (this.mode === 'needle') {
      this.isHolding = false;
      if (cancelled) {
        this.pendingTapStrike = false;
        this.needleHit = null;
      }
      return;
    }

    if (this.rule === 'release') {
      this.isHolding = false;
      this.pendingTapStrike = !cancelled && this.phase === 'PLAYING';
      return;
    }

    if (this.mode === 'rhythm') {
      this.isHolding = false;
      this.pendingTapStrike = !cancelled && this.phase === 'PLAYING';
      if (!quickPress) this.beatAtPress = -1;
      return;
    }

    const smashedBeforeRelease = this.smashedThisHold;
    if (this.mode === 'sonar' && smashedBeforeRelease === 1 && quickPress) {
      this.revealSonar(this.activeIndex - 1);
    }
    if ((this.mode === 'bank' || this.trialRule === 'bank') && this.pendingBankScore > 0) {
      this.settleBankScore(!cancelled);
    }
    if (this.trialRule === 'bank' && !cancelled && this.depth >= this.stageTarget) {
      this.triggerStageClear();
      return;
    }

    // 短按早于撞击结束时，仍完成正在下砸的这一层。
    if (
      quickPress &&
      this.tutorialStep !== 'HOLD_SMASH' &&
      smashedBeforeRelease === 0 &&
      this.phase === 'PLAYING'
    ) {
      this.isHolding = false;
      this.pendingTapStrike = true;
      return;
    }

    if (!cancelled && !isSpecialMode(this.mode)) this.evaluateNearMissOnRelease();
    this.isHolding = false;
    this.pendingTapStrike = false;
    this.critStrike = null;
    this.perkChargeProgress = 0;
    this.perkChargingSlot = -1;
    this.combo = 0;
    this.siphonComboAwarded = false;
    this.smashedThisHold = 0;

    // 松手即刻制动：刚砸过板面或贴近板面时瞬间清脆弹起，高空取消下劈则立刻刹住下坠惯性，绝不“滑多一层”
    const activeSlab = this.slabs[this.activeIndex];
    if (activeSlab && this.orbVy > 0) {
      const distAbove = activeSlab.index * PHYSICS.SLAB_PITCH - (this.orbY + PHYSICS.ORB_RADIUS);
      if (smashedBeforeRelease > 0 || distAbove < 34) {
        this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.86;
        this.orbScaleX = 1.16;
        this.orbScaleY = 0.86;
        this.playBounceSound(true);
      } else {
        this.orbVy = Math.min(this.orbVy, 180);
      }
    }
    this.emitHud(true);
  }

  private isInShortPressWindow(): boolean {
    return performance.now() - this.holdStartedAt < SHORT_PRESS_WINDOW_MS;
  }

  private isStrikeActive(): boolean {
    if (this.tutorialRequiresTap) return this.pendingTapStrike;
    if (this.tutorialStep === 'HOLD_SMASH') return this.isHolding && !this.isInShortPressWindow();
    if (this.tutorialStep === 'RELEASE_DODGE') {
      return this.tutorialGate === 'release' && this.tutorialReleaseTime <= 0 && this.isHolding;
    }
    if (this.trialRule === 'bank' && this.depth >= this.stageTarget) return false;
    if (this.towerEvent?.id === 'autopilot' && this.gateRemaining !== 0) return true;
    if (this.impactStun > 0 || this.sleepyDelay > 0 || this.towerEvent?.id === 'dayoff') return false;
    if (this.mode === 'rhythm' || this.mode === 'needle' || this.rule === 'release') return this.pendingTapStrike;
    return (
      this.pendingTapStrike ||
      (this.isHolding && (this.smashedThisHold === 0 || !this.isInShortPressWindow()))
    );
  }

  private reboundAfterFirstStrike(wasTapStrike: boolean, waitingForHold: boolean): void {
    if (this.phase !== 'PLAYING' || this.springFlight === 'rising' || (!wasTapStrike && !waitingForHold)) return;
    this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.88;
    if (this.mode !== 'rhythm') this.playBounceSound(true);
    if (wasTapStrike) {
      this.sound.releaseSmashPitch();
      this.pendingTapStrike = false;
      this.combo = 0;
      this.siphonComboAwarded = false;
      this.smashedThisHold = 0;
      this.emitHud(true);
    }
  }

  private cleaveAfterCrit(edgeForgiveness: number): void {
    const activeEvent = this.towerEvent;
    if (this.eventControlsBreach || this.geniusTraining) return;
    const extraLayers = this.hasPerk('heavy_cleave') ? 2 : 1;
    for (let k = 0; k < extraLayers; k++) {
      if (this.phase !== 'PLAYING' || this.towerEvent !== activeEvent) break;
      const nextSlab = this.slabs[this.activeIndex];
      if (!nextSlab || nextSlab.shieldPickup || nextSlab.mechanic?.id === 'timedGate' ||
        (this.isPerkSlab(nextSlab) && !this.deferChoice(nextSlab))) break;
      const nextHit = resolveImpactSegment(this.impactSlab(nextSlab), this.elapsed, edgeForgiveness, this.orbAngle);
      if (nextHit.type === 'spikes' || (!this.isOverdrive && nextHit.type === 'hazard')) break;
      this.smashActiveSlab(nextSlab, nextHit.type, false, false, nextHit.hp, nextHit.mechanic);
      if (!this.isHolding) break;
    }
  }

  private get eventControlsBreach(): boolean {
    const event = this.towerEvent?.id;
    return event === 'autopilot' || event === 'domino' || event === 'wall' || event === 'reverse';
  }

  private deferChoice(slab: Slab): boolean {
    if (!this.isOverdrive || this.tutorialStep !== 'OFF') return false;
    this.deferredChoices.push({ ...slab });
    slab.segments = [{ start: 0, end: TWO_PI, type: 'safe' }];
    slab.perkChoices = undefined;
    slab.waveTag = undefined;
    return true;
  }

  private restoreChoices(): void {
    let index = this.activeIndex + 1;
    for (const pending of this.deferredChoices) {
      while (this.slabs[index]?.shieldPickup || this.slabs[index]?.supplyPerk ||
        this.slabs[index]?.mechanic || this.slabs[index]?.core || this.isPerkSlab(this.slabs[index])) index++;
      this.ensureSlabsAhead();
      const destination = this.slabs[index];
      if (!destination) break;
      Object.assign(destination, { ...pending, index: destination.index });
      index += 2;
    }
    this.deferredChoices.length = 0;
  }

  private isPerkSlab(slab: Slab | undefined): boolean {
    return Boolean(slab && slab.segments[0]?.type === 'perk_1');
  }

  private ensurePerkChoicesAssigned(): void {
    const end = Math.min(this.slabs.length, this.activeIndex + 8);
    for (let i = this.activeIndex; i < end; i++) {
      const slab = this.slabs[i];
      if (this.isPerkSlab(slab) && !slab.perkChoices) {
        const eligible = RUN_PERKS.filter(perk => this.difficulty >= LEVEL_SIX ||
          !['bullet_time', 'time_bank', 'gear_master'].includes(perk.id));
        const unowned = eligible.filter(perk => !this.activePerks.includes(perk.id));
        const pool = unowned.length >= 3 ? [...unowned] : [...eligible];
        const random = createPRNG(hashString(`perks:${this.runSeed}:${slab.index}`));
        for (let k = pool.length - 1; k > 0; k--) {
          const j = Math.floor(random() * (k + 1));
          [pool[k], pool[j]] = [pool[j], pool[k]];
        }
        slab.perkChoices = pool.slice(0, 3);
      }
    }
  }

  private getUpcomingPerkState(): {
    choices: RunPerkDef[];
    focusedIndex: number;
    distance: number;
  } {
    if (this.isOverdrive) return { choices: [], focusedIndex: -1, distance: -1 };
    this.ensurePerkChoicesAssigned();
    const maxLookahead = Math.min(this.slabs.length - 1, this.activeIndex + 5);
    for (let i = this.activeIndex; i <= maxLookahead; i++) {
      const slab = this.slabs[i];
      if (this.isPerkSlab(slab) && slab.perkChoices) {
        const dist = i - this.activeIndex;
        const seg = resolveImpactSegment(slab, this.elapsed, 0, this.orbAngle);
        const focusedIndex =
          seg.type === 'perk_1'
            ? 0
            : seg.type === 'perk_2'
            ? 1
            : seg.type === 'perk_3'
            ? 2
            : -1;
        return {
          choices: slab.perkChoices,
          focusedIndex,
          distance: dist,
        };
      }
    }
    return { choices: [], focusedIndex: -1, distance: -1 };
  }

  private getStatuses(): StatusDuration[] {
    const list: StatusDuration[] = [];
    const add = (id: string, name: string, mark: string, seconds: number, total = seconds, direction?: -1 | 1) => {
      if (seconds > 0) list.push({ id, name, mark, seconds, fraction: seconds / total, direction });
    };
    if (this.isOverdrive) list.push({ id: 'fever', name: '超神', mark: 'ϟ', seconds: this.overdriveTimer,
      layers: this.overdriveLayersRemaining, fraction: Math.min(this.overdriveLayersRemaining / this.overdriveLayerLimit, this.overdriveTimer / this.overdriveDuration) });
    const gateRemaining = this.gateRemaining;
    if (gateRemaining !== undefined) {
      const { name, mark } = TOWER_MECHANICS.timedGate;
      if (gateRemaining > 0) add('timedGate', name, mark, gateRemaining, this.gateDuration);
      else list.push({ id: 'timedGate', name, mark: '⊠', fraction: 0, lasting: '已封门 · 护盾强穿' });
    }
    if (this.springFlight) {
      const { name, mark } = TOWER_MECHANICS.spring;
      if (this.springFlight === 'ready') list.push({
        id: 'spring', name, mark, seconds: this.peakDropWindow, fraction: this.peakDropWindow / SPRING_APEX_WINDOW, lasting: '现在砸',
      });
      else list.push({ id: 'spring', name, mark, seconds: -this.orbVy / this.bounceAcceleration, lasting: '距最高点' });
    }
    for (const [id, effect] of this.activeMechanics) {
      if (id === 'echo' && this.echoShadow?.index !== this.activeIndex) continue;
      const { name, mark } = TOWER_MECHANICS[id];
      add(id, name, mark, effect.remaining, effect.duration, effect.direction);
    }
    add('timedShield', '限时护盾', '◈', this.timedShieldRemaining, TIMED_SHIELD_SECONDS);
    add('invulnerable', '伤害免疫', '◇', this.invulnTimer, 3);
    add('slowMotion', '子弹时间', '◷', this.slowMoTimer, 1.6);
    add('feverCooldown', '超神冷却', 'ϟ', this.overdriveCooldown, this.towerDifficulty.overdriveCooldown);
    add('collapseGrace', '脱险窗口', '⇢', this.collapseGrace, PHYSICS.BLITZ_STUN_SEC + .6);
    add('stun', '撞击眩晕', '⊘', this.impactStun, PHYSICS.BLITZ_STUN_SEC);
    add('cooling', '散热', '◷', this.coolingLock, HEAT_LOCK_SECONDS);
    add('sonar', '声呐显影', '≋', this.sonarUntil - this.elapsed, SONAR_REVEAL_TIME);
    if (this.mode === 'distortion') list.push({ id: 'mutatedRule', name: DISTORTION_LABELS[this.rule], mark: '↻', layers: 10 - this.depth % 10 });
    if (this.mode === 'rhythm' && this.hasStartedAction) {
      const beat = Math.floor(this.rhythmTime);
      const offset = beat % PHRASE_BEATS;
      if (offset >= PHRASE_BEATS - 2) {
        const seconds = (1 - (this.rhythmTime % 1)) * beatLength(this.runSeed, beat) +
          (offset === PHRASE_BEATS - 2 ? beatLength(this.runSeed, beat + 1) : 0);
        add('phrase', '即将换拍', '♪', seconds, 1.35);
      }
    }
    if (this.sleepyBonusUntil > this.depth) list.push({ id: 'comboBonus', name: '双倍连击', mark: '×', layers: this.sleepyBonusUntil - this.depth });
    if (this.towerEvent && this.eventNotice) {
      const event = this.towerEvent;
      list.push({ id: 'event', name: this.eventNotice.title, mark: '!', seconds: event.time === null ? undefined : event.time,
        layers: event.endDepth > this.depth ? event.endDepth - this.depth : undefined, fraction: this.eventNotice.progress });
    }
    if (this.mode === 'freeze' || this.trialRule === 'freeze') {
      list.push({ id: 'timeRate', name: '时停规则', mark: 'Ⅱ', lasting: this.isHolding ? '松手减速' : '按下恢复' });
    }
    if (this.gearCount) list.push({ id: 'rotation', name: '齿轮旋向', mark: this.globalDir < 0 ? '↶' : '↷',
      direction: this.globalDir < 0 ? -1 : 1, lasting: '持续至再换向' });
    if (this.shieldCharges) list.push({ id: 'shield', name: '护盾', mark: '⬡', hits: this.shieldCharges });
    for (const id of this.activePerks) {
      const perk = RUN_PERKS.find(item => item.id === id);
      if (!perk || (id === 'last_stand' && this.lastStandUsed)) continue;
      list.push({ id: perk.id, name: perk.name, mark: '✚', hits: perk.id === 'last_stand' ? 1 : undefined, wholeRun: perk.id !== 'last_stand' });
    }
    return list;
  }

  public getHudSnapshot(): EngineHudSnapshot {
    const perkState = this.getUpcomingPerkState();
    return {
      mode: this.mode,
      phase: this.phase,
      special: this.getSpecialHud(),
      tutorialStep: this.tutorialStep,
      tutorialGate: this.tutorialGate,
      stageNumber: this.stageNumber,
      stageTarget: this.stageTarget,
      stageName: this.stageName,
      depth: this.depth,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      bestDepth: this.bestDepth,
      isOverdrive: this.isOverdrive,
      overdriveCharge: this.overdriveCharge,
      overdriveTimer: this.overdriveTimer,
      overdriveDuration: this.overdriveDuration,
      overdriveLayersRemaining: this.overdriveLayersRemaining,
      overdriveLayerLimit: this.overdriveLayerLimit,
      overdriveCooldown: this.overdriveCooldown,
      shieldCharges: this.shieldCharges,
      timedShieldRemaining: this.timedShieldRemaining,
      slowMoTimer: this.slowMoTimer,
      statuses: this.getStatuses(),
      genius: this.geniusRun,
      geniusDrill: this.geniusTraining ? { id: GENIUS_DRILLS[this.geniusDrill], step: this.geniusDrill + 1, count: GENIUS_DRILLS.length } : undefined,
      blitzTimeLeft: this.blitzTimeLeft,
      waveBanner: this.waveBanner,
      towerEvent: this.eventNotice ?? undefined,
      hasStartedAction: this.hasStartedAction,
      isHolding: this.isHolding || this.pendingTapStrike,
      runSeed: this.runSeed,
      difficulty: this.difficulty,
      activePerks: [...this.activePerks],
      pendingPerkChoices: [...this.pendingPerkChoices],
      activePerkChoices: perkState.choices,
      focusedPerkIndex: perkState.focusedIndex,
      perkSlabDistance: perkState.distance,
      perkChargeProgress: this.perkChargeProgress,
      lastStandReady: this.hasPerk('last_stand') && !this.lastStandUsed,
    };
  }

  public setBlitzGhost(trace: number[] | null): void {
    this.sharedGhost = trace;
    if (this.mode === 'blitz' && !this.hasStartedAction) this.blitzGhost = trace ?? this.store.getBlitzGhost(this.difficulty);
  }

  private getBlitzGhostDepth(): number | undefined {
    if (!this.blitzGhost) return undefined;
    const time = Math.min(60, this.blitzElapsed);
    const start = Math.floor(time);
    const from = this.blitzGhost[start];
    return from + ((this.blitzGhost[start + 1] ?? from) - from) * (time - start);
  }

  private emitHud(force = false): void {
    if (this.updatingFrame) {
      this.queuedHud = true;
      this.urgentHud ||= force;
      return;
    }
    const now = performance.now();
    const upcomingPerk = this.isPerkSlab(this.slabs[this.activeIndex]);
    const needsHighPrecision = this.mode === 'rhythm' || upcomingPerk || this.perkChargeProgress > 0;
    const frequentHud = ((this.mode === 'blitz' || isSpecialMode(this.mode)) && this.hasStartedAction) ||
      this.tutorialStep !== 'OFF' || this.isOverdrive || this.slowMoTimer > 0;
    const minInterval = this.performanceMode
      ? (needsHighPrecision ? 32 : 66)
      : (needsHighPrecision || frequentHud ? 24 : 50);
    if (!force && now - this.lastHudEmit < minInterval) return;
    this.lastHudEmit = now;
    this.callbacks.onHudChange(this.getHudSnapshot());
  }

  private ensureSlabsAhead(): void {
    while (this.slabs.length < this.activeIndex + 56) {
      this.slabs.push(this.generator.nextSlab());
    }
  }

  private addScreenShake(mag: number, duration: number): void {
    const effMag = this.softMode ? mag * 0.22 : mag;
    const effDur = this.softMode ? duration * 0.58 : duration;
    this.shakeMag = Math.max(this.shakeMag, effMag);
    this.shakeTime = Math.max(this.shakeTime, effDur);
  }

  private spawnFloatText(text: string, x: number, y: number, large = false): void {
    const safeY = Math.max(108, y);
    this.floatTexts.push({
      text,
      x,
      y: safeY,
      vy: large ? -48 : -38,
      life: 0,
      maxLife: large ? 1.05 : 0.78,
      large,
    });
  }

  private spawnRipple(
    worldY: number,
    maxR: number,
    strokeWidth = 2,
    kind: RippleEffect['kind'] = 'bounce'
  ): void {
    const maxLife =
      kind === 'overdrive' || kind === 'crit'
        ? 0.44
        : kind === 'smash' || kind === 'star'
        ? 0.36
        : 0.32;
    this.ripples.push({
      worldY,
      r: PHYSICS.ORB_RADIUS * 0.65,
      maxR,
      life: 0,
      maxLife,
      strokeWidth,
      kind,
    });
  }

  private spawnSlabShards(slab: Slab, isOverdrive: boolean): void {
    const cx = this.vw * 0.5;
    const towerW = this.getTowerW();
    const halfW = towerW * 0.5;
    const screenY = this.getSurfaceY() + (slab.index * PHYSICS.SLAB_PITCH - this.camY);
    const standardCount = (this.softMode ? (isOverdrive ? 6 : 4) : isOverdrive ? 14 : 9) +
      Math.min(this.softMode ? 3 : 9, Math.floor(this.combo / 3));
    const lightParticles = this.compactRendering && this.mobilePixelScale === MOBILE_LOW_PIXEL_SCALE;
    const count = lightParticles ? Math.ceil(standardCount * 0.55) : standardCount;
    if (lightParticles && this.shards.length + count > 64) {
      this.shards.splice(0, this.shards.length + count - 64);
    }

    const fx =
      this.softMode && !isSkinAllowedInSoftMode('fx', this.loadout.fx)
        ? 'blocks'
        : this.loadout.fx;
    const shape: ShardParticle['shape'] =
      fx === 'shards'
        ? 'tri'
        : fx === 'ink'
        ? 'dot'
        : fx === 'sparks'
        ? 'line'
        : fx === 'rings'
        ? 'ring'
        : fx === 'glitch'
        ? 'glitch'
        : fx === 'confetti'
        ? 'confetti'
        : fx === 'cross'
        ? 'cross'
        : fx === 'hex'
        ? 'hex'
        : fx === 'lightning'
        ? 'lightning'
        : 'rect';

    if (!this.softMode && (fx === 'ink' || fx === 'rings' || fx === 'lightning')) {
      this.spawnRipple(
        slab.index * PHYSICS.SLAB_PITCH,
        towerW * 0.68,
        2.1,
        isOverdrive ? 'overdrive' : 'smash'
      );
    }

    const speedScale = this.softMode ? 0.62 : 1.0;

    for (let i = 0; i < count; i++) {
      const frac = (i + 0.5) / count;
      const x = cx - halfW + frac * towerW;
      const side = frac < 0.5 ? -1 : 1;
      const spread = Math.abs(frac - 0.5) * 2 + 0.25;
      const speedX =
        side * (140 + Math.random() * 260) * spread * (isOverdrive ? 1.4 : 1.0) * speedScale;
      const speedY = -(90 + Math.random() * 210) * (isOverdrive ? 1.25 : 1.0) * speedScale;

      this.shards.push({
        x,
        y: screenY + PHYSICS.SLAB_HEIGHT * 0.5,
        vx: speedX,
        vy: speedY,
        w: this.softMode ? 8 + Math.random() * 9 : 10 + Math.random() * 16,
        h: this.softMode ? 5 + Math.random() * 6 : 6 + Math.random() * 10,
        angle: fx === 'glitch' ? 0 : (Math.random() - 0.5) * 0.5,
        vAngle: fx === 'glitch' ? 0 : side * (this.softMode ? 2 + Math.random() * 4 : 4 + Math.random() * 10),
        life: 0,
        maxLife: this.softMode ? 0.34 + Math.random() * 0.16 : 0.52 + Math.random() * 0.3,
        hatched: this.softMode ? false : Math.random() < 0.26,
        shape,
      });
    }
  }

  /**
   * 震荡核爆 / 穿针大师 额外震碎下方层（自动跳过强化层，避免误穿）
   */
  private shatterExtraLayers(count: number, throughPerks = false): void {
    for (let k = 0; k < count; k++) {
      if (this.phase !== 'PLAYING') break;
      const slab = this.slabs[this.activeIndex];
      if (!slab || slab.shieldPickup || slab.mechanic?.id === 'timedGate' ||
        (this.isPerkSlab(slab) && !this.deferChoice(slab) && !throughPerks) ||
        (!throughPerks && this.eventControlsBreach)) break;
      if (!slab.pickupBand) this.claimSupply(slab);
      this.advanceDepth();
      this.lastBreachAt = this.elapsed;
      this.score += this.applyScoreMult(15);
      this.spawnSlabShards(slab, true);
      this.spawnRipple(slab.index * PHYSICS.SLAB_PITCH, this.getTowerW() * 0.54, 2.4, 'overdrive');
      this.activeIndex += 1;
      this.ensureSlabsAhead();
      this.consumeOverdriveLayer();
      this.observeBlitzDepth();
      const mechanic = slab.mechanic;
      if (mechanic) {
        const trigger = MECHANIC_TRIGGER[mechanic.id];
        if ((trigger === 'breach' || trigger === 'target') && !mechanic.band) this.beginMechanic(mechanic);
      }
      this.onEventLayerBroken(false);
      if (this.mode === 'daily' && this.depth >= DAILY_CLEAR_DEPTH) {
        this.finishRunAsGameOver();
        break;
      }
      if (
        !this.isTutorialRun &&
        this.tutorialStep === 'OFF' &&
        this.mode !== 'stage' &&
        this.depth > this.bestDepth
      ) {
        this.bestDepth = this.depth;
        if (this.prevBestAtRunStart > 0 && !this.passedBestLine) {
          this.passedBestLine = true;
          this.sound.playNewBest();
          this.spawnFloatText('刷新纪录', this.vw * 0.5, this.getSurfaceY() - 78, true);
        }
      }
      if (this.isTutorialRun && this.tutorialStep === 'OFF' && this.score >= 500) {
        this.finishTutorialAutoStop();
        break;
      }
      if (this.mode === 'stage' && this.depth >= this.stageTarget && !this.pendingBankScore) {
        this.triggerStageClear();
        break;
      }
      if (this.echoShadow?.index === this.activeIndex) break;
    }
  }

  private consumeOverdriveLayer(): void {
    if (!this.isOverdrive) return;
    this.overdriveLayersRemaining -= 1;
    if (this.overdriveLayersRemaining === 0) this.endOverdrive();
  }

  private endOverdrive(): void {
    this.isOverdrive = false;
    this.overdriveTimer = 0;
    this.overdriveLayersRemaining = 0;
    this.restoreChoices();
    this.overdriveCharge = 0;
    if (this.tutorialStep === 'FEVER') this.tutorialStep = 'PERFORMANCE';
    this.overdriveCooldown = getDifficultyProfile(this.difficulty).overdriveCooldown;
    const poweredFall = this.critStrike === 'spring';
    if (!poweredFall) {
      const wasHolding = this.isHolding;
      this.isHolding = false;
      this.pendingTapStrike = false;
      this.critStrike = null;
      this.inputLockedUntilRelease ||= wasHolding;
    }
    this.combo = 0;
    this.siphonComboAwarded = false;
    if (this.hasPerk('phantom_step')) {
      this.invulnTimer = Math.max(this.invulnTimer, 0.9);
    }
    this.callbacks.onOverdriveChange(false);
    this.sound.stopOverdriveDrone();

    const bounceMult = this.hasPerk('overclock') ? 1.05 : 0.85;
    if (!this.springFlight && !poweredFall) this.orbVy = -PHYSICS.BOUNCE_IMPULSE * bounceMult;
    this.platform.vibrate('light');
    this.spawnRipple(this.orbY + PHYSICS.ORB_RADIUS, 68, 2.2, 'overdrive');
    this.emitHud(true);
  }

  private triggerOverdrive(): void {
    const difficulty = getDifficultyProfile(this.difficulty);
    const baseDur = difficulty.overdriveDuration;
    const duration = this.tutorialStep === 'FEVER' ? 2.5 : Math.max(
      0.7,
      this.hasPerk('greed_multiplier') ? baseDur - 0.22 : baseDur
    );

    this.isOverdrive = true;
    this.overdriveTimer = duration;
    this.overdriveDuration = duration;
    this.overdriveLayerLimit = this.tutorialStep === 'FEVER' ? 8 : 15 - difficulty.tierIndex;
    this.overdriveLayersRemaining = this.overdriveLayerLimit;
    if (this.tutorialStep === 'FEVER') this.microFreezeTimer = Math.max(this.microFreezeTimer, 0.38);
    this.overdriveCharge = 1;
    this.overdriveCount += 1;
    this.callbacks.onOverdriveChange(true);
    this.sound.playOverdriveStart();
    this.platform.vibrate('burst');
    this.addScreenShake(9, 0.22);
    this.spawnRipple(this.orbY + PHYSICS.ORB_RADIUS, this.getTowerW() * 0.9, 3.2, 'overdrive');
    if (this.hasPerk('shockwave_core')) {
      this.shatterExtraLayers(2);
      this.spawnFloatText('狂热核爆 · 震碎 2 层', this.vw * 0.5, this.getSurfaceY() - 54, true);
    } else {
      this.spawnFloatText('狂热穿透', this.vw * 0.5, this.getSurfaceY() - 54, true);
    }
    this.emitHud(true);
  }

  private addOverdriveCharge(amount: number, gravity = this.towerEvent?.id === 'gravity'): void {
    if (this.geniusTraining || this.isOverdrive || this.overdriveCooldown > 0 || (this.tutorialStep !== 'OFF' && this.tutorialStep !== 'FEVER')) return;
    this.overdriveCharge = Math.min(1, this.overdriveCharge + amount * (gravity ? 2 : 1));
    if (this.overdriveCharge >= 0.999) {
      this.triggerOverdrive();
    }
  }

  private evaluateNearMissOnRelease(): void {
    if (this.phase !== 'PLAYING' || this.tutorialStep !== 'OFF') return;
    if (this.isOverdrive || this.smashedThisHold <= 0 || this.nearMissCooldown > 0) return;

    const active = this.slabs[this.activeIndex];
    if (!active) return;
    const slab = this.impactSlab(active);

    const topY = slab.index * PHYSICS.SLAB_PITCH;
    const distToSlab = topY - (this.orbY + PHYSICS.ORB_RADIUS);
    if (distToSlab > 56) return;

    let dangerImminent = ['hazard', 'spikes'].includes(resolveImpactSegment(slab, this.elapsed, undefined, this.orbAngle).type);
    if (!dangerImminent) {
      const vel = slab.currentVel;
      const steps = this.hasPerk('edge_dancer')
        ? [0.05, 0.1, 0.16, 0.22, 0.28]
        : [0.05, 0.1, 0.15, 0.2];
      const segs = getEffectiveSegments(slab, this.elapsed);
      for (const dtStep of steps) {
        const futureAngle = slab.angle + vel * dtStep;
        const futureLocal = normalizeAngle(0 - futureAngle);
        for (const seg of segs) {
          if (futureLocal >= seg.start && futureLocal < seg.end && seg.type === 'hazard') {
            dangerImminent = true;
            break;
          }
        }
        if (dangerImminent) break;
      }
    }

    if (dangerImminent) {
      const scoreBonus = this.hasPerk('edge_dancer') ? 32 : 22;
      const earnedBonus = this.applyScoreMult(scoreBonus);
      const chargeBonus = this.hasPerk('edge_dancer') ? 0.25 : 0.14;

      this.nearMissCount += 1;
      this.score += earnedBonus;
      this.nearMissCooldown = 0.38;
      this.nearMissFlash = 1.0;
      if (this.difficulty >= LEVEL_SIX) this.slowMoTimer = Math.max(this.slowMoTimer, 0.24); // 极爽微子弹时间！
      this.addOverdriveCharge(chargeBonus);
      this.sound.playNearMiss();
      this.platform.vibrate('light');

      const cx = this.vw * 0.5;
      const orbScreenY = this.getSurfaceY() + (this.orbY - this.camY);

      this.spawnFloatText(`擦边 +${earnedBonus}`, cx + 56, orbScreenY - 14, false);
      this.spawnRipple(this.orbY, 54, 1.9, 'shield');
    }
  }

  private applyScoreMult(base: number): number {
    // 首次教学热身局固定按 1.0× 计分，保持 500 分热身目标直观稳定
    if (this.isTutorialRun) {
      return Math.max(1, Math.round(base));
    }
    const diffMult = getDifficultyProfile(this.difficulty).scoreMult;
    const perkMult = this.hasPerk('greed_multiplier') ? 1.6 : 1.0;
    return Math.max(1, Math.round(base * diffMult * perkMult));
  }

  private playBounceSound(characterOnly = false): void {
    const { orb } = this.loadout;
    if (orb === 'slime' || orb === 'dafeiyu') void this.sound.playCharacterBounce(orb);
    else if (!characterOnly) this.sound.playBounce();
  }

  private activatePerkFromSlab(slab: Slab, slotIdx: number, autoClaim = false): void {
    this.ensurePerkChoicesAssigned();
    const chosen = slab.perkChoices?.[slotIdx];
    if (!chosen) return;
    if (!this.activePerks.includes(chosen.id)) {
      this.activePerks.push(chosen.id);
    }
    this.invulnTimer = Math.max(this.invulnTimer, 0.85);
    this.sound.playNewBest();
    this.platform.vibrate('burst');
    this.spawnFloatText(
      autoClaim ? `自动强化 · ${chosen.name}` : `已选 ${slotIdx + 1} · ${chosen.name}`,
      this.vw * 0.5,
      this.getSurfaceY() - 60,
      true
    );
  }

  private claimSupply(slab: Slab): void {
    if (!slab.supplyPerk) return;
    const perk = RUN_PERKS.find(({ id }) => id === slab.supplyPerk);
    if (!perk || this.hasPerk(perk.id)) return;
    this.activePerks.push(perk.id);
    this.sound.playNewBest();
    this.specialFeedback(perk.name);
  }

  private beginMechanic(tile: MechanicTile): void {
    const definition = TOWER_MECHANICS[tile.id];
    if (tile.id === 'timedGate' || tile.id === 'spikes') return;
    if (tile.id === 'echo') {
      const target = this.slabs[this.activeIndex];
      if (!target || target.shieldPickup || target.supplyPerk || target.core || target.mechanic ||
        !target.segments.some(segment => segment.type === 'safe')) return;
      this.echoShadow = { index: target.index, angle: normalizeAngle(this.orbAngle - target.angle) };
      if (!this.isOverdrive) this.mechanicRebound(PHYSICS.BOUNCE_IMPULSE * .88);
    }
    if (tile.id === 'spring') {
      const height = this.getSurfaceY() + 92;
      this.mechanicRebound(Math.sqrt(2 * this.bounceAcceleration * height));
      this.peakDropWindow = 0;
      this.springFlight = 'rising';
      this.orbTrail.length = 0;
    } else {
      const duration = definition.seconds * (this.sandbox?.durationScale ?? 1);
      this.activeMechanics.set(tile.id, { ...tile, remaining: duration, duration });
    }
    if (tile.id === 'swap') this.activeMechanics.delete('spikeBloom');
    if (tile.id === 'spikeBloom') this.activeMechanics.delete('swap');
    if (tile.id === 'blink') this.blinkLanding = -1;
    this.sound.playStarHit();
    this.specialFeedback(definition.name);
    this.emitHud(true);
  }

  private mechanicRebound(speed: number): void {
    this.inputLockedUntilRelease ||= this.isHolding;
    this.isHolding = false;
    this.pendingTapStrike = false;
    this.critStrike = null;
    this.combo = 0;
    this.siphonComboAwarded = false;
    this.smashedThisHold = 0;
    this.orbVy = -speed;
    this.sound.releaseSmashPitch();
  }

  private tickTimedGate(dt: number): void {
    const remaining = this.gateRemaining;
    if (remaining === undefined || remaining <= 0 || (!this.hasStartedAction && !this.sandbox)) return;
    const next = Math.max(0, remaining - dt);
    if (this.timedGate?.index === this.activeIndex) this.timedGate.remaining = next;
    else this.timedGate = { index: this.activeIndex, remaining: next };
    if (next === 0) this.sound.playArmorCrack();
    this.emitHud(next === 0);
  }

  private get hazardShift(): HazardShift | undefined {
    if (this.activeMechanics.has('spikeBloom')) return 'spikeBloom';
    if (this.activeMechanics.has('swap')) return 'swap';
  }

  private blinkToNearbyLayer(): void {
    if (this.blinkLanding === this.activeIndex) return;
    const current = this.slabs[this.activeIndex];
    const next = this.slabs[this.activeIndex + 1];
    const ordinary = (slab: Slab) => !slab.shieldPickup && !slab.supplyPerk && !slab.mechanic && !slab.core &&
      slab.segments.every(segment => segment.type === 'safe' || segment.type === 'hazard');
    const advance = this.geniusTraining
      ? this.activeIndex % GENIUS_DRILL_LAYERS === 1
      : (hashString(`blink:${this.runSeed}:${this.activeIndex}`) & 3) < 2;
    if (advance && next && ordinary(current) && ordinary(next)) this.activeIndex += 1;
    this.ensureSlabsAhead();
    this.blinkLanding = this.activeIndex;
    const surface = this.slabs[this.activeIndex].index * PHYSICS.SLAB_PITCH;
    this.spawnRipple(this.orbY, 34, 2, 'star');
    this.orbY = surface - PHYSICS.ORB_RADIUS - .01;
    this.spawnRipple(surface, 52, 2.6, 'star');
    this.orbTrail = [];
  }

  private updateMechanic(dt: number): void {
    let expired = false;
    for (const [id, effect] of this.activeMechanics) {
      effect.remaining = Math.max(0, effect.remaining - dt);
      if (effect.remaining === 0) {
        expired = true;
        this.activeMechanics.delete(id);
        if (id === 'echo') this.echoShadow = undefined;
      }
    }
    const conveyor = this.activeMechanics.get('conveyor');
    const ricochet = this.activeMechanics.get('ricochet');
    const oscillation = ricochet ? Math.sin((ricochet.duration - ricochet.remaining) * 8) * .63 * ricochet.direction : 0;
    const target = Math.max(-.65, Math.min(.65, (conveyor?.direction ?? 0) * .52 + oscillation));
    this.orbAngleVelocity += ((target - this.orbAngle) * 86 - this.orbAngleVelocity * 14) * dt;
    this.orbAngle = Math.max(-.69, Math.min(.69, this.orbAngle + this.orbAngleVelocity * dt));
    const tilt = (this.activeMechanics.get('tilt')?.direction ?? 0) * .115;
    this.boardTilt += (tilt - this.boardTilt) * (1 - Math.exp(-7 * dt));
    const flipped = this.activeMechanics.has('invert') ? 1 : 0;
    this.boardFlip += (flipped - this.boardFlip) * (1 - Math.exp(-12 * dt));
    if (expired || this.activeMechanics.size) this.emitHud(expired);
  }

  private smashActiveSlab(slab: Slab, hitType: SegmentType, isCrit: boolean, tap = false, armorHp?: number, hitMechanic = false): void {
    if (!slab.pickupBand || hitMechanic) this.claimSupply(slab);
    const eventAtImpact = this.towerEvent?.id;
    let bonusCharge = 0;
    this.advanceDepth();
    this.combo += 1;
    this.smashedThisHold += 1;

    // 与难度倍率直接挂钩的精细计分体系：基准层分 + 连击递进 + 机关/重砸爆发，再乘以难度 scoreMult
    let points = this.isOverdrive ? 18 : 10;
    points += Math.min(12, Math.floor(this.combo / 4) * 2) * (this.depth <= this.sleepyBonusUntil ? 2 : 1);
    if (isCrit) points += this.hasPerk('apex_magnet') ? 38 : 20;
    if (hitType === 'star') points += 40;
    if (hitType === 'gate') points += this.hasPerk('needle_sniper') ? 110 : 60;
    if (hitType === 'armor') points += this.hasPerk('armor_breaker') ? 24 : 14;
    if (hitType === 'gear' && this.hasPerk('gear_master')) points += 32;
    if (this.hasPerk('flow_surge') && this.combo >= 8) points += 12;

    const earned = this.applyScoreMult(points);
    if (this.trialRule === 'bank' && !tap && this.isHolding) {
      this.bankMultiplier = 2 ** Math.min(42, this.smashedThisHold - 1);
      this.pendingBankScore = Math.min(Number.MAX_SAFE_INTEGER, this.pendingBankScore + earned * this.bankMultiplier);
    } else {
      this.score += earned;
    }
    const thursdayBonus = eventAtImpact === 'thursday' && hitType === 'armor' && armorHp === 3;
    if (thursdayBonus) {
      this.score += 50;
      bonusCharge += 0.5;
      this.specialFeedback('V50 暴击 · +50 分');
    }
    if (this.towerEvent?.id === 'reminder') this.score += 100;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }

    const cx = this.vw * 0.5;
    const surfaceY = this.getSurfaceY();

    // 各类特色机关核心反馈
    if (hitType === 'star') {
      this.starCount += 1;
      const slowDur = this.hasPerk('bullet_time')
        ? PHYSICS.SLOWMO_DURATION * 1.9
        : PHYSICS.SLOWMO_DURATION;
      if (this.difficulty >= LEVEL_SIX || this.sandbox) this.slowMoTimer = Math.max(this.slowMoTimer, slowDur);
      this.sound.playStarHit();
      if (this.hasPerk('crystal_siphon')) {
        this.store.grantBonusCrystals(2);
        this.spawnFloatText('星标虹吸 · +2 碎晶', cx, surfaceY - 40, true);
      } else {
        this.spawnFloatText(this.difficulty >= LEVEL_SIX || this.sandbox ? '刀尖星标 · 子弹时间' : '击中星标 · 充能加速', cx, surfaceY - 40, true);
      }
      this.addOverdriveCharge(0.24);
    } else if (hitType === 'gate') {
      this.gateCount += 1;
      this.microFreezeTimer = 0.055;
      if (this.difficulty >= LEVEL_SIX && this.hasPerk('bullet_time')) {
        this.slowMoTimer = Math.max(this.slowMoTimer, PHYSICS.SLOWMO_DURATION * 1.2);
      }
      this.sound.playStarHit();
      const gateEarned = this.applyScoreMult(this.hasPerk('needle_sniper') ? 110 : 60);
      if (this.hasPerk('needle_sniper')) {
        this.spawnFloatText(`穿针大师 +${gateEarned}`, cx, surfaceY - 46, true);
        bonusCharge += 0.55;
      } else {
        this.spawnFloatText(`穿针引线 +${gateEarned}`, cx, surfaceY - 46, true);
        bonusCharge += 0.36;
      }
    } else if (hitType === 'gear') {
      this.gearCount += 1;
      this.globalDir *= -1;
      if (this.difficulty >= LEVEL_SIX && this.hasPerk('gear_master')) {
        this.slowMoTimer = Math.max(this.slowMoTimer, 0.9);
      }
      this.sound.playSlowMo();
      this.addScreenShake(6.5, 0.14);
      this.spawnFloatText('齿轮反转', cx, surfaceY - 42, true);
    } else {
      this.sound.playSmash(this.combo, this.isOverdrive, isCrit);
    }

    if (isCrit) {
      this.critCount += 1;
      this.microFreezeTimer = Math.max(this.microFreezeTimer, 0.045);
      this.spawnFloatText('高点重砸', cx - 56, surfaceY - 18, false);
      bonusCharge += 0.2;
    }

    if (slab.waveTag && (!this.isPerkSlab(slab) || hitType.startsWith('perk_'))) {
      this.waveBanner = slab.waveTag;
      this.waveBannerTimer = 2.4;
    }

    // 刷新个人纪录实时提示（热身简易局不触发纪录提示）
    if (
      !this.isTutorialRun &&
      this.tutorialStep === 'OFF' &&
      this.mode !== 'stage' &&
      this.depth > this.bestDepth
    ) {
      this.bestDepth = this.depth;
      if (this.prevBestAtRunStart > 0 && !this.passedBestLine) {
        this.passedBestLine = true;
        this.sound.playNewBest();
        this.spawnFloatText('刷新纪录', cx, surfaceY - 78, true);
      }
    }

    this.spawnSlabShards(slab, this.isOverdrive || isCrit);
    this.depthPulse = this.softMode ? 0.45 : 1.0;
    this.impactFlash = this.softMode ? 0.24 : 1.0;
    this.lastBreachAt = this.elapsed;
    if (this.loadout.orb === 'naiwa') {
      void this.sound.playNaiwaLaugh();
    }

    // 每次破层触发立体冲击波涟漪（按击中类型分层强化！）
    const slabSurfaceY = slab.index * PHYSICS.SLAB_PITCH;
    const rippleKind: RippleEffect['kind'] = this.isOverdrive
      ? 'overdrive'
      : isCrit || hitType === 'gate'
      ? 'crit'
      : hitType === 'star' || hitType === 'gear'
      ? 'star'
      : 'smash';
    const rippleMaxR =
      rippleKind === 'overdrive'
        ? this.getTowerW() * 0.62
        : rippleKind === 'crit'
        ? this.getTowerW() * 0.56
        : rippleKind === 'star'
        ? this.getTowerW() * 0.5
        : Math.min(this.getTowerW() * 0.44, 64 + Math.min(24, this.combo * 2.5));
    this.spawnRipple(slabSurfaceY, rippleMaxR, rippleKind === 'smash' ? 2.1 : 2.8, rippleKind);

    this.applyComboImpact(this.isOverdrive || isCrit);
    this.orbScaleX = isCrit ? 1.34 : 1.26;
    this.orbScaleY = isCrit ? 0.68 : 0.76;
    this.platform.vibrate(
      this.isOverdrive || isCrit || hitType === 'gate' || hitType === 'gear'
        ? 'burst'
        : 'medium'
    );

    // 普通破层充能狂热（随剪辑难度动态调整门槛）
    const diffProfile = getDifficultyProfile(this.difficulty);
    const reqCombo = Math.max(
      5,
      this.hasPerk('overclock')
        ? diffProfile.overdriveComboReq - 2
        : diffProfile.overdriveComboReq
    );
    // 推进层数
    this.activeIndex += 1;
    if (this.echoShadow?.index === slab.index) {
      this.echoShadow = undefined;
      this.activeMechanics.delete('echo');
    }
    this.ensureSlabsAhead();
    this.consumeOverdriveLayer();
    this.observeBlitzDepth();
    if (slab.mechanic) {
      const trigger = MECHANIC_TRIGGER[slab.mechanic.id];
      if ((trigger === 'breach' || trigger === 'target') && (!slab.mechanic.band || (hitType === 'safe' && hitMechanic))) {
        this.beginMechanic(slab.mechanic);
      }
    }
    if (this.geniusTraining && this.activeIndex >= GENIUS_DRILLS.length * GENIUS_DRILL_LAYERS) {
      this.store.completeGeniusTraining();
      this.startRun('endless');
      this.callbacks.onToast?.('天才训练完成');
      return;
    }
    if (this.geniusTraining) {
      const next = Math.floor(this.activeIndex / GENIUS_DRILL_LAYERS);
      if (next !== this.geniusDrill) {
        this.activeMechanics.clear();
        this.echoShadow = undefined;
        this.springFlight = undefined;
        this.geniusDrill = next;
        this.inputLockedUntilRelease = this.isHolding;
        this.isHolding = false;
        this.pendingTapStrike = false;
        this.combo = 0;
        this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.88;
        this.sound.releaseSmashPitch();
      }
    }
    this.onEventLayerBroken();
    if (this.phase !== 'PLAYING') return;
    this.addOverdriveCharge(1 / (this.tutorialStep === 'FEVER' ? 5 : reqCombo) + bonusCharge, eventAtImpact === 'gravity');
    if (this.phase !== 'PLAYING') return;

    // 穿针大师：额外贯穿 1 层
    if (hitType === 'gate' && this.hasPerk('needle_sniper') && this.phase === 'PLAYING') {
      this.shatterExtraLayers(1);
    }

    // 碎晶虹吸：单次连击达 8 层直接掠夺 +2 碎晶
    if (
      this.hasPerk('crystal_siphon') &&
      this.combo >= 8 &&
      !this.siphonComboAwarded &&
      this.tutorialStep === 'OFF'
    ) {
      this.siphonComboAwarded = true;
      this.store.grantBonusCrystals(2);
      this.spawnFloatText('8连虹吸 +2 碎晶', cx + 52, surfaceY - 26, false);
    }

    // 时停蓄能：每砸穿 12 层自动开启 0.85 秒免费子弹时间
    if (
      this.difficulty >= LEVEL_SIX && this.hasPerk('time_bank') &&
      this.depth > 0 &&
      this.depth % 12 === 0 &&
      this.tutorialStep === 'OFF'
    ) {
      this.slowMoTimer = Math.max(this.slowMoTimer, 0.85);
      if (this.mode === 'blitz') {
        this.blitzTimeLeft = Math.min(PHYSICS.BLITZ_DURATION, this.blitzTimeLeft + 2);
      }
      this.sound.playSlowMo();
      this.spawnFloatText('时停蓄能 · 慢动作', cx, surfaceY - 64, false);
    }

    if (this.tutorialStep === 'TAP_SMASH') {
      this.tutorialStep = 'HOLD_SMASH';
    } else if (this.tutorialStep === 'HOLD_SMASH' && slab.index === TUTORIAL_GATE_INDEX - 1) {
      this.tutorialStep = 'RELEASE_DODGE';
      this.tutorialReleaseTime = TUTORIAL_RELEASE_WINDOW;
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.72;
    } else if (this.tutorialStep === 'RELEASE_DODGE' && slab.index === TUTORIAL_GATE_INDEX) {
      this.tutorialStep = 'PERK_LAYER';
    } else if (this.tutorialStep === 'PERK_LAYER' && slab.supplyPerk) {
      this.tutorialStep = 'SUPPLY';
    } else if (this.tutorialStep === 'SUPPLY') {
      this.tutorialStep = 'FEVER';
    }

    // 首次特别简单的无尽热身模式：达到 500 分后自动停止，以最终停止分数锁定目标，不触发成就系统
    if (this.isTutorialRun && this.tutorialStep === 'OFF' && this.score >= 500) {
      this.finishTutorialAutoStop();
      return;
    }

    // 节拍试炼模式通关检查
    if (this.mode === 'daily' && this.depth >= DAILY_CLEAR_DEPTH) {
      this.finishRunAsGameOver();
      return;
    }
    if (this.mode === 'stage' && this.depth >= this.stageTarget && !this.pendingBankScore) {
      this.triggerStageClear();
      return;
    }

    this.emitHud(true);
  }

  private finishTutorialAutoStop(): void {
    this.isHolding = false;
    this.pendingTapStrike = false;
    this.inputLockedUntilRelease = false;
    this.isOverdrive = false;
    this.overdriveTimer = 0;
    this.overdriveCharge = 0;
    this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.9;
    this.callbacks.onOverdriveChange(false);
    this.sound.stopOverdriveDrone();
    this.sound.playStageClear();
    this.platform.vibrate('burst');
    this.addScreenShake(7, 0.2);
    this.spawnRipple(this.orbY + PHYSICS.ORB_RADIUS, this.getTowerW() * 0.82, 3.0, 'overdrive');
    this.spawnFloatText(
      `热身达 ${this.score} 分 · 目标锁定`,
      this.vw * 0.5,
      this.getSurfaceY() - 62,
      true
    );
    this.callbacks.onTutorialComplete(this.score);
    this.finishRunAsGameOver();
  }

  private triggerStageClear(): void {
    this.clearTowerEvent();
    this.phase = 'STAGE_CLEAR';
    this.isHolding = false;
    this.inputLockedUntilRelease = true;
    this.isOverdrive = false;
    this.callbacks.onOverdriveChange(false);
    this.sound.playStageClear();
    this.platform.vibrate('heavy');
    this.addScreenShake(8, 0.24);
    this.spawnFloatText('试炼通关', this.vw * 0.5, this.getSurfaceY() - 62, true);

    const summary = this.store.recordCompletedRun({
      mode: this.mode,
      stageNumber: this.stageNumber,
      stageTarget: this.stageTarget,
      stageCleared: true,
      difficulty: this.difficulty,
      assisted: this.assisted,
      runSeed: this.runSeed,
      depth: this.depth,
      score: this.score,
      maxCombo: this.maxCombo,
      nearMissCount: this.nearMissCount,
      overdriveCount: this.overdriveCount,
      starCount: this.starCount,
      critCount: this.critCount,
      shieldSaves: this.shieldSaves,
      gateCount: this.gateCount,
      gearCount: this.gearCount,
      perkCount: this.activePerks.length,
      prevBest: this.prevBestAtRunStart,
      reviveUsed: this.reviveUsed,
      genius: this.geniusRun,
      gameplay: this.getGameplayMetadata(),
    });

    this.emitHud(true);
    window.setTimeout(() => {
      if (!this.destroyed && this.phase === 'STAGE_CLEAR') {
        this.callbacks.onRunFinished(summary);
      }
    }, 520);
  }

  private specialFeedback(message: string): void {
    this.spawnFloatText(message, this.vw * 0.5, this.getSurfaceY() - 54, true);
  }

  private applyComboImpact(heavy = false): void {
    const streak = Math.max(0, this.combo - 1);
    this.microFreezeTimer = Math.max(this.microFreezeTimer, 0.015 + Math.min(20, streak) * 0.0005);
    this.addScreenShake(heavy ? 5.8 : 1 + Math.min(2, streak / 7), heavy ? 0.11 : 0.065);
  }

  private observeBlitzDepth(): void {
    if (this.mode !== 'blitz') return;
    const second = Math.min(60, Math.ceil(this.blitzElapsed));
    while (this.blitzTrace.length <= second) this.blitzTrace.push(this.blitzTrace.at(-1) ?? 0);
    this.blitzTrace[second] = this.depth;
  }

  private onEventLayerBroken(allowRandomEvent = true): void {
    if (!this.sandbox?.event && (!this.towerEventsEnabled || !this.geniusRun || this.difficulty < LEVEL_SIX || this.geniusTraining || this.sandbox || this.mode === 'daily')) return;
    const event = this.towerEvent;
    if (event?.id === 'drift') {
      for (const slab of this.slabs.slice(this.activeIndex, this.activeIndex + 30)) {
        slab.angle = normalizeAngle(slab.angle - Math.sign(slab.currentVel) * Math.PI / 6);
      }
    }
    if (event && this.depth >= event.endDepth && event.id !== 'dayoff') {
      this.finishTowerEvent(true);
    }
    if (this.sandbox || this.hasTriggeredTowerEvent || this.isTutorialRun || isSpecialMode(this.mode) ||
      this.depth < 6) return;
    if (!allowRandomEvent || this.combo < 2) return;
    const choice = chooseTowerEvent(this.runSeed, this.depth, this.trialRule ? TRIAL_SAFE_EVENTS : undefined);
    if (choice) this.startTowerEvent(choice);
  }

  private startTowerEvent(choice: TowerEventId): void {
    const config: { layers: number; seconds?: number } = TOWER_EVENTS[choice];
    this.towerEvent = { id: choice, endDepth: this.depth + config.layers, time: config.seconds ?? null };
    this.hasTriggeredTowerEvent = true;
    const { title, cue } = TOWER_EVENTS[choice];
    this.eventNotice = { id: choice, sequence: ++this.eventSequence, title, cue, progress: 1 };

    if (choice === 'overtime') {
      for (const slab of this.slabs.slice(this.activeIndex, this.activeIndex + config.layers)) {
        if (this.isPerkSlab(slab)) continue;
        this.rememberEventSlab(slab);
        slab.segments = [
          { start: 0, end: TWO_PI * 0.6, type: 'safe', color: 'blue' },
          { start: TWO_PI * 0.6, end: TWO_PI, type: 'hazard' },
        ];
        slab.angle = normalizeAngle(-TWO_PI * 0.29);
        slab.breatheAmp = 0;
      }
    } else if (choice === 'dayoff') {
      this.pendingTapStrike = false;
      this.orbVy = 0;
    } else if (choice === 'wall') {
      const slab = this.slabs.slice(this.activeIndex).find((entry) => !this.isPerkSlab(entry));
      if (!slab) return;
      this.towerEvent.endDepth = this.depth + slab.index - this.activeIndex + config.layers;
      this.rememberEventSlab(slab);
      slab.segments = [{ start: 0, end: TWO_PI, type: 'hazard' }];
      slab.breatheAmp = 0;
    } else if (choice === 'thursday' || choice === 'fragile') {
      this.prepareEventArmor(config.layers, choice === 'thursday');
    }
    this.emitHud(true);
  }

  private prepareEventArmor(layers: number, forceV50: boolean): void {
    const slabs = this.slabs.slice(this.activeIndex, this.activeIndex + layers);
    if (!forceV50 && slabs.some((slab) => slab.segments.some((part) => part.type === 'armor' && (part.hp ?? 2) > 1))) return;
    for (const slab of slabs) {
      const eligible = slab.segments.filter((part) => part.type === 'safe' || part.type === 'armor');
      const target = eligible.find((part) => part.type === 'armor' && part.hp === 3) ??
        eligible.sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
      if (!target) continue;
      this.rememberEventSlab(slab);
      slab.segments = slab.segments.map((part) => part === target ? { ...part, type: 'armor', hp: 3 } : part);
      slab.angle = normalizeAngle(-(target.start + target.end) / 2);
      slab.breatheAmp = 0;
      return;
    }
  }

  private rememberEventSlab(slab: Slab): void {
    this.eventSlabOriginals.set(slab, { segments: slab.segments, angle: slab.angle, breatheAmp: slab.breatheAmp });
  }

  private restoreEventSlabs(): void {
    for (const [slab, original] of this.eventSlabOriginals) {
      if (slab.index >= this.activeIndex) Object.assign(slab, original);
    }
    this.eventSlabOriginals.clear();
  }

  private clearTowerEvent(): TowerEventId | undefined {
    const id = this.towerEvent?.id;
    if (!id) return;
    this.towerEvent = null;
    this.eventNotice = null;
    this.restoreEventSlabs();
    this.store.recordTowerEvent(id);
    return id;
  }

  private finishTowerEvent(completed: boolean): void {
    const id = this.clearTowerEvent();
    if (id === 'autopilot') {
      this.isHolding = false;
      this.pendingTapStrike = false;
      this.critStrike = null;
      this.combo = 0;
      this.smashedThisHold = 0;
      this.orbY = this.activeIndex * PHYSICS.SLAB_PITCH - PHYSICS.ORB_RADIUS;
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.9;
    } else if (id === 'dayoff') {
      this.addOverdriveCharge(0.4);
      this.specialFeedback('狂热充能 +40%');
    } else if (completed && id === 'overtime') {
      this.triggerOverdrive();
    } else if (completed && id === 'sleepy') {
      this.sleepyBonusUntil = this.depth + 5;
      this.specialFeedback('连击分翻倍 · 5 层');
    }
    this.emitHud(true);
  }

  private tickTimedTowerEvent(dt: number): void {
    const event = this.towerEvent;
    if (this.phase !== 'PLAYING' || !event || event.time === null) return;
    event.time = Math.max(0, event.time - dt);
    if (event.id === 'autopilot') {
      const { seconds, layers } = TOWER_EVENTS.autopilot;
      const targetDepth = event.endDepth - Math.ceil((event.time / seconds) * layers);
      if (this.depth < targetDepth) {
        this.shatterExtraLayers(targetDepth - this.depth, true);
        this.applyComboImpact();
      }
    }
    if (this.towerEvent === event && event.time === 0) this.finishTowerEvent(false);
  }

  private updateEventProgress(): void {
    const event = this.towerEvent;
    if (!event || !this.eventNotice) return;
    const { layers, seconds }: { layers: number; seconds?: number } = TOWER_EVENTS[event.id];
    const layersRemaining = layers > 0 ? (event.endDepth - this.depth) / layers : 1;
    const timeRemaining = event.time !== null && seconds ? event.time / seconds : 1;
    const progress = Math.ceil(Math.max(0, Math.min(1, layersRemaining, timeRemaining)) * 40) / 40;
    if (this.eventNotice.progress === progress) return;
    this.eventNotice = { ...this.eventNotice, progress };
    this.emitHud();
  }

  private impactSlab(slab: Slab): Slab {
    const echo = this.echoShadow?.index === slab.index ? this.echoShadow.angle : undefined;
    return eventSlab(slab, this.towerEvent?.id, this.elapsed, this.hazardShift, echo);
  }

  private settleBankScore(bank: boolean): void {
    const amount = this.pendingBankScore;
    this.pendingBankScore = 0;
    this.bankMultiplier = 1;
    if (amount === 0) return;
    if (bank) this.score = Math.min(Number.MAX_SAFE_INTEGER, this.score + amount);
    this.specialFeedback(bank ? `落袋 +${amount.toLocaleString('zh-CN')}` : `烧掉 ${amount.toLocaleString('zh-CN')} 分`);
  }

  private hitSpecialSlab(slab: Slab, hit: SlabSegment, tap: boolean): void {
    this.orbY = slab.index * PHYSICS.SLAB_PITCH - PHYSICS.ORB_RADIUS;
    if (this.mode !== 'rhythm' && this.mode !== 'bank' && this.mode !== 'resonance') {
      this.hitAdvancedSlab(slab, hit, tap);
      return;
    }
    if (hit.type === 'hazard') {
      if (this.mode === 'bank') {
        if (!this.pendingBankScore) this.specialFeedback('撞上斜纹');
        this.settleBankScore(false);
      } else if (this.mode === 'resonance') {
        this.resonanceLives -= 1;
        this.resonanceChain = 0;
        this.resonanceColor = null;
        this.specialFeedback(`撞上斜纹 · 剩 ${this.resonanceLives} 命`);
      } else {
        this.rhythmPressure = Math.min(1, this.rhythmPressure + 0.16);
        this.specialFeedback('撞上斜纹 · 塔身上升');
      }
      this.sound.playPenalty();
      this.platform.vibrate('medium');
      this.endHold({ cancelled: true });
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.88;
      if (this.resonanceLives === 0 || this.rhythmPressure >= 1) this.finishRunAsGameOver();
      this.emitHud(true);
      return;
    }

    if (this.mode === 'rhythm') {
      const onBeat = this.beatAtPress >= 0;
      if (onBeat) {
        this.lastScoredBeat = this.beatAtPress;
        this.critCount += 1;
        this.sound.playRhythmBeat(0, true, true);
        this.platform.vibrate('medium');
      }
      this.beatAtPress = -1;
      if (hit.type === 'armor' && !onBeat && (hit.hp ?? 3) > 1) {
        hit.hp = (hit.hp ?? 3) - 1;
        this.sound.playArmorCrack();
        this.specialFeedback(`护甲剩 ${hit.hp} 格`);
        this.reboundAfterFirstStrike(true, false);
        return;
      }
      this.rhythmPressure = Math.max(0, this.rhythmPressure - (onBeat ? 0.24 : 0.12));
      this.score += onBeat ? 25 : 10;
      if (onBeat) this.specialFeedback('准拍暴击');
    } else if (this.mode === 'bank') {
      if (tap) {
        this.score += 10;
      } else {
        this.bankMultiplier = 2 ** Math.min(this.smashedThisHold, 42);
        this.pendingBankScore = Math.min(
          Number.MAX_SAFE_INTEGER,
          this.pendingBankScore + 10 * this.bankMultiplier
        );
      }
    } else {
      this.resonanceChain = hit.color === this.resonanceColor ? this.resonanceChain + 1 : 1;
      this.resonanceColor = hit.color ?? null;
      this.score += 10 * 2 ** (this.resonanceChain - 1);
    }

    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo, this.resonanceChain);
    this.smashedThisHold += 1;
    this.breakSpecialLayer(slab);
    this.sound.playSmash(this.combo, false);
    this.applyComboImpact();
    if (this.loadout.orb === 'naiwa') void this.sound.playNaiwaLaugh();

    if (this.resonanceChain === 5) {
      this.resonanceChain = 0;
      this.resonanceColor = null;
      for (let i = 0; i < 6; i++) {
        this.breakSpecialLayer(this.slabs[this.activeIndex]);
        this.score += 10;
      }
      this.addScreenShake(9, 0.18);
      this.sound.playRhythmBeat(0, true, true);
      this.platform.vibrate('burst');
      this.specialFeedback('共振爆破 · 炸穿 6 层');
    } else {
      this.platform.vibrate('medium');
    }
    this.reboundAfterFirstStrike(tap, this.isHolding && this.isInShortPressWindow());
    this.emitHud(true);
  }

  private hitAdvancedSlab(slab: Slab, hit: SlabSegment, tap: boolean): void {
    const rule = this.rule;
    const corePhase = this.corePhase;
    const precise = this.needleHit?.centered ?? false;
    this.needleHit = null;
    const unsafe = corePhase === 'counter' || (rule === 'reverse' ? hit.type !== 'hazard' : hit.type === 'hazard');
    if (unsafe) {
      this.pendingTapStrike = false;
      this.triggerFatalImpact();
      return;
    }
    if (hit.type === 'armor' && (hit.hp ?? 1) > 1) {
      if (corePhase && this.elapsed < this.nextCoreHitAt) return;
      hit.hp = (hit.hp ?? 1) - (corePhase && this.isHolding ? 2 : 1);
      if (hit.hp > 0) {
        if (corePhase) {
          this.nextCoreHitAt = this.elapsed + 0.105;
          this.orbVy = 0;
        }
        if (!corePhase || tap) {
          this.isHolding = false;
          this.pendingTapStrike = false;
          this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.72;
        }
        this.sound.playArmorCrack();
        this.platform.vibrate('light');
        this.emitHud(true);
        return;
      }
    }

    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.smashedThisHold += 1;
    const count = corePhase ? BOSS_THICKNESS : precise ? 3 : 1;
    for (let layer = 0; layer < count; layer++) this.breakSpecialLayer(this.slabs[this.activeIndex]);
    const hotStrike = this.mode === 'heat' && this.temperature >= HEAT_BONUS_THRESHOLD;
    this.score += corePhase ? 150 : precise ? 30 : hit.type === 'star' ? 40 : hotStrike ? 10 * HEAT_BONUS_MULTIPLIER : 10;
    const repelledCollapse = this.mode === 'collapse' && !tap && this.smashedThisHold % COLLAPSE_REPEL_CHAIN === 0;
    if (this.mode === 'collapse') {
      this.collapseFront = Math.max(this.collapseFront - (repelledCollapse ? 1 : 0), this.depth - COLLAPSE_MAX_LEAD);
      if (repelledCollapse) this.score += 20;
    }
    this.applyComboImpact();
    if (this.loadout.orb === 'naiwa') void this.sound.playNaiwaLaugh();
    this.platform.vibrate(corePhase || precise ? 'burst' : 'medium');

    if (tap && this.mode === 'sonar') {
      this.revealSonar(slab.index);
    } else if (corePhase) {
      this.coresDefeated += 1;
      this.slowMoTimer = 0.7;
      this.microFreezeTimer = 0.085;
      this.store.recordCoreDefeat();
      this.specialFeedback('核心击破 · +15 碎晶');
      this.callbacks.onToast?.('小龙：这下真把核心砸穿了！');
      this.sound.playStageClear();
    } else if (precise) {
      this.needlePerfects += 1;
      this.specialFeedback('贯通 · +2 层');
      this.sound.playStarHit();
    } else if (hit.type === 'star') {
      this.starCount += 1;
      this.sound.playStarHit();
    } else if (hotStrike) {
      this.specialFeedback(`高温 ×${HEAT_BONUS_MULTIPLIER}`);
      this.sound.playSmash(this.combo + 3, true);
    } else if (repelledCollapse) {
      this.specialFeedback('震退塌方 · +20 分');
      this.sound.playStarHit();
    } else {
      this.sound.playSmash(this.combo, false);
    }

    if (this.mode === 'distortion' && rule !== this.rule) {
      this.specialFeedback(DISTORTION_LABELS[this.rule]);
      this.endHold({ cancelled: true });
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE;
    } else {
      if (rule === 'gravity') this.globalDir *= -1;
      this.reboundAfterFirstStrike(tap, this.isHolding && this.isInShortPressWindow());
    }
    if (this.mode === 'community' && this.sharedTower.dug === SHARED_TOWER_DEPTH) {
      this.finishRunAsGameOver();
    }
    if (this.mode === 'heat') {
      this.temperature = Math.min(1, this.temperature + 0.075);
      if (this.temperature === 1) this.triggerOverheat();
    }
    this.emitHud(true);
  }

  private triggerOverheat(): void {
    this.coolingLock = HEAT_LOCK_SECONDS;
    this.endHold({ cancelled: true });
    this.combo = 0;
    this.smashedThisHold = 0;
    this.pendingTapStrike = false;
    this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.9;
    this.sound.playPenalty();
    this.platform.vibrate('medium');
    this.specialFeedback('过热 · 强制散热');
    this.emitHud(true);
  }

  private finishCollapseIfCaught(): boolean {
    if (this.collapseFront < this.depth) return false;
    this.collapseFront = this.depth;
    this.orbAlive = false;
    this.fatalImpact = true;
    this.sound.playDeath();
    this.platform.vibrate('heavy');
    this.finishRunAsGameOver();
    return true;
  }

  private revealSonar(index: number): void {
    this.sonarOrigin = index;
    this.sonarUntil = this.elapsed + SONAR_REVEAL_TIME;
    this.spawnRipple(index * PHYSICS.SLAB_PITCH, this.getTowerW() * 0.95, 2, 'star');
    this.sound.playSonar();
  }

  private advanceDepth(): void {
    const previousDigits = Math.max(3, String(this.depth).length);
    this.depth += 1;
    if (String(this.depth).length > previousDigits) this.depthMilestoneAt = this.elapsed;
  }

  private breakSpecialLayer(slab: Slab): void {
    this.advanceDepth();
    this.bestDepth = Math.max(this.bestDepth, this.depth);
    this.activeIndex += 1;
    this.ensureSlabsAhead();
    this.lastBreachAt = this.elapsed;
    if (this.slabs[this.activeIndex]?.core === 'head') {
      this.coreStartedAt = this.elapsed;
      this.nextCoreHitAt = this.elapsed;
      this.specialFeedback('核心现身');
    }
    if (this.mode === 'community') {
      const previous = this.sharedTower.dug;
      this.sharedTower = this.store.recordSharedTowerBreak();
      if (this.sharedTower.dug > previous && this.sharedTower.dug % INSCRIPTION_INTERVAL === 0) {
        this.specialFeedback(`${this.sharedTower.dug.toLocaleString('zh-CN')} 层 · 已刻碑`);
        if (this.sharedTower.dug % THEME_MILESTONE === 0) this.callbacks.onToast?.('赛季配色已解锁，前往主题查看');
      }
    }
    this.spawnSlabShards(slab, false);
    this.spawnRipple(slab.index * PHYSICS.SLAB_PITCH, 64, 2, 'smash');
  }

  private updateRhythm(dt: number): void {
    const previous = Math.floor(this.rhythmTime);
    const duration = beatLength(this.runSeed, previous);
    const untilBeat = (previous + 1 - this.rhythmTime) * duration;
    this.rhythmTime = dt >= untilBeat
      ? previous + 1 + (dt - untilBeat) / beatLength(this.runSeed, previous + 1)
      : this.rhythmTime + dt / duration;
    const beat = Math.floor(this.rhythmTime);
    const phraseIndex = Math.floor(beat / PHRASE_BEATS);
    const beatInPhrase = beat % PHRASE_BEATS;
    if (this.nextBeatSound <= beat) {
      const phrase = getRhythmPhrase(this.runSeed, phraseIndex);
      this.sound.playRhythmBeat(0, phrase.accent.includes(beatInPhrase));
      this.nextBeatSound = beat + 1;
    }
    if (beat > this.lastRotatedBeat) {
      const refresh = Math.floor(this.lastRotatedBeat / PHRASE_BEATS) !== phraseIndex;
      this.lastRotatedBeat = beat;
      const { turn, lane } = getRhythmPhrase(this.runSeed, phraseIndex);
      for (let i = this.activeIndex; i < Math.min(this.slabs.length, this.activeIndex + 30); i++) {
        const slab = this.slabs[i];
        if (refresh) {
          const armor = slab.segments.find(part => part.type === 'armor');
          const edge = TWO_PI * Math.min(.91, lane + Math.sin(i * 1.51 + phraseIndex) * .07);
          slab.segments = [{ start: 0, end: edge, type: 'armor', hp: armor?.hp ?? 3 },
            { start: edge, end: TWO_PI, type: 'hazard' }];
        }
        slab.angle = normalizeAngle(-(slab.segments[0]?.end ?? TWO_PI) * .5 + turn * (Math.sin(beatInPhrase * .97 + i * .38) * .78));
      }
    }
    const checkedBeat = (this.rhythmTime % 1) * beatLength(this.runSeed, beat) >= .21 ? beat : beat - 1;
    if (checkedBeat > this.lastCheckedBeat) {
      this.lastCheckedBeat = checkedBeat;
      if (this.lastScoredBeat < checkedBeat) this.rhythmPressure = Math.min(1, this.rhythmPressure + .065);
    }
  }

  private openShieldPickup(slab: Slab): void {
    const pickup = slab.shieldPickup;
    slab.shieldPickup = undefined;
    slab.pickupBand = undefined;
    const full = this.shieldCharges >= MAX_SHIELD_CHARGES;
    if (pickup === 'timed') this.timedShieldRemaining = TIMED_SHIELD_SECONDS;
    else if (!full) this.shieldCharges += 1;
    this.inputLockedUntilRelease = this.isHolding;
    this.isHolding = false;
    this.pendingTapStrike = false;
    this.critStrike = null;
    this.orbY = slab.index * PHYSICS.SLAB_PITCH - PHYSICS.ORB_RADIUS;
    this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.64;
    this.combo = 0;
    this.smashedThisHold = 0;
    this.sound.playShieldDeflect();
    this.platform.vibrate('medium');
    this.spawnRipple(this.orbY + PHYSICS.ORB_RADIUS, 64, 2.4, 'shield');
    this.specialFeedback(pickup === 'timed' ? '限时盾 5 秒 · 再砸' : full ? '护盾已满 · 再砸' : '护盾 +1 · 再砸');
    this.emitHud(true);
  }

  private consumeShieldCharge(): boolean {
    if (this.timedShieldRemaining > 0) this.timedShieldRemaining = 0;
    else if (this.shieldCharges > 0) this.shieldCharges -= 1;
    else return false;
    this.shieldSaves += 1;
    this.shieldDeflectedAt = this.elapsed;
    return true;
  }

  private triggerFatalImpact(slab = this.slabs[this.activeIndex]): void {
    const wasHolding = this.isHolding;
    if (this.sandbox && !this.shieldCharges && !this.timedShieldRemaining && this.mode !== 'blitz' && this.mode !== 'collapse') {
      this.finishRunAsGameOver();
      return;
    }

    // 教学第 2 步误触斜纹：弹起提示松手
    if (this.tutorialStep !== 'OFF' && this.shieldCharges === 0 && this.timedShieldRemaining === 0) {
      this.isHolding = false;
      this.inputLockedUntilRelease = wasHolding;
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE;
      this.sound.playPenalty();
      this.platform.vibrate('medium');
      this.spawnFloatText('撞到斜纹，松手再等开口', this.vw * 0.5, this.getSurfaceY() - 48, true);
      this.emitHud(true);
      return;
    }

    if (this.consumeShieldCharge()) {
      this.isHolding = false;
      this.inputLockedUntilRelease = wasHolding;
      this.invulnTimer = this.hasPerk('aegis_loop') ? 1.95 : 1.25;
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 1.08;
      this.sound.playShieldDeflect();
      this.platform.vibrate('medium');
      this.addScreenShake(8, 0.18);
      this.spawnRipple(this.orbY + PHYSICS.ORB_RADIUS, 78, 2.5, 'shield');
      if (this.hasPerk('shockwave_core')) {
        this.shatterExtraLayers(2);
        this.spawnFloatText('护盾震荡 · 碎 2 层', this.vw * 0.5, this.getSurfaceY() - 52, true);
      } else {
        this.spawnFloatText('护盾偏折', this.vw * 0.5, this.getSurfaceY() - 52, true);
      }
      this.emitHud(true);
      return;
    }

    // 绝境反击：本局首次撞上斜纹免死弹起并反手开启 1.2s 狂热穿透
    if (this.hasPerk('last_stand') && !this.lastStandUsed) {
      this.lastStandUsed = true;
      this.shieldSaves += 1;
      this.isHolding = false;
      this.inputLockedUntilRelease = wasHolding;
      this.invulnTimer = 0.7;
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.92;
      this.isOverdrive = true;
      this.overdriveTimer = 1.2;
      this.overdriveDuration = 1.2;
      this.overdriveLayerLimit = 10;
      this.overdriveLayersRemaining = this.overdriveLayerLimit;
      this.overdriveCharge = 1;
      this.overdriveCount += 1;
      this.callbacks.onOverdriveChange(true);
      this.sound.playShieldDeflect();
      this.sound.playOverdriveStart();
      this.platform.vibrate('burst');
      this.addScreenShake(10, 0.24);
      this.spawnRipple(this.orbY + PHYSICS.ORB_RADIUS, this.getTowerW() * 0.9, 3.2, 'overdrive');
      if (this.hasPerk('shockwave_core')) {
        this.shatterExtraLayers(2);
      }
      this.spawnFloatText('绝境反击 · 狂热开启', this.vw * 0.5, this.getSurfaceY() - 56, true);
      this.emitHud(true);
      return;
    }

    if (this.trialRule === 'bank') {
      this.settleBankScore(false);
      this.combo = 0;
      this.isHolding = false;
      this.pendingTapStrike = false;
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE;
      this.sound.playPenalty();
      this.emitHud(true);
      return;
    }

    if (this.mode === 'blitz' || this.mode === 'collapse') {
      if (this.mode === 'collapse') {
        this.collapseHits++;
        const penalty = COLLAPSE_HIT_ADVANCE + Math.min(1.4, this.depth / 44);
        this.collapseFront += penalty;
        if (this.collapseHits <= 2) {
          this.collapseFront = Math.min(this.collapseFront, this.depth - 1.2);
          this.collapseGrace = PHYSICS.BLITZ_STUN_SEC + .6;
        } else if (this.finishCollapseIfCaught()) return;
      }
      this.impactStun = PHYSICS.BLITZ_STUN_SEC;
      this.combo = 0;
      this.siphonComboAwarded = false;
      this.overdriveCharge = 0;
      this.isHolding = false;
      this.inputLockedUntilRelease = wasHolding;
      this.pendingTapStrike = false;
      this.orbVy = -PHYSICS.BOUNCE_IMPULSE;
      this.sound.playPenalty();
      this.platform.vibrate('medium');
      this.addScreenShake(9, 0.2);
      const feedback = this.mode === 'collapse' ? this.collapseHits <= 2 ? '塌方逼近 · 还有补救时间' : '塌方加速逼近' : '眩晕 0.8 秒';
      this.spawnFloatText(feedback, this.vw * 0.5, this.getSurfaceY() - 44, true);
      this.emitHud(true);
      return;
    }

    this.fatalImpact = true;
    const local = normalizeAngle(this.orbAngle - slab.angle);
    const safe = getEffectiveSegments(this.impactSlab(slab), this.elapsed).filter((segment) => segment.type !== 'hazard' && segment.type !== 'spikes');
    const gap = Math.min(...safe.flatMap(({ start, end }) => [start, end]).map((angle) =>
      Math.abs(Math.atan2(Math.sin(angle - local), Math.cos(angle - local)))));
    if (gap < Math.PI / 18 && Math.abs(slab.currentVel) > 0.01) {
      this.fatalNearMiss = Math.max(0.01, gap / Math.abs(slab.currentVel));
    }
    this.sound.playDeath();
    this.platform.vibrate('heavy');
    if (this.isTutorialRun || this.geniusTraining || !this.store.shouldPromptForRevive(this.mode, this.depth, this.reviveUsed)) {
      this.orbAlive = false;
      this.finishRunAsGameOver();
      return;
    }

    this.phase = 'HITSTOP';
    this.hitstopTimer = PHYSICS.HITSTOP_DURATION;
    this.isHolding = false;
    this.inputLockedUntilRelease = wasHolding;
    this.callbacks.onOverdriveChange(false);
    this.sound.stopOverdriveDrone();
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.emitHud(true);
  }

  private finishRunAsGameOver(): void {
    if (this.geniusTraining) {
      const drill = this.geniusDrill;
      this.startGeniusTraining();
      this.geniusDrill = drill;
      this.activeIndex = drill * GENIUS_DRILL_LAYERS;
      this.depth = this.activeIndex;
      this.camY = this.activeIndex * PHYSICS.SLAB_PITCH;
      this.orbY = this.camY - 54;
      this.emitHud(true);
      return;
    }
    if (this.sandbox) {
      this.clearTowerEvent();
      this.phase = 'GAMEOVER';
      this.isHolding = false;
      this.pendingTapStrike = false;
      this.isOverdrive = false;
      this.sound.stopOverdriveDrone();
      this.emitHud(true);
      return;
    }
    this.clearTowerEvent();
    this.phase = 'GAMEOVER';
    this.settleBankScore(false);
    this.isHolding = false;
    this.pendingTapStrike = false;
    this.inputLockedUntilRelease = false;
    this.isOverdrive = false;
    this.callbacks.onOverdriveChange(false);
    this.sound.stopOverdriveDrone();
    const blitzTrace = this.mode === 'blitz'
      ? Array.from({ length: BLITZ_TRACE_LENGTH }, (_, second) => this.blitzTrace[second] ?? this.depth)
      : undefined;

    const summary = this.store.recordCompletedRun({
      mode: this.mode,
      stageNumber: this.stageNumber,
      stageTarget: this.stageTarget,
      stageCleared: false,
      difficulty: this.difficulty,
      dailyDate: this.dailyDate,
      blitzTrace,
      failed: this.fatalImpact,
      assisted: this.assisted,
      nearMissSeconds: this.fatalNearMiss,
      runSeed: this.runSeed,
      depth: this.depth,
      score: this.score,
      maxCombo: this.maxCombo,
      nearMissCount: this.nearMissCount,
      overdriveCount: this.overdriveCount,
      starCount: this.starCount,
      critCount: this.critCount,
      shieldSaves: this.shieldSaves,
      gateCount: this.gateCount,
      gearCount: this.gearCount,
      perkCount: this.activePerks.length,
      prevBest: this.prevBestAtRunStart,
      reviveUsed: this.reviveUsed,
      isTutorialRun: this.isTutorialRun,
      genius: this.geniusRun,
      gameplay: this.getGameplayMetadata(),
    });

    this.emitHud(true);
    this.callbacks.onRunFinished(summary);
  }

  private getGameplayMetadata() {
    return {
      ruleset: GAMEPLAY_RULESET,
      intensity: this.geniusRun ? 'genius' as const : 'standard' as const,
      durationSeconds: Math.round(this.runSeconds * 1000) / 1000,
      revived: this.reviveUsed,
    };
  }

  private update(dt: number): void {
    if (this.phase === 'PLAYING') this.tickTimedGate(dt);
    if (this.phase === 'PLAYING' && this.hasStartedAction) this.runSeconds += dt;
    if (this.phase === 'PLAYING' && this.hasStartedAction && this.mode === 'blitz') {
      this.blitzElapsed += dt;
      this.blitzTimeLeft = Math.max(0, this.blitzTimeLeft - dt);
      if (!this.blitzTimeLeft) {
        this.finishRunAsGameOver();
        return;
      }
      this.emitHud();
    }
    this.updateMechanic(dt);
    const liveTimers = this.invulnTimer > 0 || this.slowMoTimer > 0 || this.impactStun > 0 ||
      this.coolingLock > 0 || this.overdriveCooldown > 0 || this.collapseGrace > 0;
    if (liveTimers) this.emitHud();
    this.sleepyDelay = Math.max(0, this.sleepyDelay - dt);
    this.tickTimedTowerEvent(dt);
    this.updateEventProgress();
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime <= 0) this.shakeMag = 0;
    }
    if (this.depthPulse > 0) {
      this.depthPulse = Math.max(0, this.depthPulse - dt * 7.5);
    }
    if (this.impactFlash > 0) {
      this.impactFlash = Math.max(0, this.impactFlash - dt * 11.5);
    }
    if (this.nearMissFlash > 0) {
      this.nearMissFlash = Math.max(0, this.nearMissFlash - dt * 4.5);
    }
    if (this.nearMissCooldown > 0) {
      this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
    }
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      this.slowMoAge = this.slowMoTimer > 0 ? this.slowMoAge + dt : 0;
      if (this.slowMoTimer === 0) this.emitHud(true);
    }
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.invulnTimer === 0) this.emitHud(true);
    }
    if (this.timedShieldRemaining > 0) {
      this.timedShieldRemaining = Math.max(0, this.timedShieldRemaining - dt);
      this.emitHud(this.timedShieldRemaining === 0);
    }
    if (this.overdriveCooldown > 0) {
      this.overdriveCooldown = Math.max(0, this.overdriveCooldown - dt);
      if (this.overdriveCooldown === 0) this.emitHud(true);
    }
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
      if (this.waveBannerTimer <= 0) {
        this.waveBanner = null;
        this.emitHud(true);
      }
    }

    // 爽感极短顿帧（穿针引线 / 高点重砸）
    if (this.microFreezeTimer > 0) {
      const frozen = Math.min(dt, this.microFreezeTimer);
      this.microFreezeTimer -= frozen;
      dt -= frozen;
      if (dt <= 0) return;
    }

    // 致命撞击卡肉顿帧
    if (this.phase === 'HITSTOP') {
      this.hitstopTimer -= dt;
      this.elapsed += dt * 0.15;
      for (let index = this.activeIndex + 1; index < Math.min(this.slabs.length, this.activeIndex + 18); index++) {
        const slab = this.slabs[index];
        slab.angle = normalizeAngle(slab.angle + slab.currentVel * dt * 0.15);
      }
      if (this.hitstopTimer <= 0) {
        this.phase = 'REVIVE_OFFER';
        this.emitHud(true);
        this.callbacks.onReviveOffer();
      }
      return;
    }

    // 场景特效与坠落共用慢动作倍率，HUD 继续按真实秒数倒计时。
    const visualDt = this.activeMechanics.has('slow') ? dt * .38 : dt;
    // 粒子、波纹、浮字更新
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const p = this.shards[i];
      p.life += visualDt;
      if (p.life >= p.maxLife) {
        this.shards.splice(i, 1);
        continue;
      }
      p.vy += 1280 * visualDt;
      p.x += p.vx * visualDt;
      p.y += p.vy * visualDt;
      p.angle += p.vAngle * visualDt;
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.life += visualDt;
      if (rp.life >= rp.maxLife) {
        this.ripples.splice(i, 1);
        continue;
      }
      rp.r += (rp.maxR - rp.r) * (1 - Math.exp(-12 * visualDt));
    }

    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.life += visualDt;
      if (ft.life >= ft.maxLife) {
        this.floatTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-2.8 * dt);
    }

    if (this.tutorialStep === 'PERFORMANCE') return;

    if (this.phase !== 'PLAYING') return;

    if (this.tutorialStep === 'RELEASE_DODGE') {
      this.tutorialReleaseTime = Math.max(0, this.tutorialReleaseTime - dt);
      if (this.tutorialGate === 'turning') {
        const gate = this.slabs[this.activeIndex];
        gate.angle = Math.min(TUTORIAL_GATE_OPEN_ANGLE, gate.angle + dt * 3.4);
        if (gate.angle === TUTORIAL_GATE_OPEN_ANGLE) {
          this.tutorialGate = 'safe';
          this.emitHud(true);
        }
      }
    }

    if (this.hasStartedAction && this.mode === 'bank') {
      this.bankTime = Math.max(0, this.bankTime - dt);
      if (this.bankTime <= 0) {
        this.finishRunAsGameOver();
        return;
      }
    } else if (this.hasStartedAction && this.mode === 'rhythm') {
      this.updateRhythm(dt);
      if (this.rhythmPressure >= 1) {
        this.finishRunAsGameOver();
        return;
      }
    }
    if (this.hasStartedAction && isSpecialMode(this.mode)) this.emitHud();

    if (this.mode === 'heat' && this.hasStartedAction) {
      if (this.coolingLock > 0) {
        this.coolingLock = Math.max(0, this.coolingLock - dt);
      }
      this.temperature = Math.max(0, Math.min(1, this.temperature + dt * (this.isHolding ? 0.28 : -0.48)));
      if (this.temperature === 1) this.triggerOverheat();
    }
    if (this.mode === 'collapse' && this.hasStartedAction) {
      this.collapseGrace = Math.max(0, this.collapseGrace - dt);
      if (this.collapseGrace === 0) this.collapseFront += dt * (1.05 + Math.min(3.2, this.depth / 24));
      if (this.finishCollapseIfCaught()) return;
    }

    // 旋转所有可见层（受子弹时间与全塔转向齿轮控制）
    const awaitingInput = (this.mode === 'daily' || this.mode === 'collapse') && !this.hasStartedAction;
    const simulationScale = this.activeMechanics.has('slow') ? .38 : 1;
    if (!awaitingInput) this.elapsed += dt * simulationScale;
    if (this.rule === 'release' && this.isHolding) return;
    if (this.mode === 'freeze' && this.hasStartedAction && this.timeRate < 1 && this.elapsed >= this.nextHeartbeatAt) {
      this.nextHeartbeatAt = this.elapsed + 1.2;
      this.sound.playRhythmBeat(0, true, true);
    }
    const worldDt = dt * simulationScale * (this.mode === 'freeze' ? this.timeRate : 1) * (this.mode === 'core' && this.slowMoTimer > 0 ? 0.55 : 1);
    const event = this.towerEvent?.id;
    const rotationDt = worldDt * (this.trialRule === 'freeze' ? this.timeRate : 1) * (event === 'sleepy' ? 0.7 : 1);
    const slowFactor = this.slowMoTimer > 0 ? PHYSICS.SLOWMO_FACTOR : 1;
    const surging = this.activeMechanics.has('surge');
    const stasis = this.activeMechanics.has('stasis');
    const geniusClimb = this.geniusRun && !this.geniusTraining ? Math.min(.18, Math.max(0, this.depth - 12) * .0018) : 0;
    const speedScale = slowFactor * this.dailyRotationScale * (this.sandbox?.rotation ?? 1) * (surging ? 1.7 : 1) * (1 + geniusClimb);
    const direction = this.globalDir * (surging ? -1 : 1);
    const rotEnd = awaitingInput ? this.activeIndex : Math.min(this.slabs.length, this.activeIndex + 30);
    for (let i = this.activeIndex; i < rotEnd; i++) {
      const slab = this.slabs[i];
      const frozen = stasis || event === 'silence' && this.depth + i - this.activeIndex < (this.towerEvent?.endDepth ?? 0);
      slab.currentVel = frozen ? 0 : computeSlabVelocity(slab, this.elapsed, speedScale, direction);
      slab.angle = normalizeAngle(slab.angle + slab.currentVel * rotationDt);
    }

    if (event === 'dayoff') return;
    if (this.impactStun > 0) {
      this.impactStun = Math.max(0, this.impactStun - dt);
      const progress = 1 - this.impactStun / PHYSICS.BLITZ_STUN_SEC;
      if (this.impactStun === 0) this.emitHud(true);
      this.orbY = this.activeIndex * PHYSICS.SLAB_PITCH - PHYSICS.ORB_RADIUS -
        Math.sin(progress * Math.PI) * PHYSICS.SLAB_PITCH * 2;
      this.orbVy = 0;
      return;
    }

    // 狂热倒计时与强制安全起跳 + 冷却期（彻底杜绝一直按住无限狂热！）
    if (this.isOverdrive) {
      this.overdriveTimer -= dt;
      if (this.overdriveTimer <= 0) this.endOverdrive();
      else this.emitHud();
    } else if (!this.isHolding && this.overdriveCharge > 0 && this.tutorialStep !== 'FEVER') {
      this.overdriveCharge = Math.max(0, this.overdriveCharge - dt * 0.72);
    }
    if (this.slowMoTimer > 0) {
      this.emitHud();
    }

    // 弹性形变恢复
    const recover = 1 - Math.exp(-18 * dt);
    this.orbScaleX += (1 - this.orbScaleX) * recover;
    this.orbScaleY += (1 - this.orbScaleY) * recover;

    this.orbTrail.push(this.orbY);
    if (this.orbTrail.length > 6) {
      this.orbTrail.shift();
    }

    const isStriking = this.isStrikeActive();
    if (isStriking && this.isHolding && !this.pendingTapStrike && this.holdHapticPending && !this.isInShortPressWindow()) {
      this.holdHapticPending = false;
      this.platform.vibrate('light');
    }
    if (isStriking && this.critStrike === 'waitingForHold') {
      this.critStrike = null;
      this.cleaveAfterCrit(this.towerDifficulty.edgeForgiveness);
      if (this.phase !== 'PLAYING' || !this.isStrikeActive() || this.towerEvent?.id !== event) return;
    }

    if (isStriking && !this.isOverdrive && this.critStrike !== 'spring' &&
      this.echoShadow?.index !== this.activeIndex && this.activeMechanics.has('blink')) this.blinkToNearbyLayer();
    else if (!isStriking) this.blinkLanding = -1;
    const activeSlab = this.slabs[this.activeIndex];
    const surfaceWorldY = activeSlab.index * PHYSICS.SLAB_PITCH;
    let onPerkSlab = this.isPerkSlab(activeSlab);

    if (onPerkSlab) {
      this.ensurePerkChoicesAssigned();
      this.emitHud();
    }

    if (this.peakDropWindow > 0) {
      this.peakDropWindow = Math.max(0, this.peakDropWindow - dt);
      if (this.springFlight === 'ready' && this.peakDropWindow === 0) {
        this.springFlight = undefined;
        this.emitHud(true);
      }
    }

    if (isStriking) {
      const wasTapStrike = this.pendingTapStrike && (!this.isHolding || this.mode === 'needle');
      const distAbove = surfaceWorldY - (this.orbY + PHYSICS.ORB_RADIUS);
      const isSpringDive = this.critStrike === 'spring';
      const isCritDive = isSpringDive || this.critStrike === 'armed';

      // 关键手感修复：首击下砸（smashedThisHold === 0）全程保持高速 DIVE_SPEED 直贯板面，绝不提前减速发钝！
      // 连续长按穿透时引入「连破加速流」，连击越高穿透越干脆利落！
      const flowCap = this.hasPerk('flow_surge') ? 465 : 358;
      const flowSlope = this.hasPerk('flow_surge') ? 8.5 : 6.5;
      const flowSmashSpeed = Math.min(flowCap, PHYSICS.SMASH_SPEED + this.combo * flowSlope);
      const targetVy =
        this.smashedThisHold === 0 || distAbove > PHYSICS.SLAB_PITCH * 0.9
          ? PHYSICS.DIVE_SPEED
          : this.isOverdrive
          ? PHYSICS.OVERDRIVE_SPEED
          : flowSmashSpeed;

      this.orbVy = (wasTapStrike ? TAP_DIVE_SPEED : targetVy) * (this.rule === 'gravity' || event === 'gravity' ? 2 : 1);
      this.orbY += this.orbVy * worldDt;

      if (this.orbY + PHYSICS.ORB_RADIUS >= surfaceWorldY) {
        if (onPerkSlab && this.deferChoice(activeSlab)) onPerkSlab = false;
        const waitingForHold = this.isHolding && this.isInShortPressWindow();
        const hitSeg = this.needleHit?.segment ?? resolveImpactSegment(
          this.impactSlab(activeSlab),
          this.elapsed,
          isSpecialMode(this.mode) ? 0 : this.tutorialStep !== 'OFF' ? 0.05 : this.towerDifficulty.edgeForgiveness, this.orbAngle
        );

        if (activeSlab.shieldPickup && (!activeSlab.pickupBand || hitSeg.mechanic)) {
          this.openShieldPickup(activeSlab);
          return;
        }

        if (this.gateRemaining === 0) {
          this.orbY = surfaceWorldY - PHYSICS.ORB_RADIUS;
          if (!this.consumeShieldCharge()) {
            this.fatalImpact = true;
            this.orbAlive = false;
            this.sound.playDeath();
            this.platform.vibrate('heavy');
            this.finishRunAsGameOver();
            return;
          }
          this.sound.playShieldDeflect();
          this.platform.vibrate('burst');
          this.spawnRipple(surfaceWorldY, 78, 2.5, 'shield');
          this.specialFeedback('护盾强穿');
          this.smashActiveSlab(activeSlab, 'safe', false, wasTapStrike);
          this.reboundAfterFirstStrike(wasTapStrike, waitingForHold);
          return;
        }

        if (this.gateRemaining === undefined && (event === 'domino' || event === 'autopilot' ||
          (event === 'wall' && !onPerkSlab && this.isHolding))) {
          this.orbY = surfaceWorldY - PHYSICS.ORB_RADIUS;
          if (event !== 'autopilot') {
            this.finishTowerEvent(true);
            this.shatterExtraLayers(event === 'wall' ? 6 : TOWER_EVENTS.domino.layers, true);
            this.sound.playStarHit();
            this.platform.vibrate('burst');
            if (this.tutorialStep === 'TOWER_EVENT') {
              this.tutorialStep = 'EVENT_COMPLETE';
              this.orbY = this.activeIndex * PHYSICS.SLAB_PITCH - PHYSICS.ORB_RADIUS - 36;
              this.combo = 0;
              this.smashedThisHold = 0;
              this.emitHud(true);
            }
          }
          this.pendingTapStrike = false;
          if (wasTapStrike) this.orbVy = -PHYSICS.BOUNCE_IMPULSE;
          this.camY += (this.activeIndex * PHYSICS.SLAB_PITCH - this.camY) * (1 - Math.exp(-26 * dt));
          return;
        }

        // 无尽模式三等分「强化层」：支持自动无感直穿领取 / 手动长按 0.22s 刺破 1/2/3 分区，全程绝不暂停游戏！
        if (onPerkSlab && hitSeg.type !== 'safe') {
          this.orbY = surfaceWorldY - PHYSICS.ORB_RADIUS;
          const slotIdx =
            hitSeg.type === 'perk_1' ? 0 : hitSeg.type === 'perk_2' ? 1 : 2;

          // 自动领取模式：彻底不打断进程！零弹起、零蓄力、零断连，一气呵成直接砸穿并自动领取当前命中分区强化
          if (this.perkClaimMode === 'auto' && this.tutorialStep === 'OFF') {
            this.perkChargeProgress = 0;
            this.perkChargingSlot = -1;
            this.peakDropWindow = 0;
            this.critStrike = null;
            this.activatePerkFromSlab(activeSlab, slotIdx, true);
            this.smashActiveSlab(activeSlab, hitSeg.type, isCritDive);
            this.reboundAfterFirstStrike(wasTapStrike, waitingForHold);
            return;
          }

          // 手动自选模式：如果从上一层一路按住连砸下来，先轻弹一次防误穿，再长按 0.22s 刺破心仪分区
          if (this.smashedThisHold > 0 || wasTapStrike) {
            const wasHolding = this.isHolding;
            this.isHolding = false;
            this.pendingTapStrike = false;
            this.critStrike = null;
            this.inputLockedUntilRelease = wasHolding && this.smashedThisHold > 0;
            this.perkChargeProgress = 0;
            this.perkChargingSlot = -1;
            this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.86;
            this.orbScaleX = 1.24;
            this.orbScaleY = 0.78;
            this.playBounceSound();
            this.platform.vibrate('light');
            this.spawnRipple(surfaceWorldY, 46, 1.8, 'bounce');
            this.emitHud(true);
            return;
          }

          if (this.perkChargingSlot !== -1 && this.perkChargingSlot !== slotIdx) {
            this.perkChargeProgress = Math.max(0, this.perkChargeProgress * 0.35);
          }
          this.perkChargingSlot = slotIdx;
          this.perkChargeProgress = Math.min(1, this.perkChargeProgress + dt / 0.22);
          this.orbScaleX = 1.18 + this.perkChargeProgress * 0.14;
          this.orbScaleY = 0.82 - this.perkChargeProgress * 0.12;
          this.addScreenShake(1.6 + this.perkChargeProgress * 2.2, 0.04);
          this.emitHud();

          if (this.perkChargeProgress >= 1) {
            this.perkChargeProgress = 0;
            this.perkChargingSlot = -1;
            this.critStrike = null;
            this.activatePerkFromSlab(activeSlab, slotIdx, false);
            this.smashActiveSlab(activeSlab, hitSeg.type, true);
          }
          return;
        }

        if (isSpecialMode(this.mode)) {
          this.hitSpecialSlab(activeSlab, hitSeg, wasTapStrike);
          return;
        }

        const canPierceAll = isSpringDive || this.isOverdrive || this.invulnTimer > 0;

        if ((hitSeg.type === 'hazard' || hitSeg.type === 'spikes') && !canPierceAll) {
          this.pendingTapStrike = false;
          this.critStrike = null;
          this.orbY = surfaceWorldY - PHYSICS.ORB_RADIUS;
          this.triggerFatalImpact(activeSlab);
          return;
        }

        const armorComboReq = this.hasPerk('armor_breaker') ? 3 : 6;
        if (
          hitSeg.type === 'armor' &&
          event !== 'fragile' &&
          !(event === 'thursday' && hitSeg.hp === 3) &&
          !canPierceAll &&
          !isCritDive &&
          this.combo < armorComboReq &&
          (hitSeg.hp ?? 2) > 1
        ) {
          hitSeg.hp = 1;
          for (const seg of activeSlab.segments) {
            if (seg.type === 'armor') seg.hp = 1;
          }
          const wasHolding = this.isHolding;
          this.orbY = surfaceWorldY - PHYSICS.ORB_RADIUS;
          this.orbVy = -PHYSICS.BOUNCE_IMPULSE * 0.64;
          this.isHolding = false;
          this.pendingTapStrike = false;
          this.inputLockedUntilRelease = wasHolding;
          this.orbScaleX = 1.3;
          this.orbScaleY = 0.7;
          this.sound.playArmorCrack();
          this.platform.vibrate('medium');
          this.addScreenShake(4.8, 0.09);
          this.spawnRipple(surfaceWorldY, 54, 2.2, 'smash');
          this.spawnFloatText('破甲！再砸', this.vw * 0.5 + 48, this.getSurfaceY() - 10, false);
          return;
        }

        this.orbY = surfaceWorldY - PHYSICS.ORB_RADIUS;
        this.peakDropWindow = 0;
        this.critStrike = null;
        const lesson = this.geniusDrill;
        this.smashActiveSlab(activeSlab, hitSeg.type, isCritDive, wasTapStrike, hitSeg.hp, hitSeg.mechanic);

        if (isSpringDive && this.phase === 'PLAYING' && lesson === this.geniusDrill && this.activeIndex === activeSlab.index + 1) {
          const next = this.slabs[this.activeIndex];
          if (next && !next.shieldPickup && !next.supplyPerk && !next.core && !next.mechanic && !this.isPerkSlab(next)) {
            const extra = resolveImpactSegment(this.impactSlab(next), this.elapsed, 0, this.orbAngle);
            this.orbY = next.index * PHYSICS.SLAB_PITCH - PHYSICS.ORB_RADIUS;
            this.smashActiveSlab(next, extra.type, false, wasTapStrike, extra.hp);
            this.specialFeedback('弹射贯穿 · 2 层');
          }
          if (this.phase === 'PLAYING') {
            this.mechanicRebound(PHYSICS.BOUNCE_IMPULSE * .88);
            this.emitHud(true);
          }
        } else if (isCritDive && this.isHolding && this.phase === 'PLAYING') {
          // 普通高点重砸持续按住才追加贯穿。
          if (waitingForHold) {
            this.critStrike = 'waitingForHold';
          } else {
            this.cleaveAfterCrit(this.towerDifficulty.edgeForgiveness);
          }
        }
        this.reboundAfterFirstStrike(wasTapStrike, waitingForHold);
      }
    } else {
      if (this.perkChargeProgress > 0) {
        this.perkChargeProgress = Math.max(0, this.perkChargeProgress - dt * 5);
        if (this.perkChargeProgress === 0) this.perkChargingSlot = -1;
      }

      const bounceTempo = this.tutorialStep !== 'OFF' || isSpecialMode(this.mode)
        ? 1
        : this.towerDifficulty.gravityMult;
      const prevVy = this.orbVy;
      this.orbVy += this.bounceAcceleration * worldDt;
      this.orbY += this.orbVy * worldDt;
      if (this.springFlight) this.emitHud();

      // 弹跳抵达最高点附近，打开高点重砸节拍窗（顶峰节拍强化可延长至 0.46s）
      if (prevVy < 0 && this.orbVy >= 0) {
        if (this.springFlight === 'rising') {
          this.springFlight = 'ready';
          this.peakDropWindow = SPRING_APEX_WINDOW;
          this.sound.playStarHit();
          this.emitHud(true);
        } else this.peakDropWindow = this.hasPerk('apex_magnet') ? 0.46 : 0.28;
      }

      if (this.orbY + PHYSICS.ORB_RADIUS >= surfaceWorldY) {
        if (!this.isOverdrive && this.invulnTimer <= 0 &&
          resolveImpactSegment(this.impactSlab(activeSlab), this.elapsed, 0, this.orbAngle).type === 'spikes') {
          this.orbY = surfaceWorldY - PHYSICS.ORB_RADIUS;
          this.triggerFatalImpact(activeSlab);
          return;
        }
        this.orbY = surfaceWorldY - PHYSICS.ORB_RADIUS;
        this.orbVy = -PHYSICS.BOUNCE_IMPULSE * Math.sqrt(bounceTempo);
        this.orbScaleX = 1.28;
        this.orbScaleY = 0.74;
        if (this.mode !== 'rhythm') {
          this.playBounceSound();
          this.platform.vibrate('light');
        }
        this.spawnRipple(surfaceWorldY, 44, 1.7, 'bounce');
      }
    }

    const targetCamY = this.activeIndex * PHYSICS.SLAB_PITCH;
    this.camY += (targetCamY - this.camY) * (1 - Math.exp(-26 * dt));
  }

  private render(): void {
    const activeSlab = this.slabs[this.activeIndex];
    const sonarReveal = this.mode === 'sonar' && this.sonarUntil > this.elapsed;
    const target = activeSlab ? resolveImpactSegment(this.impactSlab(activeSlab), this.elapsed, isSpecialMode(this.mode) ? 0 : undefined, this.orbAngle).type : 'safe';
    const gate = this.gateRemaining;
    const surfaceHitType: SegmentType = gate === 0 || this.corePhase === 'counter' || (this.rule === 'reverse' && target !== 'hazard')
      ? 'hazard' : this.rule === 'reverse' ? 'safe' : target;

    const effectiveLoadout: EquippedLoadout = this.softMode
      ? {
          ...this.loadout,
          orb: isSkinAllowedInSoftMode('orb', this.loadout.orb) ? this.loadout.orb : 'classic',
          fx: isSkinAllowedInSoftMode('fx', this.loadout.fx) ? this.loadout.fx : 'blocks',
          tower: isSkinAllowedInSoftMode('tower', this.loadout.tower)
            ? this.loadout.tower
            : 'hatch',
        }
      : this.loadout;

    this.renderer.render(this.ctx, {
      vw: this.vw,
      vh: this.vh,
      mode: this.mode,
      phase: this.phase,
      elapsed: this.elapsed,
      depth: this.depth,
      combo: this.combo,
      stageNumber: this.stageNumber,
      stageTarget: this.stageTarget,
      stageName: this.stageName,
      blitzTimeLeft: this.blitzTimeLeft,
      perkChargeProgress: this.perkChargeProgress,
      prevBestAtRunStart: this.prevBestAtRunStart,
      dailyTarget: this.mode === 'daily' ? DAILY_CLEAR_DEPTH : undefined,
      ghostDepth: this.getBlitzGhostDepth(),
      ghostLabel: this.sharedGhost ? '好友游标' : '个人最佳游标',
      towerEventId: this.towerEvent?.id,
      hazardShift: this.hazardShift,
      echoShadow: this.echoShadow,
      gateProgress: gate === undefined ? undefined : gate / this.gateDuration,
      springFlight: this.springFlight ?? (this.critStrike === 'spring' ? 'diving' : undefined),
      collapseFront: this.mode === 'collapse' ? this.collapseFront : undefined,
      hitstopProgress: this.phase === 'HITSTOP' ? 1 - this.hitstopTimer / PHYSICS.HITSTOP_DURATION : 0,
      compactRendering: this.compactRendering,
      performanceMode: this.performanceMode,
      isHolding: this.isStrikeActive(),
      isOverdrive: this.isOverdrive,
      overdriveCharge: this.overdriveCharge,
      overdriveTimer: this.overdriveTimer,
      overdriveCooldown: this.overdriveCooldown,
      shieldCharges: this.shieldCharges,
      slowMoTimer: this.slowMoTimer,
      slowMoAge: this.slowMoAge,
      invulnTimer: this.invulnTimer,
      peakReady: Math.min(1, this.peakDropWindow / (this.hasPerk('apex_magnet') ? 0.46 : 0.28)),
      nearMissFlash: this.nearMissFlash,
      impactFlash: this.impactFlash,
      lastBreachAt: this.lastBreachAt,
      shieldDeflectedAt: this.shieldDeflectedAt,
      surfaceHitType,
      globalDir: this.globalDir,
      activeIndex: this.activeIndex,
      slabs: this.slabs,
      camY: this.camY,
      orbY: this.orbY,
      orbAngle: this.orbAngle, boardTilt: this.boardTilt, boardFlip: this.boardFlip,
      orbVy: this.orbVy,
      orbScaleX: this.orbScaleX,
      orbScaleY: this.orbScaleY,
      orbAlive: this.orbAlive,
      orbTrail: this.orbTrail,
      shakeTime: this.shakeTime,
      shakeMag: this.shakeMag,
      depthPulse: this.depthPulse,
      depthMilestoneAt: this.depthMilestoneAt,
      bestDepth: this.bestDepth,
      shards: this.shards,
      ripples: this.ripples,
      floatTexts: this.floatTexts,
      loadout: effectiveLoadout,
      towerLength: this.towerLength,
      rhythmRise: this.getRhythmRise(),
      corePhase: this.corePhase,
      hideArmor: this.rule === 'armor',
      fogThrough: this.mode !== 'sonar' ? Infinity : sonarReveal ? this.sonarOrigin + SONAR_REVEAL_LAYERS : this.depth === 0 ? 0 : -1,
      sonarTimeLeft: sonarReveal ? this.sonarUntil - this.elapsed : 0,
      timeRate: this.timeRate,
      towerWidth: this.towerWidth,
      softMode: this.softMode,
    });
  }
}
