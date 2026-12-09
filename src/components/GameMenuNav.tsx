import { Award, BarChart3, Info, Layers, Layers3, Palette, SlidersHorizontal, SwatchBook, Trophy } from 'lucide-react';
import type { ProgressiveUnlockState } from '../game/types';

export const GAME_MENU_ITEMS = [
  { id: 'themes', label: '主题', icon: SwatchBook, tint: '#62B898' },
  { id: 'skins', label: '外观', icon: Palette, tint: '#A889D1' },
  { id: 'packs', label: '碎晶卡池', icon: Layers3, tint: '#C9A368' },
  { id: 'settings', label: '设置', icon: SlidersHorizontal, tint: '#729BD5' },
  { id: 'missions', label: '悬赏', icon: Layers, tint: '#DB9652' },
  { id: 'achievements', label: '成就', icon: Award, tint: '#DD7C9E' },
  { id: 'stats', label: '战绩', icon: BarChart3, tint: '#62B3CE' },
  { id: 'leaderboard', label: '排行', icon: Trophy, tint: '#CAA947' },
  { id: 'about', label: '关于', icon: Info, tint: '#A8B77A' },
] as const;

export type GameMenuItemId = (typeof GAME_MENU_ITEMS)[number]['id'];
type Counts = { missions: number; achievements: number };

export function getGameMenuItems(unlockState: ProgressiveUnlockState) {
  return GAME_MENU_ITEMS.filter(({ id }) => {
    if (id === 'skins') return unlockState.skinsUnlocked;
    if (id === 'achievements') return unlockState.achievementsUnlocked;
    if (id === 'stats' || id === 'leaderboard') return unlockState.statsAndLeaderboardUnlocked;
    return true;
  });
}

export function getMenuBadge(id: GameMenuItemId, counts: Counts): number {
  return id === 'missions' || id === 'achievements' ? counts[id] : 0;
}

interface ClassicMenuRailProps {
  unlockState: ProgressiveUnlockState;
  counts: Counts;
  active?: string;
  onSelect: (id: GameMenuItemId) => void;
}

export function ClassicMenuRail({ unlockState, counts, active, onSelect }: ClassicMenuRailProps) {
  const order: GameMenuItemId[] = ['missions', 'themes', 'skins', 'packs', 'achievements', 'stats', 'leaderboard', 'settings'];
  const menuItems = getGameMenuItems(unlockState).filter(item => item.id !== 'about')
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  return (
    <nav aria-label="经典导航" className="grid gap-0.5"
      style={{ gridTemplateColumns: `repeat(${menuItems.length}, minmax(0, 1fr))` }}>
      {menuItems.map(({ id, label, icon: Icon }) => {
        const count = getMenuBadge(id, counts);
        const selected = active === id;
        return (
          <button key={id} type="button" aria-label={label} title={label}
            aria-current={selected ? 'page' : undefined} onClick={() => onSelect(id)}
            className={`relative grid h-11 cursor-pointer place-items-center rounded-xl transition-colors ${selected ? 'bg-[var(--inv-bg)] text-[var(--inv-fg)]' : 'text-[var(--fg)] hover:bg-[var(--surface-subtle)]'}`}>
            <Icon size={19} aria-hidden="true" />
            {count > 0 && (
              <span aria-hidden="true" className="font-mono-num absolute top-0.5 right-0.5 min-w-3.5 rounded-full bg-[var(--inv-bg)] px-1 text-center text-[9px] leading-3.5 text-[var(--inv-fg)]">
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
