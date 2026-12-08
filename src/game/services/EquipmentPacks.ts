import { ALL_SKINS, DEFAULT_THEME, MONO_THEME, NAIWA_THEME, THEME_PRESETS } from '../config';
import { getSharedTowerThemes, SHARED_TOWER_DEPTH } from './SharedTower';

export const PACK_COST = 25;
export const PACK_THEMES = [...THEME_PRESETS, ...getSharedTowerThemes(SHARED_TOWER_DEPTH)]
  .filter(({ id }) => ![DEFAULT_THEME.id, MONO_THEME.id, NAIWA_THEME.id].includes(id));

export type RewardCard = { id: string; label: string; kind: 'skin' | 'theme' };
export const OWNABLE_CARDS: RewardCard[] = [
  ...ALL_SKINS.filter(({ id }) => !['classic', 'naiwa', 'blocks', 'hatch'].includes(id))
    .map(({ id, name }) => ({ id, label: name, kind: 'skin' as const })),
  ...PACK_THEMES.map(({ id, name }) => ({ id, label: name, kind: 'theme' as const })),
];

export function drawUnowned(unlocked: ReadonlySet<string>, count: 1 | 5, balance: number, random = Math.random) {
  const available = OWNABLE_CARDS.filter(card => !unlocked.has(card.id));
  if ((count !== 1 && count !== 5) || count > available.length || balance < PACK_COST * count) return undefined;
  const picked: RewardCard[] = [];
  for (let slot = 0; slot < count; slot++) {
    const index = Math.min(available.length - 1, Math.floor(random() * available.length));
    picked.push(available.splice(index, 1)[0]);
  }
  return { picked, cost: PACK_COST * count };
}
