import type { CloudGameplaySettings, EquipmentBackend, EquipmentWallet, GameAnnouncement, GameplayRunMetadata } from './services/GameplayContract';
import type { GeniusDrill, MechanicBand, MechanicTile, StatusDuration } from './engine/TowerMechanics';
import type { TowerEventId } from './engine/TowerEvents';

export type SpecialMode =
  | 'bank' | 'resonance' | 'rhythm'
  | 'freeze' | 'needle' | 'distortion' | 'sonar' | 'core' | 'community' | 'heat' | 'collapse';
export type DistortionRule = 'normal' | 'reverse' | 'release' | 'armor' | 'gravity';
export type CorePhase = 'exposed' | 'warning' | 'counter';
export type GameMode = 'daily' | 'endless' | 'blitz' | 'stage' | SpecialMode;
export type ResonanceColor = 'green' | 'blue';

export type SpecialHud =
  | { mode: 'bank'; time: number; pending: number; multiplier: number }
  | { mode: 'resonance'; color: ResonanceColor | null; chain: number; lives: number }
  | { mode: 'rhythm'; beat: number; pressure: number }
  | { mode: 'freeze'; rate: number }
  | { mode: 'needle'; perfects: number }
  | { mode: 'distortion'; rule: DistortionRule; remaining: number }
  | { mode: 'sonar'; remaining: number }
  | { mode: 'core'; hp: number; phase: CorePhase | null; defeated: number }
  | { mode: 'community'; dug: number }
  | { mode: 'heat'; temperature: number; coolingLock: number }
  | { mode: 'collapse'; gap: number; stunned: boolean };

export type GamePhase =
  | 'READY'
  | 'PLAYING'
  | 'PERK_SELECT'
  | 'HITSTOP'
  | 'REVIVE_OFFER'
  | 'STAGE_CLEAR'
  | 'GAMEOVER';

export type TutorialStep = 'OFF' | 'TAP_SMASH' | 'HOLD_SMASH' | 'RELEASE_DODGE' | 'PERK_LAYER' |
  'TOWER_EVENT' | 'EVENT_COMPLETE' | 'SUPPLY' | 'FEVER' | 'PERFORMANCE';
export type TutorialGate = 'release' | 'turning' | 'safe';

export type HapticMode = 'off' | 'normal' | 'strong';

export type SegmentType =
  | 'safe'
  | 'hazard'
  | 'spikes'
  | 'armor'
  | 'star'
  | 'gear'
  | 'gate'
  | 'perk_1'
  | 'perk_2'
  | 'perk_3';

export type RotationMod = 'steady' | 'pulse' | 'pause' | 'oscillate';

export interface SlabSegment {
  start: number;
  end: number;
  type: SegmentType;
  hp?: number;
  color?: ResonanceColor;
  mechanic?: true;
  echo?: true;
}

export interface Slab {
  index: number;
  echoAngle?: number;
  core?: 'head' | 'body';
  angle: number;
  baseSpeed: number;
  currentVel: number;
  modType: RotationMod;
  modPhase: number;
  breatheAmp: number;
  breatheSpeed: number;
  segments: SlabSegment[];
  waveTag?: string;
  perkChoices?: RunPerkDef[];
  supplyPerk?: PerkId;
  pickupBand?: MechanicBand;
  mechanic?: MechanicTile;
  shieldPickup?: import('./engine/ShieldRules').ShieldPickup;
}

export type PerkId =
  | 'heavy_cleave'
  | 'bullet_time'
  | 'edge_dancer'
  | 'armor_breaker'
  | 'aegis_loop'
  | 'overclock'
  | 'greed_multiplier'
  | 'gear_master'
  | 'shockwave_core'
  | 'apex_magnet'
  | 'phantom_step'
  | 'crystal_siphon'
  | 'needle_sniper'
  | 'flow_surge'
  | 'time_bank'
  | 'last_stand';

export interface RunPerkDef {
  id: PerkId;
  name: string;
  desc: string;
  tag: string;
  tier?: 'core' | 'rare';
}

export type OrbSkinId =
  | 'classic'
  | 'hollow'
  | 'diamond'
  | 'crosshair'
  | 'orbit'
  | 'pixel'
  | 'sawblade'
  | 'prism_eye'
  | 'taiji'
  | 'comet'
  | 'hex_core'
  | 'shuriken'
  | 'eclipse'
  | 'radar'
  | 'cube_wire'
  | 'singularity'
  | 'naiwa'
  | 'slime'
  | 'dafeiyu'
  | 'custom_image';

export type FxStyleId =
  | 'blocks'
  | 'shards'
  | 'ink'
  | 'sparks'
  | 'rings'
  | 'glitch'
  | 'confetti'
  | 'cross'
  | 'hex'
  | 'lightning';

