import { ALL_SKINS, isSkinAllowedInSoftMode, MODE_LIST, resolveThemePalette } from '../config';
import type { CustomThemeConfig, EquippedLoadout, GameMode, PlayerProfile } from '../types';
import { isNaiwaEntry, setNaiwaEntry } from './NaiwaEntry';

export const SHARE_PARAMETER = 'share';
export const MAX_SHARE_INPUT = 96_000;
const COLOR_FIELDS = ['bg', 'fg', 'hazard', 'slab', 'slabAlt', 'hazardBg'] as const;
const HEX = /^#[\da-f]{6}$/i;

export type SharedAppearance = Pick<EquippedLoadout, 'orb' | 'fx' | 'tower' | 'customOrbImage'>;

export interface GameShareConfig {
  version: 1;
  mode: GameMode;
  themeStyle: 'standard' | 'naiwa' | 'soft';
  theme: CustomThemeConfig;
  appearance: SharedAppearance;
}

export interface ShareUnlockQuote {
  items: Array<{ id: string; name: string; price: number; category: 'theme' | 'skin' }>;
  total: number;
  balance: number;
}

function normalizeAppearance(appearance: SharedAppearance, soft: boolean): SharedAppearance {
  const orb = soft && !isSkinAllowedInSoftMode('orb', appearance.orb) ? 'classic' : appearance.orb;
  return {
    orb,
    fx: soft && !isSkinAllowedInSoftMode('fx', appearance.fx) ? 'blocks' : appearance.fx,
    tower: soft && !isSkinAllowedInSoftMode('tower', appearance.tower) ? 'hatch' : appearance.tower,
    customOrbImage: orb === 'custom_image' ? appearance.customOrbImage : null,
  };
}

export function createGameShare(mode: GameMode, profile: PlayerProfile, loadout: EquippedLoadout): GameShareConfig {
  const { theme } = loadout;
  return {
    version: 1,
    mode,
    themeStyle: profile.naiwaMode ? 'naiwa' : profile.softMode ? 'soft' : 'standard',
    theme: { ...theme, id: profile.naiwaMode || profile.softMode ? theme.id : profile.equipped.theme.id, ...resolveThemePalette(theme) },
    appearance: normalizeAppearance(loadout, profile.softMode),
  };
}

export function buildGameShareUrl(config: GameShareConfig, pageUrl: string): string | null {
  const url = new URL(pageUrl);
  const naiwa = config.themeStyle === 'naiwa' && isNaiwaEntry(url);
  url.search = '';
  url.hash = '';
  if (naiwa) setNaiwaEntry(url);
  url.searchParams.set(SHARE_PARAMETER, JSON.stringify(config));
  return url.href.length <= 7500 ? url.href : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSharedImage(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^data:image\/(png|jpeg|webp);base64,([a-z0-9+/]+={0,2})$/i.exec(value);
  if (!match || match[2].length < 16 || match[2].length % 4 !== 0) return false;
  const header = atob(match[2].slice(0, 16));
  if (match[1].toLowerCase() === 'png') return header.startsWith('\x89PNG\r\n\x1a\n');
  if (match[1].toLowerCase() === 'jpeg') return header.startsWith('\xff\xd8\xff');
  return header.startsWith('RIFF') && header.endsWith('WEBP');
}

export function parseGameShare(input: string): GameShareConfig | null {
  let raw = input.trim();
  if (!raw || raw.length > MAX_SHARE_INPUT) return null;
  try {
    if (!raw.startsWith('{')) {
      const url = new URL(raw.startsWith(`${SHARE_PARAMETER}=`) ? `?${raw}` : raw, window.location.href);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      raw = url.searchParams.get(SHARE_PARAMETER) ?? '';
    }
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.version !== 1 || !MODE_LIST.some(({ id }) => id === data.mode)) return null;
    const { theme, appearance, themeStyle } = data;
    if (!isRecord(theme) || !isRecord(appearance)) return null;
    if (themeStyle !== 'standard' && themeStyle !== 'soft' && themeStyle !== 'naiwa') return null;
    if (typeof theme.id !== 'string' || !/^[a-z0-9_]{1,40}$/.test(theme.id)) return null;
    if (COLOR_FIELDS.some((field) => {
      const color = theme[field];
      return typeof color !== 'string' || !HEX.test(color);
    })) return null;
    const colors = Object.fromEntries(COLOR_FIELDS.map((field) => [field, theme[field]])) as Pick<CustomThemeConfig, typeof COLOR_FIELDS[number]>;

    const { orb, fx, tower, customOrbImage } = appearance;
    if (orb !== 'custom_image' && !ALL_SKINS.some((item) => item.category === 'orb' && item.id === orb)) return null;
    if (!ALL_SKINS.some((item) => item.category === 'fx' && item.id === fx)) return null;
    if (!ALL_SKINS.some((item) => item.category === 'tower' && item.id === tower)) return null;
    if (orb === 'custom_image' && !isSharedImage(customOrbImage)) return null;

    return {
      version: 1,
      mode: data.mode as GameMode,
      themeStyle,
      theme: { id: theme.id, name: typeof theme.name === 'string' ? theme.name.trim().slice(0, 32) || '分享配色' : '分享配色', ...colors },
      appearance: normalizeAppearance({
        orb: orb as EquippedLoadout['orb'],
        fx: fx as EquippedLoadout['fx'],
        tower: tower as EquippedLoadout['tower'],
        customOrbImage: orb === 'custom_image' ? customOrbImage as string : null,
      }, themeStyle === 'soft'),
    };
  } catch {
    return null;
  }
}
