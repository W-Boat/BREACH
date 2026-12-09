import {
  ACHIEVEMENTS,
  ALL_SKINS,
  computeProgressiveUnlock,
  DEFAULT_THEME,
  generateDailyMissions,
  getDifficultyProfile,
  getStageConfig,
  getThemeEquipmentKey,
  getThemeLoadout,
  isSkinAllowedInSoftMode,
  isSpecialMode,
  MONO_THEME,
  PHYSICS,
  THEME_PRESETS,
} from '../config';
import { DEFAULT_TOWER_LENGTH, DEFAULT_TOWER_WIDTH } from '../engine/CanvasRenderer';
import { TOWER_EVENTS, type TowerEventId } from '../engine/TowerEvents';
import { createLocalSharedTower, getSharedTowerThemes, SHARED_TOWER_DEPTH, type SharedTowerAdapter } from './SharedTower';
import type { GameShareConfig, ShareUnlockQuote } from './GameShare';
import { recordRankedResult } from './RankedResults';
import { DEFAULT_KEYS, isGameplayKey } from '../controls';
import { drawUnowned, OWNABLE_CARDS, PACK_THEMES } from './EquipmentPacks';
import { clampDifficulty, GENIUS_RUNS, GENIUS_TUTORIAL_REVISION } from '../engine/TowerMechanics';
import { parseBlitzTrace } from './BlitzGhost';
import { getTodayInfo, getYesterdayIso } from '../prng';
import type {
  AchievementDef,
  BackendAdapter,
  ThemeSelection,
  CustomThemeConfig,
  EquippedLoadout,
  GameMode,
  HapticMode,
  HudBuffLayout,
  MenuLayout,
  PerkClaimMode,
  PlatformBridge,
  PlayerProfile,
  RunRecord,
  RunSummary,
  SpecialMode,
} from '../types';

const STORAGE_KEY = 'breach_profile_v3';
const SEASON_THEMES = getSharedTowerThemes(SHARED_TOWER_DEPTH);


type Listener = (profile: PlayerProfile) => void;

function createInitialProfile(): PlayerProfile {
  const today = getTodayInfo();
  const randSuffix = Math.floor(1000 + Math.random() * 9000);
  return {
    playerId: `p_${Date.now().toString(36)}_${randSuffix}`,
    nickname: `破层者${randSuffix}`,
    avatarImage: null,
    crystals: 60,
    tutorialDone: false,
    geniusEnabled: false, geniusUnlocked: false, geniusNormalRuns: 0, geniusTutorialDone: false, geniusInviteSeen: false,
    normalDifficulty: 25, geniusDifficulty: 25,
    tutorialGoalScore: 0,
    hapticMode: 'strong',
    difficulty: 25,
    towerLength: DEFAULT_TOWER_LENGTH,
    towerWidth: DEFAULT_TOWER_WIDTH,
    perkClaimMode: 'manual',
    hudBuffLayout: 'merged',
    gameplayKeys: [...DEFAULT_KEYS],
    towerEventsEnabled: true,
    seenTowerEvents: [],
    promptForRevive: true,
    performanceMode: false,
    menuLayout: 'arcade',
    softMode: false,
    naiwaMode: false,
    autoNightTheme: true,
    equipped: {
      orb: 'classic',
      fx: 'blocks',
      tower: 'hatch',
      theme: { ...DEFAULT_THEME },
      customOrbImage: null,
    },
    appearanceOverrides: {},
    unlockedSkins: ['classic', 'blocks', 'hatch'],
    purchasedThemeIds: [],
    packCatalogMigrated: true,
    trialCleared: 0,
    seenSpecialModes: [],
    specialInvite: { shown: false, completedRuns: 0 },
    leaderboardBests: {},
    bestBlitzTrace: {},
    unlockedAchievements: [],
    claimedAchievements: [],
    missionDate: today.iso,
    missions: generateDailyMissions(today.iso).map((def) => ({
      def,
      progress: 0,
      claimed: false,
    })),
    stats: {
      totalRuns: 0,
      coresDefeated: 0,
      totalDepth: 0,
      totalNearMiss: 0,
      totalOverdrives: 0,
      totalStars: 0,
      totalCrits: 0,
      totalShieldSaves: 0,
      totalGates: 0,
      totalGears: 0,
      maxPerksInRun: 0,
      bestHardDepth: 0,
      bestHellDepth: 0,
      beatTutorialGoal: false,
      bestCombo: 0,
      bestDepthByMode: {
        daily: 0,
        endless: 0,
        blitz: 0,
        stage: 0,
        bank: 0,
        resonance: 0,
        rhythm: 0,
        freeze: 0,
        needle: 0,
        distortion: 0,
        sonar: 0,
        core: 0,
        community: 0,
        heat: 0,
        collapse: 0,
      },
      dailyBestDate: today.iso,
      dailyBestDepth: 0,
      dailyStreak: 0,
      lastDailyDate: '',
      highestStageCleared: 0,
    },
    recentRuns: [],
  };
}

export class ProgressionStore {
  private profile: PlayerProfile;
  private platform: PlatformBridge;
  private backend: BackendAdapter;
  private sharedTower: SharedTowerAdapter;
  private listeners = new Set<Listener>();

  constructor(platform: PlatformBridge, backend: BackendAdapter, sharedTower = createLocalSharedTower(platform)) {
    this.sharedTower = sharedTower;
    this.platform = platform;
    this.backend = backend;
    this.profile = this.load();
    this.platform.setStorage(STORAGE_KEY, JSON.stringify(this.profile));
    this.platform.setHapticMode(this.profile.hapticMode);
    this.ensureDailyRollover();
  }

