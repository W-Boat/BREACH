import { GENIUS_MECHANIC_FLAGS, type CloudGameplaySettings, type EquipmentBackend, type EquipmentOpenReceipt, type EquipmentOpenRequest, type EquipmentWallet, type GameAnnouncement } from './GameplayContract';
import { getDifficultyProfile, getRankTitle } from '../config';
import { createPRNG, getTodayInfo, hashString } from '../prng';
import type {
  BackendAdapter,
  GameMode,
  LeaderboardEntry,
  PlayerProfile,
  RunRecord,
} from '../types';

import { compareScores } from './RankedResults';
import { OWNABLE_CARDS } from './EquipmentPacks';

const ownedCards = (profile: PlayerProfile) => OWNABLE_CARDS.filter(({ id, kind }) =>
  (kind === 'theme' ? profile.purchasedThemeIds : profile.unlockedSkins).includes(id)).map(({ id }) => id).join(',');

const RIVAL_NAMES = [
  '白昼节拍',
  '零号坠落',
  '墨线行者',
  '第七层风',
  '失重几何',
  '无声碎裂',
  '反色坐标',
  '单键孤影',
  '灰阶守塔',
  '半拍之差',
  '极简重锤',
  '棱镜偏折',
  '深井回声',
  '垂直切面',
  '素白轨道',
  '静音爆破',
  '平行斜纹',
  '夜航刻度',
  '微震余波',
  '临界擦边',
];

/**
 * 本地离线排行榜与同步适配器（无服务端时完整可用）
 * 根据模式与当日日期生成确定性对手榜，并将玩家真实成绩动态插入排序。
 */
export class LocalBackendAdapter implements BackendAdapter {
  public readonly modeLabel = '本地模拟榜';
  public readonly isRemote = false;

  public async fetchLeaderboard(
    mode: GameMode,
    profile: PlayerProfile,
    difficulty?: number
  ): Promise<LeaderboardEntry[]> {
    const today = getTodayInfo();
    const seedKey =
      mode === 'daily'
        ? `LB-DAILY-${today.iso}`
        : `LB-SEASON-${mode}-${today.iso.slice(0, 7)}`;
    const rng = createPRNG(hashString(seedKey));
    const difficultyLevels = [8, 25, 52, 74, 93];
    if (!difficultyLevels.includes(profile.difficulty)) difficultyLevels[1] = profile.difficulty;

    // 生成 18 位具有层次感的对手成绩
    const entries: Omit<LeaderboardEntry, 'rank'>[] = [];
    const usedNames = new Set<string>();

    for (let i = 0; i < 18; i++) {
      let name = RIVAL_NAMES[Math.floor(rng() * RIVAL_NAMES.length)];
      let guard = 0;
      while (usedNames.has(name) && guard < 30) {
        name = RIVAL_NAMES[Math.floor(rng() * RIVAL_NAMES.length)];
        guard++;
      }
      usedNames.add(name);

      let depth = 0;
      if (mode === 'stage') {
        depth = Math.max(1, Math.floor(2 + Math.pow(rng(), 1.35) * 26));
      } else if (mode === 'blitz') {
        depth = Math.floor(18 + Math.pow(rng(), 1.45) * 115);
      } else if (mode === 'daily') {
        depth = Math.floor(12 + Math.pow(rng(), 1.55) * 128);
      } else {
        depth = Math.floor(16 + Math.pow(rng(), 1.5) * 165);
      }

      const maxCombo = Math.max(4, Math.min(depth, Math.floor(depth * (0.28 + rng() * 0.35))));
      const level = difficultyLevels[i % difficultyLevels.length];
      const baseScore = depth * (mode === 'stage' ? 70 : 13 + rng() * 7) + maxCombo * 5;
      const score = Math.round(baseScore * getDifficultyProfile(level).scoreMult);
      if (difficulty !== undefined && level !== difficulty) continue;

      entries.push({
        playerId: `rival_${mode}_${i}`,
        nickname: name,
        title: mode === 'stage' ? `第 ${depth} 关` : getRankTitle(depth),
        depth,
        score,
        difficulty: level,
        maxCombo,
        isSelf: false,
      });
    }

    const best = Object.values(profile.leaderboardBests)
      .filter((result) => result.mode === mode &&
        (difficulty === undefined || result.difficulty === difficulty) &&
        (mode !== 'daily' || result.date === today.iso))
      .sort(compareScores)[0];

    if (best) {
      const { depth, score, maxCombo, difficulty: level } = best;
      entries.push({
        playerId: profile.playerId,
        nickname: profile.nickname,
        title: mode === 'stage' ? `第 ${depth} 关` : getRankTitle(depth),
        depth,
        score,
        maxCombo,
        difficulty: level,
        isSelf: true,
      });
    }

    entries.sort(compareScores);

    return entries.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
  }

  public async submitRunScore(_run: RunRecord, _profile: PlayerProfile): Promise<{ accepted: boolean }> {
    return { accepted: true };
  }

  public async syncProfile(_profile: PlayerProfile): Promise<{ syncedAt: number; status: 'local' | 'synced' }> {
    return { syncedAt: Date.now(), status: 'local' };
  }
}

export class RemoteBackendAdapter implements BackendAdapter, EquipmentBackend {
  public modeLabel = '线上实时榜单';
  public readonly isRemote = true;
  private readonly apiBase: string;
  private readonly fallback = new LocalBackendAdapter();
  private readonly registration = new Map<string, Promise<string>>();
  private pendingDailyScore: Promise<{ accepted: boolean }> | undefined;

  constructor(apiBase: string) {
    this.apiBase = apiBase.replace(/\/$/, '');
  }

