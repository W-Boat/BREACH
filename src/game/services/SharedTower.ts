import type { CustomThemeConfig, PlatformBridge } from '../types';

export const SHARED_TOWER_DEPTH = 1_000_000;
export const THEME_MILESTONE = 100_000;
export const INSCRIPTION_INTERVAL = 10_000;

interface Inscription {
  layer: number;
  playerId: string;
}

export interface SharedTowerSnapshot {
  dug: number;
  inscriptions: Inscription[];
}

export interface SharedTowerAdapter {
  read(): SharedTowerSnapshot;
  recordBreak(playerId: string): SharedTowerSnapshot;
}

const STORAGE_KEY = 'breach_shared_tower_season_1';

export function createLocalSharedTower(platform: PlatformBridge): SharedTowerAdapter {
  function read(): SharedTowerSnapshot {
    try {
      const saved = JSON.parse(platform.getStorage(STORAGE_KEY) ?? '{}') as Partial<SharedTowerSnapshot>;
      return {
        dug: Math.max(0, Math.min(SHARED_TOWER_DEPTH, Math.floor(Number(saved.dug) || 0))),
        inscriptions: Array.isArray(saved.inscriptions) ? saved.inscriptions : [],
      };
    } catch {
      return { dug: 0, inscriptions: [] };
    }
  }

  return {
    read,
    recordBreak(playerId) {
      const snapshot = read();
      if (snapshot.dug >= SHARED_TOWER_DEPTH) return snapshot;
      snapshot.dug += 1;
      if (snapshot.dug % INSCRIPTION_INTERVAL === 0) {
        snapshot.inscriptions.push({ layer: snapshot.dug, playerId });
      }
      platform.setStorage(STORAGE_KEY, JSON.stringify(snapshot));
      return snapshot;
    },
  };
}

export function getSharedTowerThemes(dug: number): CustomThemeConfig[] {
  const palettes = [
    ['青屿', '#E3F2EA', '#235146', '#A93643'],
    ['霞岩', '#FFF0E3', '#522C3C', '#A6413C'],
    ['冻湖', '#E9F5FF', '#244B70', '#A73F51'],
    ['苔阶', '#F0F0D5', '#3B5030', '#AC4831'],
    ['暮藤', '#F0E9FF', '#412C64', '#A83769'],
    ['海盐', '#DDF5F2', '#17564F', '#A63D44'],
    ['金井', '#FFF0C4', '#593B22', '#AD3B39'],
    ['赤砂', '#FDE4DE', '#5F3430', '#A9214A'],
    ['深海', '#102B39', '#C2F0DD', '#F39294'],
    ['塔心', '#201D36', '#FFE897', '#F094BC'],
  ];
  return palettes.slice(0, Math.floor(dug / THEME_MILESTONE)).map(([name, bg, fg, hazard], index) => ({
    id: `shared_tower_${index + 1}`, name, bg, fg, hazard,
  }));
}