  private load(): PlayerProfile {
    const raw =
      this.platform.getStorage(STORAGE_KEY) ||
      this.platform.getStorage('breach_profile_v2');
    const fallback = createInitialProfile();
    if (!raw) return fallback;

    try {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      const historicRuns = Math.max(Number(parsed.stats?.totalRuns) || 0, Array.isArray(parsed.recentRuns) ? parsed.recentRuns.length : 0);
      const geniusNormalRuns = Math.max(0, Math.floor(Number(parsed.geniusNormalRuns) || 0));
      const geniusUnlocked = parsed.geniusUnlocked === true || geniusNormalRuns >= GENIUS_RUNS ||
        (parsed.geniusUnlocked === undefined && historicRuns > 0);
      const geniusEnabled = geniusUnlocked && parsed.geniusEnabled === true;
      const normalDifficulty = clampDifficulty(Number(parsed.normalDifficulty ?? parsed.difficulty) || 0);
      const geniusDifficulty = clampDifficulty(Number(parsed.geniusDifficulty ?? parsed.difficulty ?? 25), true);
      const storedTheme = parsed.equipped?.theme;
      const usesOldDefault =
        storedTheme?.id === 'mono_classic' &&
        storedTheme.name === '经典极简黑白' &&
        storedTheme.bg === '#FFFFFF' &&
        storedTheme.fg === '#0A0A0A' &&
        storedTheme.hazard === '#0A0A0A';
      const merged: PlayerProfile = {
        ...fallback,
        ...parsed,
        geniusNormalRuns, geniusUnlocked, geniusEnabled, geniusDifficulty,
        geniusTutorialDone: parsed.geniusTutorialDone === true && parsed.geniusTutorialRevision === GENIUS_TUTORIAL_REVISION,
        geniusInviteSeen: parsed.geniusInviteSeen === true || geniusEnabled,
        normalDifficulty: parsed.difficulty === undefined && parsed.normalDifficulty === undefined ? 25 : normalDifficulty,
        avatarImage: typeof parsed.avatarImage === 'string' ? parsed.avatarImage : null,
        tutorialGoalScore:
          typeof parsed.tutorialGoalScore === 'number'
            ? Math.max(0, Math.round(parsed.tutorialGoalScore))
            : 0,
        hapticMode: parsed.hapticMode || 'strong',
        difficulty: geniusEnabled ? geniusDifficulty
          : parsed.difficulty === undefined && parsed.normalDifficulty === undefined ? 25 : normalDifficulty,
        towerLength:
          typeof parsed.towerLength === 'number'
            ? Math.max(0, Math.min(100, Math.round(parsed.towerLength)))
            : DEFAULT_TOWER_LENGTH,
        towerWidth:
          typeof parsed.towerWidth === 'number'
            ? Math.max(0, Math.min(100, Math.round(parsed.towerWidth)))
            : DEFAULT_TOWER_WIDTH,
        perkClaimMode: parsed.perkClaimMode === 'auto' ? 'auto' : 'manual',
        hudBuffLayout: parsed.hudBuffLayout === 'split' ? 'split' : 'merged',
        gameplayKeys: Array.isArray(parsed.gameplayKeys) && parsed.gameplayKeys.length === DEFAULT_KEYS.length &&
          new Set(parsed.gameplayKeys).size === DEFAULT_KEYS.length && parsed.gameplayKeys.every(isGameplayKey)
          ? parsed.gameplayKeys : [...DEFAULT_KEYS],
        towerEventsEnabled: parsed.towerEventsEnabled !== false,
        seenTowerEvents: Array.isArray(parsed.seenTowerEvents)
          ? [...new Set(parsed.seenTowerEvents.filter((id) => typeof id === 'string' && Object.hasOwn(TOWER_EVENTS, id)))]
          : [],
        promptForRevive: parsed.promptForRevive !== false,
        performanceMode: parsed.performanceMode === true,
        menuLayout: parsed.menuLayout === 'classic' ? 'classic' : 'arcade',
        softMode: parsed.softMode === true && parsed.naiwaMode !== true,
        naiwaMode: parsed.naiwaMode === true,
        autoNightTheme: parsed.autoNightTheme !== false,
        equipped: {
          ...fallback.equipped,
          ...(parsed.equipped || {}),
          theme: { ...DEFAULT_THEME, ...(usesOldDefault ? undefined : storedTheme) },
          customOrbImage: parsed.equipped?.customOrbImage ?? null,
        },
        appearanceOverrides: parsed.appearanceOverrides ?? {
          orb: parsed.naiwaMode ? 'naiwa' : parsed.equipped?.orb ?? 'classic',
          fx: parsed.equipped?.fx ?? 'blocks',
          tower: parsed.equipped?.tower ?? 'hatch',
        },
        stats: {
          ...fallback.stats,
          ...(parsed.stats || {}),
          bestDepthByMode: {
            ...fallback.stats.bestDepthByMode,
            ...(parsed.stats?.bestDepthByMode || {}),
          },
        },
        unlockedSkins: Array.isArray(parsed.unlockedSkins)
          ? Array.from(new Set(['classic', 'blocks', 'hatch', ...parsed.unlockedSkins]))
          : fallback.unlockedSkins,
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
          ? parsed.unlockedAchievements
          : [],
        claimedAchievements: Array.isArray(parsed.claimedAchievements)
          ? parsed.claimedAchievements
          : [],
        missions: Array.isArray(parsed.missions) ? parsed.missions : fallback.missions,
        recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns.slice(0, 25) : [],
      };
      merged.trialCleared = parsed.trialCleared ?? merged.stats.highestStageCleared;
      merged.seenSpecialModes = Array.isArray(parsed.seenSpecialModes) ? parsed.seenSpecialModes.filter(isSpecialMode) : [];
      merged.specialInvite = {
        shown: parsed.specialInvite?.shown === true,
        completedRuns: parsed.specialInvite?.completedRuns ?? merged.stats.totalRuns,
      };
      merged.purchasedThemeIds = Array.isArray(parsed.purchasedThemeIds)
        ? parsed.purchasedThemeIds.filter((id) => PACK_THEMES.some((theme) => theme.id === id))
        : [];
      if (!parsed.packCatalogMigrated) {
        const legacyIds = getSharedTowerThemes(this.sharedTower.read().dug).map(({ id }) => id);
        if (storedTheme && PACK_THEMES.some(({ id }) => id === storedTheme.id)) legacyIds.push(storedTheme.id);
        merged.purchasedThemeIds = [...new Set([...merged.purchasedThemeIds, ...legacyIds])];
        merged.packCatalogMigrated = true;
      }
      const today = getTodayInfo().iso;
      if (!parsed.leaderboardBests) {
        for (const run of merged.recentRuns) recordRankedResult(merged.leaderboardBests, run, today, true);
      }
      return merged;
    } catch {
      return fallback;
    }
  }