  private async getToken(playerId: string): Promise<string> {
    const key = `breach-online-player:${playerId}`;
    const readOrCreate = () => {
      const previous = localStorage.getItem(key);
      if (previous && /^[0-9a-f]{64}$/.test(previous)) return previous;
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(key, token);
      return token;
    };
    return navigator.locks ? navigator.locks.request(key, readOrCreate) : readOrCreate();
  }

  private register(profile: PlayerProfile, force = false) {
    const key = profile.playerId;
    const previous = this.registration.get(key);
    if (previous && !force) return previous;
    const registration = (previous?.catch(() => undefined) ?? Promise.resolve()).then(async () => {
      const token = await this.getToken(key);
      const res = await fetch(`${this.apiBase}/profile/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ playerId: key, nickname: profile.nickname }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw Error('资料同步失败');
      return token;
    });
    this.registration.set(key, registration);
    void registration.catch(() => { if (this.registration.get(key) === registration) this.registration.delete(key); });
    return registration;
  }

  public async fetchAnnouncements(signal?: AbortSignal): Promise<GameAnnouncement[]> {
    const response = await fetch(`${this.apiBase}/announcements`, { signal });
    if (!response.ok) throw Error('公告暂不可用');
    return response.json();
  }

  public async fetchGameplaySettings(signal: AbortSignal): Promise<CloudGameplaySettings> {
    const response = await fetch(`${this.apiBase}/gameplay/settings`, { signal });
    if (!response.ok) throw Error('运营设置暂不可用');
    const { packAnimations, disabledMechanics } = await response.json() as Partial<CloudGameplaySettings>;
    if (typeof packAnimations !== 'boolean' || !Array.isArray(disabledMechanics)) throw Error('运营设置无效');
    return { packAnimations, disabledMechanics: GENIUS_MECHANIC_FLAGS.filter(id => disabledMechanics.includes(id)) };
  }

  public async fetchEquipmentWallet(profile: PlayerProfile): Promise<EquipmentWallet> {
    const token = await this.register(profile);
    const query = new URLSearchParams({ collection: ownedCards(profile) });
    const response = await fetch(`${this.apiBase}/equipment/wallet?${query}`, {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw Error('联机卡池暂不可用');
    return response.json();
  }

  public async openEquipmentPack(request: EquipmentOpenRequest, profile: PlayerProfile): Promise<EquipmentOpenReceipt> {
    const token = await this.register(profile);
    const response = await fetch(`${this.apiBase}/equipment/packs/open`, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': request.requestId, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...request, collection: ownedCards(profile) }),
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => undefined);
      throw Object.assign(new Error(typeof body?.message === 'string' ? body.message : '卡包请求失败'), { status: response.status });
    }
    const receipt = await response.json() as EquipmentOpenReceipt;
    if (receipt.requestId !== request.requestId || !Number.isSafeInteger(receipt.balance) ||
      receipt.balance < 0 || !Number.isSafeInteger(receipt.cost) || receipt.cost <= 0 ||
      !Array.isArray(receipt.rewards) || receipt.rewards.length !== request.count ||
      new Set(receipt.rewards.map(reward => reward.id)).size !== request.count ||
      receipt.rewards.some(reward => !reward.id || !['theme','skin'].includes(reward.kind))) {
      throw Error('卡包回执无效');
    }
    return receipt;
  }

  public async fetchDailyClearRate(date: string, target: number): Promise<number | null> {
    try {
      await this.pendingDailyScore;
      const query = new URLSearchParams({ date, target: String(target) });
      const response = await fetch(`${this.apiBase}/leaderboard/daily-clear-rate?${query}`, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) return null;
      const { rate } = await response.json() as { rate?: number };
      return typeof rate === 'number' && rate >= 0 && rate <= 1 ? rate : null;
    } catch {
      return null;
    }
  }

  public async fetchLeaderboard(
    mode: GameMode,
    profile: PlayerProfile,
    difficulty?: number
  ): Promise<LeaderboardEntry[]> {
    try {
      const params = new URLSearchParams({ mode });
      if (difficulty !== undefined) params.set('difficulty', String(difficulty));
      const token = await this.getToken(profile.playerId).catch(() => null);
      const res = await fetch(`${this.apiBase}/leaderboard?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error('Network error');
      const data = (await res.json()) as LeaderboardEntry[];
      if (!Array.isArray(data)) throw Error('榜单无效');
      this.modeLabel = '线上实时榜单';
      return data.filter((entry) => difficulty === undefined || entry.difficulty === difficulty)
        .sort((a, b) => a.rank - b.rank);
    } catch {
      this.modeLabel = this.fallback.modeLabel;
      return this.fallback.fetchLeaderboard(mode, profile, difficulty);
    }
  }

  public submitRunScore(run: RunRecord, profile: PlayerProfile): Promise<{ accepted: boolean }> {
    const request = this.sendRunScore(run, profile);
    if (run.mode === 'daily') this.pendingDailyScore = request;
    return request;
  }

  private async sendRunScore(run: RunRecord, profile: PlayerProfile) {
    try {
      const token = await this.register(profile);
      const res = await fetch(`${this.apiBase}/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ run }),
        signal: AbortSignal.timeout(5000),
      });
      return { accepted: res.ok };
    } catch {
      return { accepted: false };
    }
  }

  public async syncProfile(profile: PlayerProfile): Promise<{ syncedAt: number; status: 'local' | 'synced' }> {
    try {
      await this.register(profile, true);
      return { syncedAt: Date.now(), status: 'synced' };
    } catch {
      return { syncedAt: Date.now(), status: 'local' };
    }
  }
}

export function createBackendService(remoteApiBase?: string): BackendAdapter {
  if (remoteApiBase && remoteApiBase.trim().length > 0) {
    return new RemoteBackendAdapter(remoteApiBase);
  }
  return new LocalBackendAdapter();
}