export type TowerStyleId =
  | 'hatch'
  | 'grid'
  | 'bars'
  | 'double'
  | 'chevron'
  | 'dots'
  | 'zigzag'
  | 'bricks'
  | 'pulse_wave';

export interface CustomThemeConfig {
  id: string;
  name: string;
  bg: string;
  fg: string;
  hazard: string;
  slab?: string;
  slabAlt?: string;
  hazardBg?: string;
}

export type ThemeSelection = CustomThemeConfig | 'soft' | 'naiwa';

export interface SkinItem<T extends string = string> {
  id: T;
  category: 'orb' | 'fx' | 'tower';
  name: string;
  desc: string;
  price: number;
  unlockHint?: string;
  achievementId?: string;
}

export interface EquippedLoadout {
  orb: OrbSkinId;
  fx: FxStyleId;
  tower: TowerStyleId;
  theme: CustomThemeConfig;
  customOrbImage: string | null;
}

export interface AchievementDef {
  id: string;
  category: 'depth' | 'skill' | 'mode' | 'career';
  title: string;
  desc: string;
  reward: number;
  target: number;
  unit: string;
  badgeIcon: 'layers' | 'zap' | 'flame' | 'shield' | 'star' | 'target' | 'crown' | 'clock';
}

export interface DailyMissionDef {
  id: string;
  title: string;
  type: 'depth' | 'combo' | 'nearMiss' | 'overdrive' | 'runs' | 'stars' | 'blitzDepth';
  target: number;
  reward: number;
}

export interface DailyMissionProgress {
  def: DailyMissionDef;
  progress: number;
  claimed: boolean;
}

export interface StageConfig {
  stage: number;
  name: string;
  targetDepth: number;
  ruleDesc: string;
  reward: number;
  speedMult: number;
  hazardDensity: number;
  armorChance: number;
  starChance: number;
  gearChance: number;
  preferredMod: RotationMod | 'mixed';
  specialRule?: 'freeze' | 'bank';
}

export interface RunRecord {
  gameplay?: GameplayRunMetadata;
  id: string;
  runSeed?: number;
  timestamp: number;
  dailyDate?: string;
  mode: GameMode;
  stageNumber?: number;
  depth: number;
  score: number;
  maxCombo: number;
  nearMissCount: number;
  overdriveCount: number;
  starCount: number;
  critCount: number;
  shieldSaves: number;
  gateCount?: number;
  gearCount?: number;
  perkCount?: number;
  difficulty?: number;
  crystalsEarned: number;
  cleared?: boolean;
  failed?: boolean;
  assisted?: boolean;
}

export interface PlayerStats {
  totalRuns: number;
  coresDefeated: number;
  totalDepth: number;
  lifetimeBestRunDepth?: number;
  totalNearMiss: number;
  totalOverdrives: number;
  totalStars: number;
  totalCrits: number;
  totalShieldSaves: number;
  totalGates: number;
  totalGears: number;
  maxPerksInRun: number;
  bestHardDepth: number;
  bestHellDepth: number;
  beatTutorialGoal: boolean;
  bestTutorialGoalRatio?: number;
  bestCombo: number;
  bestDepthByMode: Record<GameMode, number>;
  dailyBestDate: string;
  dailyBestDepth: number;
  dailyStreak: number;
  dailyThirtyDays?: number;
  lastDailyThirtyDate?: string;
  lastDailyDate: string;
  highestStageCleared: number;
}

export type PerkClaimMode = 'auto' | 'manual';
export type HudBuffLayout = 'merged' | 'split';
export type MenuLayout = 'arcade' | 'classic';

export interface PlayerProfile {
  playerId: string;
  nickname: string;
  avatarImage: string | null;
  crystals: number;
  tutorialDone: boolean;
  geniusEnabled?: boolean;
  geniusUnlocked?: boolean;
  geniusNormalRuns?: number;
  geniusTutorialDone?: boolean;
  geniusTutorialRevision?: number;
  geniusInviteSeen?: boolean;
  normalDifficulty?: number;
  geniusDifficulty?: number;
  tutorialGoalScore: number;
  hapticMode: HapticMode;
  difficulty: number;
  towerLength: number;
  towerWidth: number;
  perkClaimMode: PerkClaimMode;
  hudBuffLayout: HudBuffLayout;
  gameplayKeys: string[];
  towerEventsEnabled: boolean;
  seenTowerEvents: TowerEventId[];
  promptForRevive: boolean;
  performanceMode: boolean;
  menuLayout: MenuLayout;
  softMode: boolean;
  naiwaMode: boolean;
  autoNightTheme: boolean;
  equipped: EquippedLoadout;
  appearanceOverrides: Partial<Pick<EquippedLoadout, 'orb' | 'fx' | 'tower'>>;
  unlockedSkins: string[];
  purchasedThemeIds: string[];
  packCatalogMigrated?: boolean;
  trialCleared: number;
  seenSpecialModes: SpecialMode[];
  specialInvite: { shown: boolean; completedRuns: number };
  leaderboardBests: Record<string, RankedResult>;
  bestBlitzTrace: Record<number, number[]>;
  unlockedAchievements: string[];
  claimedAchievements: string[];
  missionDate: string;
  missions: DailyMissionProgress[];
  stats: PlayerStats;
  recentRuns: RunRecord[];
}