  private ensureDailyRollover(): void {
    const today = getTodayInfo();
    let changed = false;

    if (this.profile.missionDate !== today.iso || this.profile.missions.length === 0) {
      this.profile.missionDate = today.iso;
      this.profile.missions = generateDailyMissions(today.iso).map((def) => ({
        def,
        progress: 0,
        claimed: false,
      }));
      changed = true;
    }

    if (this.profile.stats.dailyBestDate !== today.iso) {
      this.profile.stats.dailyBestDate = today.iso;
      this.profile.stats.dailyBestDepth = 0;
      changed = true;
    }

    if (changed) {
      this.save();
    }
  }

  private save(): void {
    this.platform.setStorage(STORAGE_KEY, JSON.stringify(this.profile));
    const snapshot = this.getProfile();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getProfile(): PlayerProfile {
    return structuredClone(this.profile);
  }

  public shouldAssistRun(mode: GameMode, difficulty: number): boolean {
    if (mode !== 'endless' && mode !== 'stage') return false;
    const seeds = new Set<number>();
    const last = this.profile.recentRuns.filter((run) => {
      if (run.runSeed === undefined) return true;
      if (seeds.has(run.runSeed)) return false;
      seeds.add(run.runSeed);
      return true;
    }).slice(0, 3);
    return last.length === 3 && last.every((run) => run.mode === mode && run.difficulty === difficulty &&
      run.failed && run.depth <= 20 && !run.assisted);
  }

  public getBlitzGhost(difficulty: number): number[] | null {
    const trace = this.profile.bestBlitzTrace?.[difficulty];
    return Array.isArray(trace) ? parseBlitzTrace(trace.map((depth) => Number(depth).toString(36)).join('.')) : null;
  }

  public setGameplayKeys(keys: string[]): void {
    if (keys.length !== DEFAULT_KEYS.length || new Set(keys).size !== keys.length || !keys.every(isGameplayKey)) return;
    this.profile.gameplayKeys = [...keys];
    this.save();
  }

  public setTowerEventsEnabled(enabled: boolean): void {
    if (this.profile.towerEventsEnabled === enabled) return;
    this.profile.towerEventsEnabled = enabled;
    this.save();
  }

  public recordTowerEvent(id: TowerEventId): void {
    if (this.profile.seenTowerEvents.includes(id)) return;
    this.profile.seenTowerEvents = [id, ...this.profile.seenTowerEvents];
    this.save();
  }

  public setPromptForRevive(enabled: boolean): void {
    if (this.profile.promptForRevive === enabled) return;
    this.profile.promptForRevive = enabled;
    this.save();
  }

  public setPerformanceMode(enabled: boolean): void {
    if (this.profile.performanceMode === enabled) return;
    this.profile.performanceMode = enabled;
    this.save();
  }

  public canReviveRun(mode: GameMode, depth: number, reviveUsed: boolean): boolean {
    return !reviveUsed && mode !== 'blitz' && !isSpecialMode(mode) && depth >= 5;
  }

  public shouldPromptForRevive(mode: GameMode, depth: number, reviveUsed: boolean): boolean {
    return this.profile.promptForRevive && this.profile.crystals >= PHYSICS.REVIVE_COST &&
      this.canReviveRun(mode, depth, reviveUsed);
  }

  public resetSettings(): void {
    const defaults = createInitialProfile();
    const { hapticMode, difficulty, towerLength, towerWidth, perkClaimMode, hudBuffLayout, menuLayout,
      gameplayKeys, towerEventsEnabled, promptForRevive, performanceMode, autoNightTheme } = defaults;
    if (this.profile.difficulty !== difficulty) this.profile.trialCleared = 0;
    Object.assign(this.profile, { hapticMode, difficulty, towerLength, towerWidth, perkClaimMode, hudBuffLayout, menuLayout,
      gameplayKeys, towerEventsEnabled, promptForRevive, performanceMode, autoNightTheme });
    this.save();
  }

  public hasSeenSpecialMode(mode: SpecialMode): boolean {
    return this.profile.seenSpecialModes.includes(mode);
  }

  public markSpecialModeSeen(mode: SpecialMode): void {
    if (this.hasSeenSpecialMode(mode)) return;
    this.profile.seenSpecialModes.push(mode);
    this.save();
  }

  public takeSpecialInvitation(): boolean {
    const invite = this.profile.specialInvite;
    if (invite.shown || invite.completedRuns < 4) return false;
    invite.shown = true;
    this.save();
    return true;
  }

  public takeGeniusInvitation(): boolean {
    if (!this.profile.geniusUnlocked || this.profile.geniusEnabled || this.profile.geniusInviteSeen) return false;
    this.profile.geniusInviteSeen = true;
    this.save();
    return true;
  }

  public getSharedTower() {
    return this.sharedTower.read();
  }

  public recordSharedTowerBreak() {
    return this.sharedTower.recordBreak(this.profile.playerId);
  }

  public getSharedTowerThemes(): CustomThemeConfig[] {
    return SEASON_THEMES.filter(({ id }) => this.profile.purchasedThemeIds.includes(id));
  }

  public recordCoreDefeat(): void {
    this.profile.stats.coresDefeated += 1;
    this.profile.crystals += 15;
    this.unlockAchievement('ach_core_3');
    this.save();
  }

  public getBestForMode(mode: GameMode): number {
    this.ensureDailyRollover();
    if (mode === 'daily') return this.profile.stats.dailyBestDepth;
    if (mode === 'stage') return this.profile.trialCleared;
    return this.profile.stats.bestDepthByMode[mode] || 0;
  }

  public markTutorialDone(goalScore?: number): void {
    let changed = false;
    if (typeof goalScore === 'number' && goalScore > 0) {
      this.profile.tutorialGoalScore = Math.round(goalScore);
      changed = true;
    }
    if (!this.profile.tutorialDone) {
      this.profile.tutorialDone = true;
      this.profile.crystals += 20;
      changed = true;
    }
    if (changed) {
      this.save();
    }
  }

  public setHapticMode(mode: HapticMode): void {
    this.profile.hapticMode = mode;
    this.platform.setHapticMode(mode);
    if (mode !== 'off') {
      this.platform.vibrate(mode === 'strong' ? 'burst' : 'light');
    }
    this.save();
  }

  public setGenius(enabled: boolean): boolean {
    if (enabled && !this.profile.geniusUnlocked) return false;
    if (this.profile.geniusEnabled === enabled) return true;
    this.profile.geniusEnabled = enabled;
    if (enabled) {
      this.profile.geniusInviteSeen = true;
      this.profile.geniusDifficulty = this.profile.difficulty;
    } else {
      this.profile.difficulty = this.profile.normalDifficulty ?? 25;
    }
    this.save();
    return true;
  }

  public completeGeniusTraining(): void {
    this.profile.geniusTutorialDone = true;
    this.profile.geniusTutorialRevision = GENIUS_TUTORIAL_REVISION;
    this.save();
  }

  public setDifficulty(level: number): void {
    const clamped = clampDifficulty(level, this.profile.geniusEnabled);
    if (this.profile.difficulty === clamped) return;
    this.profile.difficulty = clamped;
    if (this.profile.geniusEnabled) this.profile.geniusDifficulty = clamped;
    else this.profile.normalDifficulty = clamped;
    this.profile.trialCleared = 0;
    this.save();
  }

  public setTowerLength(val: number): void {
    const clamped = Math.max(0, Math.min(100, Math.round(val)));
    if (this.profile.towerLength === clamped) return;
    this.profile.towerLength = clamped;
    this.save();
  }

  public setTowerWidth(val: number): void {
    const clamped = Math.max(0, Math.min(100, Math.round(val)));
    if (this.profile.towerWidth === clamped) return;
    this.profile.towerWidth = clamped;
    this.save();
  }

  public setPerkClaimMode(mode: PerkClaimMode): void {
    if (this.profile.perkClaimMode === mode) return;
    this.profile.perkClaimMode = mode;
    this.save();
  }

  public setMenuLayout(layout: MenuLayout): void {
    if (this.profile.menuLayout === layout) return;
    this.profile.menuLayout = layout;
    this.save();
  }

  public setHudBuffLayout(layout: HudBuffLayout): void {
    if (this.profile.hudBuffLayout === layout) return;
    this.profile.hudBuffLayout = layout;
    this.save();
  }

  public setAutoNightTheme(enabled: boolean): void {
    if (this.profile.autoNightTheme === enabled) return;
    this.profile.autoNightTheme = enabled;
    this.save();
  }

  public selectTheme(selection: ThemeSelection): void {
    if (typeof selection !== 'string' && PACK_THEMES.some(({ id }) => id === selection.id) &&
      !this.profile.purchasedThemeIds.includes(selection.id)) return;
    this.applyThemeSelection(selection);
    this.save();
  }

  private applyThemeSelection(selection: ThemeSelection): void {
    this.profile.naiwaMode = selection === 'naiwa';
    this.profile.softMode = selection === 'soft';
    if (typeof selection !== 'string') {
      this.profile.equipped = { ...this.profile.equipped, theme: { ...selection } };
    }
  }

  public async withEquipmentCollection<T>(work: (profile: PlayerProfile) => T | Promise<T>): Promise<T> {
    const apply = () => {
      const fresh = this.load();
      if (fresh.playerId === this.profile.playerId) this.profile = fresh;
      return work(this.profile);
    };
    return typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request('breach-equipment-packs', apply) : apply();
  }

  public openEquipmentPack(count: 1 | 5) {
    return this.withEquipmentCollection(() => {
      const owned = new Set([...this.profile.unlockedSkins, ...this.profile.purchasedThemeIds]);
      const result = drawUnowned(owned, count, this.profile.crystals);
      if (!result) return undefined;
      this.profile.crystals -= result.cost;
      for (const card of result.picked) {
        (card.kind === 'theme' ? this.profile.purchasedThemeIds : this.profile.unlockedSkins).push(card.id);
      }
      this.evaluateSkinCollectionAchievements();
      this.save();
      return result.picked;
    });
  }

  public addOnlineEquipment(rewards: ReadonlyArray<{ kind: 'theme' | 'skin'; id: string }>) {
    let changed = false;
    for (const { id, kind } of rewards) {
      if (!OWNABLE_CARDS.some(card => card.id === id && card.kind === kind)) continue;
      const owned = kind === 'theme' ? this.profile.purchasedThemeIds : this.profile.unlockedSkins;
      if (owned.includes(id)) continue;
      owned.push(id);
      changed = true;
    }
    if (changed) {
      this.evaluateSkinCollectionAchievements();
      this.save();
    }
  }

  public getShareUnlockQuote(config: GameShareConfig): ShareUnlockQuote {
    const items: ShareUnlockQuote['items'] = [];
    const theme = config.themeStyle === 'standard' && PACK_THEMES.find(({ id }) => id === config.theme.id);
    if (theme && !this.profile.purchasedThemeIds.includes(theme.id)) {
      items.push({ id: theme.id, name: theme.name, price: 0, category: 'theme' });
    }
    const { orb, fx, tower } = config.appearance;
    for (const item of ALL_SKINS) {
      if (item.id !== orb && item.id !== fx && item.id !== tower) continue;
      if (this.profile.unlockedSkins.includes(item.id) || (config.themeStyle === 'naiwa' && item.id === 'naiwa')) continue;
      items.push({
        id: item.id,
        name: item.name,
        price: 0,
        category: 'skin',
      });
    }
    return { items, total: items.reduce((sum, item) => sum + item.price, 0), balance: this.profile.crystals };
  }

  public applyGameShare(config: GameShareConfig, approvedAmount: number): string | null {
    const { items, total } = this.getShareUnlockQuote(config);
    if (total !== approvedAmount) return '解锁费用已变化，请重新确认';
    if (items.length) return '请先在卡池获得所需外观，再应用配置';

    const { theme, themeStyle, appearance } = config;
    const knownTheme = [MONO_THEME, ...THEME_PRESETS, ...SEASON_THEMES].some(({ id }) => id === theme.id);
    this.applyThemeSelection(themeStyle === 'standard' ? { ...theme, id: knownTheme ? theme.id : 'custom' } : themeStyle);
    const { customOrbImage, ...overrides } = appearance;
    this.profile.appearanceOverrides = overrides;
    if (customOrbImage) this.profile.equipped.customOrbImage = customOrbImage;
    this.evaluateSkinCollectionAchievements();
    this.save();
    return null;
  }

  private setAppearanceOverrides(changes: Partial<Pick<EquippedLoadout, 'orb' | 'fx' | 'tower'>>): void {
    this.profile.appearanceOverrides = { ...this.profile.appearanceOverrides, ...changes };
  }

  public setCustomOrbImage(dataUrl: string | null): void {
    if (this.profile.softMode) return;
    const currentOrb = getThemeLoadout(this.profile).orb;
    this.profile.equipped = { ...this.profile.equipped, customOrbImage: dataUrl };
    if (dataUrl) {
      this.setAppearanceOverrides({ orb: 'custom_image' });
    } else if (currentOrb === 'custom_image') {
      this.setAppearanceOverrides({ orb: this.profile.naiwaMode ? 'naiwa' : 'classic' });
    }
    this.save();
  }

  public updateNickname(name: string): boolean {
    return this.updatePlayerIdentity(name, this.profile.avatarImage);
  }

  public updatePlayerIdentity(name: string, avatarImage: string | null): boolean {
    const trimmed = name.trim().slice(0, 12);
    if (!trimmed) return false;
    this.profile.nickname = trimmed;
    this.profile.avatarImage = avatarImage;
    this.save();
    void this.backend.syncProfile(this.profile);
    return true;
  }

  public spendCrystals(amount: number): boolean {
    if (amount <= 0 || this.profile.crystals < amount) return false;
    this.profile.crystals -= amount;
    this.save();
    return true;
  }

  public grantBonusCrystals(amount: number): void {
    if (amount <= 0) return;
    this.profile.crystals += Math.round(amount);
    this.save();
  }

  public equipSkin(category: 'orb' | 'fx' | 'tower', skinId: string): boolean {
    if (skinId === 'custom_image' && category === 'orb') {
      if (!this.profile.equipped.customOrbImage) return false;
      this.setAppearanceOverrides({ orb: 'custom_image' });
      this.save();
      return true;
    }
    if (!this.profile.unlockedSkins.includes(skinId)) return false;
    this.setAppearanceOverrides({ [category]: skinId });
    this.save();
    return true;
  }

  public buyAndEquipSkin(skinId: string): { ok: boolean; reason?: string } {
    if (skinId === 'custom_image') {
      if (this.profile.softMode) {
        return { ok: false, reason: '柔和模式下已锁定自定义球体图片，关闭柔和模式后可用' };
      }
      const ok = this.equipSkin('orb', 'custom_image');
      return ok ? { ok: true } : { ok: false, reason: '请先上传球体图片' };
    }

    const item = ALL_SKINS.find((s) => s.id === skinId);
    if (!item) return { ok: false, reason: '外观不存在' };

    if (this.profile.softMode && !isSkinAllowedInSoftMode(item.category, item.id)) {
      return { ok: false, reason: '柔和模式已锁定高刺激特效与纹理，关闭后可自由切换' };
    }

    if (this.profile.unlockedSkins.includes(skinId)) {
      this.equipSkin(item.category, skinId);
      return { ok: true };
    }

    if (item.id !== 'naiwa') return { ok: false, reason: '卡池获得' };
    this.profile.unlockedSkins.push(skinId);
    this.equipSkin(item.category, skinId);
    return { ok: true };
  }

  private evaluateSkinCollectionAchievements(): void {
    this.unlockAchievement('ach_skins_6');
  }

  public getAchievementTarget(def: AchievementDef): number {
    const tier = getDifficultyProfile(this.profile.difficulty).tierIndex;
    if (def.id === 'ach_perk_3') return [7, 7, 6, 6, 5, 4, 3][tier - 1];
    if (def.id === 'ach_daily_30') return 3;
    if (def.id === 'ach_tutorial_beat') return 1;
    const factor = [3, 2.85, 2.6, 2.35, 2.1, 1.75, 1.55][tier - 1];
    return Math.ceil(def.target * factor);
  }

  private unlockAchievement(id: string): AchievementDef | undefined {
    const def = ACHIEVEMENTS.find((achievement) => achievement.id === id);
    if (!def || this.profile.unlockedAchievements.includes(id) || this.getAchievementProgress(def) < this.getAchievementTarget(def)) return;
    this.profile.unlockedAchievements.push(id);
    return def;
  }

  public claimAchievement(achievementId: string): number {
    if (!this.profile.unlockedAchievements.includes(achievementId)) return 0;
    if (this.profile.claimedAchievements.includes(achievementId)) return 0;

    const def = ACHIEVEMENTS.find((a) => a.id === achievementId);
    if (!def) return 0;

    this.profile.claimedAchievements.push(achievementId);
    this.profile.crystals += def.reward;
    this.save();
    return def.reward;
  }

  public claimAllAchievements(): number {
    let total = 0;
    for (const id of this.profile.unlockedAchievements) {
      if (this.profile.claimedAchievements.includes(id)) continue;
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        this.profile.claimedAchievements.push(id);
        this.profile.crystals += def.reward;
        total += def.reward;
      }
    }
    if (total > 0) this.save();
    return total;
  }

