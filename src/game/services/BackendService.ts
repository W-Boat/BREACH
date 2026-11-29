import { getRankTitle } from '../config';
import { createPRNG, getTodayInfo, hashString } from '../prng';
import type {
  BackendAdapter,
  GameMode,
  LeaderboardEntry,
  PlayerProfile,
  RunRecord,
} from '../types';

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
  public readonly modeLabel = '本地榜单（预留云端接口）';
  public readonly isRemote = false;

  public async fetchLeaderboard(
    mode: GameMode,
    profile: PlayerProfile
  ): Promise<LeaderboardEntry[]> {
    const today = getTodayInfo();
    const seedKey =
      mode === 'daily'
        ? `LB-DAILY-${today.iso}`
        : `LB-SEASON-${mode}-${today.iso.slice(0, 7)}`;
    const rng = createPRNG(hashString(seedKey));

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
      const score = Math.floor(depth * (1.3 + rng() * 0.65) + maxCombo * 1.4);

      entries.push({
        playerId: `rival_${mode}_${i}`,
        nickname: name,
        title: mode === 'stage' ? `第 ${depth} 关` : getRankTitle(depth),
        depth,
        score,
        maxCombo,
        isSelf: false,
      });
    }

    // 注入玩家自身真实成绩
    const selfDepth =
      mode === 'daily'
        ? profile.stats.dailyBestDate === today.iso
          ? profile.stats.dailyBestDepth
          : 0
        : mode === 'stage'
        ? profile.stats.highestStageCleared
        : profile.stats.bestDepthByMode[mode];

    const bestModeRun = profile.recentRuns
      .filter((r) => r.mode === mode)
      .sort((a, b) => b.depth - a.depth || b.score - a.score)[0];

    entries.push({
      playerId: profile.playerId,
      nickname: profile.nickname,
      title: mode === 'stage' ? `第 ${selfDepth} 关` : getRankTitle(selfDepth),
      depth: selfDepth,
      score: bestModeRun ? bestModeRun.score : selfDepth * 2,
      maxCombo: bestModeRun ? bestModeRun.maxCombo : profile.stats.bestCombo,
      isSelf: true,
    });

    entries.sort((a, b) => b.depth - a.depth || b.score - a.score);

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

/**
 * 远程服务端适配器骨架（待接入正式后端 API 或小游戏云函数时启用）
 */
export class RemoteBackendAdapter implements BackendAdapter {
  public readonly modeLabel = '线上实时榜单';
  public readonly isRemote = true;
  private readonly apiBase: string;
  private readonly fallback = new LocalBackendAdapter();

  constructor(apiBase: string) {
    this.apiBase = apiBase.replace(/\/$/, '');
  }

  public async fetchLeaderboard(
    mode: GameMode,
    profile: PlayerProfile
  ): Promise<LeaderboardEntry[]> {
    try {
      const res = await fetch(`${this.apiBase}/leaderboard?mode=${encodeURIComponent(mode)}`);
      if (!res.ok) throw new Error('Network error');
      const data = (await res.json()) as LeaderboardEntry[];
      return data;
    } catch {
      return this.fallback.fetchLeaderboard(mode, profile);
    }
  }

  public async submitRunScore(run: RunRecord, profile: PlayerProfile): Promise<{ accepted: boolean }> {
    try {
      const res = await fetch(`${this.apiBase}/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: profile.playerId, nickname: profile.nickname, run }),
      });
      return { accepted: res.ok };
    } catch {
      return { accepted: false };
    }
  }

  public async syncProfile(profile: PlayerProfile): Promise<{ syncedAt: number; status: 'local' | 'synced' }> {
    try {
      const res = await fetch(`${this.apiBase}/profile/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      if (!res.ok) throw new Error('Sync failed');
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