export interface ProgressiveUnlockState {
  stage: 0 | 1 | 2;
  skinsUnlocked: boolean;
  achievementsUnlocked: boolean;
  dailyModeUnlocked: boolean;
  allModesUnlocked: boolean;
  difficultyRulerUnlocked: boolean;
  statsAndLeaderboardUnlocked: boolean;
  nextMilestoneHint: string | null;
}

export interface LeaderboardEntry {
  difficulty?: number;
  rank: number;
  playerId: string;
  nickname: string;
  title: string;
  depth: number;
  score: number;
  maxCombo: number;
  isSelf?: boolean;
}

export interface RankedResult {
  mode: GameMode;
  difficulty: number;
  date: string;
  depth: number;
  score: number;
  maxCombo: number;
}

export interface RunSummary {
  mode: GameMode;
  stageNumber: number;
  stageTarget: number;
  stageCleared: boolean;
  runSeed: number;
  blitzTrace?: number[];
  dailyDate?: string;
  dailyClearRate?: number | null;
  nearMissSeconds?: number;
  depth: number;
  score: number;
  maxCombo: number;
  nearMissCount: number;
  overdriveCount: number;
  starCount: number;
  critCount: number;
  shieldSaves: number;
  gateCount: number;
  gearCount: number;
  perkCount: number;
  prevBest: number;
  isNewBest: boolean;
  difficulty: number;
  scoreMult: number;
  isTutorialRun?: boolean;
  canRevive: boolean;
  reviveCost: number;
  crystalsEarned: number;
  newlyUnlockedAchievements: AchievementDef[];
  newlyUnlockedFeatureLabel?: string;
}

export interface EngineHudSnapshot {
  special?: SpecialHud;
  mode: GameMode;
  phase: GamePhase;
  tutorialStep: TutorialStep;
  tutorialGate?: TutorialGate;
  stageNumber: number;
  stageTarget: number;
  stageName: string;
  depth: number;
  score: number;
  combo: number;
  maxCombo: number;
  bestDepth: number;
  isOverdrive: boolean;
  overdriveCharge: number;
  overdriveTimer: number;
  overdriveDuration: number;
  overdriveLayersRemaining: number;
  overdriveLayerLimit: number;
  overdriveCooldown: number;
  shieldCharges: number;
  timedShieldRemaining: number;
  slowMoTimer: number;
  statuses?: StatusDuration[];
  genius?: boolean;
  geniusDrill?: { id: GeniusDrill; step: number; count: number };
  blitzTimeLeft: number;
  waveBanner: string | null;
  towerEvent?: TowerEventNotice;
  hasStartedAction: boolean;
  isHolding: boolean;
  runSeed: number;
  difficulty: number;
  activePerks: PerkId[];
  pendingPerkChoices: RunPerkDef[];
  activePerkChoices: RunPerkDef[];
  focusedPerkIndex: number;
  perkSlabDistance: number;
  perkChargeProgress: number;
  lastStandReady: boolean;
}

export interface TowerEventNotice {
  id: TowerEventId;
  sequence: number;
  title: string;
  cue: string;
  progress: number;
}

export interface PlatformBridge {
  getStorage(key: string): string | null;
  setStorage(key: string, value: string): void;
  setHapticMode(mode: HapticMode): void;
  getHapticMode(): HapticMode;
  vibrate(style: 'light' | 'medium' | 'heavy' | 'burst'): void;
  copyText(text: string): Promise<boolean>;
  shareText(text: string, options?: { title?: string; url?: string }): Promise<boolean>;
}

export interface BackendAdapter {
  readonly modeLabel: string;
  readonly isRemote: boolean;
  fetchLeaderboard(mode: GameMode, profile: PlayerProfile, difficulty?: number): Promise<LeaderboardEntry[]>;
  fetchDailyClearRate?(date: string, target: number): Promise<number | null>;
  fetchAnnouncements?(signal?: AbortSignal): Promise<GameAnnouncement[]>;
  fetchGameplaySettings?(signal: AbortSignal): Promise<CloudGameplaySettings>;
  fetchEquipmentWallet?(profile: PlayerProfile): Promise<EquipmentWallet>;
  openEquipmentPack?: EquipmentBackend['openEquipmentPack'];
  submitRunScore(run: RunRecord, profile: PlayerProfile): Promise<{ accepted: boolean }>;
  syncProfile(profile: PlayerProfile): Promise<{ syncedAt: number; status: 'local' | 'synced' }>;
}