  public claimMission(missionId: string): number {
    const item = this.profile.missions.find((m) => m.def.id === missionId);
    if (!item || item.claimed || item.progress < item.def.target) return 0;

    item.claimed = true;
    this.profile.crystals += item.def.reward;
    this.save();
    return item.def.reward;
  }

  public getClaimableCount(): { achievements: number; missions: number } {
    this.ensureDailyRollover();
    const achievements = this.profile.unlockedAchievements.filter(
      (id) => !this.profile.claimedAchievements.includes(id)
    ).length;
    const missions = this.profile.missions.filter(
      (m) => !m.claimed && m.progress >= m.def.target
    ).length;
    return { achievements, missions };
  }

  public getAchievementProgress(def: AchievementDef): number {
    const s = this.profile.stats;
    const bestOverall = Math.max(
      s.bestDepthByMode.daily,
      s.bestDepthByMode.endless,
      s.bestDepthByMode.blitz,
      s.dailyBestDepth,
      s.lifetimeBestRunDepth ?? 0
    );
    switch (def.id) {
      case 'ach_depth_10':
      case 'ach_depth_20':
      case 'ach_depth_50':
      case 'ach_depth_100':
      case 'ach_depth_150':
      case 'ach_depth_250':
        return bestOverall;
      case 'ach_tutorial_beat':
        return Number((s.bestTutorialGoalRatio ?? 0) >= 3);
      case 'ach_combo_12':
      case 'ach_combo_25':
        return s.bestCombo;
      case 'ach_nearmiss_5':
        return this.profile.recentRuns.reduce((m, r) => Math.max(m, r.nearMissCount), 0);
      case 'ach_overdrive_3':
        return this.profile.recentRuns.reduce((m, r) => Math.max(m, r.overdriveCount), 0);
      case 'ach_crit_5':
        return s.totalCrits;
      case 'ach_shield_save':
        return s.totalShieldSaves;
      case 'ach_star_20':
        return s.totalStars;
      case 'ach_gate_10':
        return s.totalGates;
      case 'ach_gear_15':
        return s.totalGears;
      case 'ach_perk_3':
        return s.maxPerksInRun;
      case 'ach_daily_30':
        return s.dailyThirtyDays ?? 0;
      case 'ach_daily_streak_3':
        return s.dailyStreak;
      case 'ach_blitz_60':
        return s.bestDepthByMode.blitz;
      case 'ach_stage_5':
      case 'ach_stage_15':
      case 'ach_stage_25':
        return s.highestStageCleared;
      case 'ach_hard_30':
        return s.bestHardDepth;
      case 'ach_hell_20':
        return s.bestHellDepth;
      case 'ach_career_200':
      case 'ach_career_1000':
      case 'ach_career_3000':
        return s.totalDepth;
      case 'ach_career_runs_20':
        return s.totalRuns;
      case 'ach_core_3':
        return s.coresDefeated;
      case 'ach_skins_6':
        return this.profile.unlockedSkins.length;
      default:
        return 0;
    }
  }

  public recordCompletedRun(input: {
    mode: GameMode;
    stageNumber: number;
    stageTarget: number;
    stageCleared: boolean;
    difficulty: number;
    dailyDate?: string;
    blitzTrace?: number[];
    failed?: boolean;
    assisted?: boolean;
    nearMissSeconds?: number;
    runSeed: number;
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
    reviveUsed: boolean;
    isTutorialRun?: boolean;
    genius?: boolean;
    gameplay?: RunRecord['gameplay'];
  }): RunSummary {
    this.ensureDailyRollover();
    const prevUnlock = computeProgressiveUnlock(this.profile);
    const today = getTodayInfo();
    const s = this.profile.stats;

    // 首次热身简易无尽模式：以最终停止分数设定将来目标，不触发成就系统、不污染正式纪录与生涯统计
    if (input.isTutorialRun) {
      const finalGoal = Math.max(15, Math.round(input.score));
      this.profile.tutorialGoalScore = finalGoal;
      let crystalsEarned = 0;
      if (!this.profile.tutorialDone) {
        this.profile.tutorialDone = true;
        this.profile.crystals += 20;
        crystalsEarned = 20;
      }
      this.save();
      return {
        mode: input.mode,
        stageNumber: input.stageNumber,
        stageTarget: input.stageTarget,
        stageCleared: false,
        runSeed: input.runSeed,
        depth: input.depth,
        score: input.score,
        maxCombo: input.maxCombo,
        nearMissCount: input.nearMissCount,
        overdriveCount: input.overdriveCount,
        starCount: input.starCount,
        critCount: input.critCount,
        shieldSaves: input.shieldSaves,
        gateCount: input.gateCount,
        gearCount: input.gearCount,
        perkCount: input.perkCount,
        prevBest: 0,
        isNewBest: false,
        difficulty: input.difficulty,
        scoreMult: 1.0,
        isTutorialRun: true,
        canRevive: false,
        reviveCost: PHYSICS.REVIVE_COST,
        crystalsEarned,
        newlyUnlockedAchievements: [],
      };
    }

    const diffProfile = getDifficultyProfile(input.difficulty);
    let crystalsEarned = Math.round(
      (Math.floor(input.depth * 0.45) +
        input.starCount * 3 +
        input.nearMissCount * 2 +
        input.overdriveCount * 2 +
        input.gateCount * 2) *
        (isSpecialMode(input.mode) ? 1 : diffProfile.rewardMult)
    );
    if (input.depth > 0) {
      crystalsEarned = Math.max(4, crystalsEarned);
    }

    let isFirstStageClear = false;
    if (input.mode === 'stage' && input.stageCleared) {
      if (input.stageNumber > s.highestStageCleared) {
        isFirstStageClear = true;
        crystalsEarned += getStageConfig(input.stageNumber).reward;
      } else {
        crystalsEarned += 12;
      }
    }

    this.profile.crystals += crystalsEarned;

    s.totalRuns += 1;
    if (!input.genius && !isSpecialMode(input.mode)) {
      this.profile.geniusNormalRuns = (this.profile.geniusNormalRuns ?? 0) + 1;
      if (this.profile.geniusNormalRuns >= GENIUS_RUNS) this.profile.geniusUnlocked = true;
    }
    if (!input.reviveUsed && !this.profile.specialInvite.shown) this.profile.specialInvite.completedRuns += 1;
    s.totalDepth += input.depth;
    s.lifetimeBestRunDepth = Math.max(s.lifetimeBestRunDepth ?? 0, input.depth);
    s.totalNearMiss += input.nearMissCount;
    s.totalOverdrives += input.overdriveCount;
    s.totalStars += input.starCount;
    s.totalCrits += input.critCount;
    s.totalShieldSaves += input.shieldSaves;
    s.totalGates = (s.totalGates || 0) + input.gateCount;
    s.totalGears = (s.totalGears || 0) + input.gearCount;
    s.maxPerksInRun = Math.max(s.maxPerksInRun || 0, input.perkCount);

    if (input.difficulty >= 75 && input.depth > (s.bestHardDepth || 0)) {
      s.bestHardDepth = input.depth;
    }
    if (input.difficulty >= 90 && input.depth > (s.bestHellDepth || 0)) {
      s.bestHellDepth = input.depth;
    }
    if (
      this.profile.tutorialGoalScore > 0 &&
      input.score >= this.profile.tutorialGoalScore
    ) {
      s.beatTutorialGoal = true;
      s.bestTutorialGoalRatio = Math.max(s.bestTutorialGoalRatio ?? 0, input.score / this.profile.tutorialGoalScore);
    }

    if (input.maxCombo > s.bestCombo) {
      s.bestCombo = input.maxCombo;
    }

    let isNewBest = false;
    if (input.mode === 'daily') {
      const todayRun = !input.dailyDate || input.dailyDate === today.iso;
      if (todayRun && input.depth >= 30 && s.lastDailyThirtyDate !== today.iso) {
        s.dailyThirtyDays = (s.dailyThirtyDays ?? 0) + 1;
        s.lastDailyThirtyDate = today.iso;
      }
      if (todayRun && input.depth > s.dailyBestDepth) {
        s.dailyBestDepth = input.depth;
        isNewBest = input.depth > input.prevBest && input.depth > 0;
      }
      if (input.depth > s.bestDepthByMode.daily) {
        s.bestDepthByMode.daily = input.depth;
      }
      if (todayRun && input.depth >= 1 && s.lastDailyDate !== today.iso) {
        const yesterday = getYesterdayIso();
        s.dailyStreak = s.lastDailyDate === yesterday ? s.dailyStreak + 1 : 1;
        s.lastDailyDate = today.iso;
      }
    } else if (input.mode === 'stage') {
      if (input.stageCleared && input.stageNumber > this.profile.trialCleared) {
        this.profile.trialCleared = input.stageNumber;
        isNewBest = true;
      }
      if (input.stageCleared && input.stageNumber > s.highestStageCleared) {
        s.highestStageCleared = input.stageNumber;
        s.bestDepthByMode.stage = input.stageNumber;
        isNewBest = true;
      }
    } else {
      if (input.depth > s.bestDepthByMode[input.mode]) {
        s.bestDepthByMode[input.mode] = input.depth;
        isNewBest = input.depth > input.prevBest && input.depth > 0;
      }
    }

    const runRecord: RunRecord = {
      id: `run_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
      runSeed: input.runSeed,
      gameplay: input.gameplay,
      timestamp: Date.now(),
      mode: input.mode,
      dailyDate: input.dailyDate,
      stageNumber: input.mode === 'stage' ? input.stageNumber : undefined,
      depth: input.depth,
      score: input.score,
      maxCombo: input.maxCombo,
      nearMissCount: input.nearMissCount,
      overdriveCount: input.overdriveCount,
      starCount: input.starCount,
      critCount: input.critCount,
      shieldSaves: input.shieldSaves,
      gateCount: input.gateCount,
      gearCount: input.gearCount,
      perkCount: input.perkCount,
      difficulty: input.difficulty,
      crystalsEarned,
      cleared: input.stageCleared,
      failed: input.failed,
      assisted: input.assisted,
    };

    if (input.blitzTrace) {
      const previous = this.getBlitzGhost(input.difficulty);
      if (!previous || input.depth > previous[60] || (input.depth === previous[60] &&
        input.blitzTrace.findIndex((depth) => depth === input.depth) < previous.findIndex((depth) => depth === input.depth))) {
        this.profile.bestBlitzTrace[input.difficulty] = input.blitzTrace;
      }
    }
    recordRankedResult(this.profile.leaderboardBests, runRecord, today.iso);
    this.profile.recentRuns.unshift(runRecord);
    if (this.profile.recentRuns.length > 25) {
      this.profile.recentRuns.length = 25;
    }

    for (const m of this.profile.missions) {
      if (m.claimed) continue;
      switch (m.def.type) {
        case 'depth':
          m.progress = Math.min(m.def.target, m.progress + input.depth);
          break;
        case 'combo':
          m.progress = Math.min(m.def.target, Math.max(m.progress, input.maxCombo));
          break;
        case 'nearMiss':
          m.progress = Math.min(m.def.target, m.progress + input.nearMissCount);
          break;
        case 'overdrive':
          m.progress = Math.min(m.def.target, m.progress + input.overdriveCount);
          break;
        case 'runs':
          m.progress = Math.min(m.def.target, m.progress + 1);
          break;
        case 'stars':
          m.progress = Math.min(m.def.target, m.progress + input.starCount);
          break;
        case 'blitzDepth':
          if (input.mode === 'blitz') {
            m.progress = Math.min(m.def.target, Math.max(m.progress, input.depth));
          }
          break;
      }
    }

    const newlyUnlockedAchievements = this.evaluateAchievements();
    const nextUnlock = computeProgressiveUnlock(this.profile);
    let newlyUnlockedFeatureLabel: string | undefined;
    if (nextUnlock.stage > prevUnlock.stage) {
      newlyUnlockedFeatureLabel =
        nextUnlock.stage === 1
          ? '新功能解锁：外观工坊 · 成就殿堂 · 今日同图'
          : '全部进阶功能解锁：极速六十秒 · 节拍试炼 · 难度滑杆 · 排行榜';
    }

    this.save();
    if (!input.assisted) void this.backend.submitRunScore(runRecord, this.profile);
    if (isFirstStageClear || isNewBest) {
      void this.backend.syncProfile(this.profile);
    }

    return {
      mode: input.mode,
      stageNumber: input.stageNumber,
      stageTarget: input.stageTarget,
      stageCleared: input.stageCleared,
      runSeed: input.runSeed,
      depth: input.depth,
      score: input.score,
      maxCombo: input.maxCombo,
      nearMissCount: input.nearMissCount,
      overdriveCount: input.overdriveCount,
      starCount: input.starCount,
      critCount: input.critCount,
      shieldSaves: input.shieldSaves,
      gateCount: input.gateCount,
      gearCount: input.gearCount,
      perkCount: input.perkCount,
      prevBest: input.prevBest,
      isNewBest,
      difficulty: input.difficulty,
      scoreMult: isSpecialMode(input.mode) ? 1 : diffProfile.scoreMult,
      dailyDate: input.dailyDate,
      blitzTrace: input.blitzTrace,
      nearMissSeconds: input.nearMissSeconds,
      isTutorialRun: false,
      canRevive: input.failed === true && !input.stageCleared && this.canReviveRun(input.mode, input.depth, input.reviveUsed),
      reviveCost: PHYSICS.REVIVE_COST,
      crystalsEarned,
      newlyUnlockedAchievements,
      newlyUnlockedFeatureLabel,
    };
  }

  private evaluateAchievements(): AchievementDef[] {
    const unlocked: AchievementDef[] = [];
    for (const { id } of ACHIEVEMENTS) {
      const achievement = this.unlockAchievement(id);
      if (achievement) unlocked.push(achievement);
    }
    return unlocked;
  }
}
