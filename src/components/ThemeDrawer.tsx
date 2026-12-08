import { Check, Moon, Share2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  DEFAULT_THEME,
  getThemeEquipmentKey,
  MINT_DARK_THEME,
  MONO_THEME,
  NAIWA_DARK_THEME,
  NAIWA_THEME,
  resolveThemePalette,
  SOFT_DARK_THEME,
  SOFT_LIGHT_THEME,
} from '../game/config';
import { PACK_THEMES } from '../game/services/EquipmentPacks';
import { TowerSwatch } from './TowerSwatch';
import { SwitchIndicator } from './SwitchIndicator';
import { renderSkinPreviewCanvas } from '../game/engine/CanvasRenderer';
import type { CustomThemeConfig, PlayerProfile, ThemeSelection } from '../game/types';

interface ThemeDrawerProps {
  profile: PlayerProfile;
  effectiveTheme: CustomThemeConfig;
  osDarkMode: boolean;
  onSelect: (selection: ThemeSelection) => void;
  onToggleAutoNightTheme: (enabled: boolean) => void;
  onOpenShare: () => void;
}

export function ThemeDrawer({ profile, effectiveTheme, osDarkMode, onSelect, onToggleAutoNightTheme, onOpenShare }: ThemeDrawerProps) {
  const active = getThemeEquipmentKey(profile);
  const customColors = resolveThemePalette(effectiveTheme);
  const followSystem = profile.autoNightTheme;
  const dark = followSystem && osDarkMode;
  const naiwa = dark ? NAIWA_DARK_THEME : NAIWA_THEME;
  const frogPreview = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (frogPreview.current) return renderSkinPreviewCanvas(frogPreview.current, 'orb', 'naiwa', naiwa);
  }, [naiwa]);

  const featured = [
    { key: DEFAULT_THEME.id, selection: DEFAULT_THEME, palette: dark ? MINT_DARK_THEME : DEFAULT_THEME, name: DEFAULT_THEME.name },
    { key: MONO_THEME.id, selection: MONO_THEME, palette: MONO_THEME, name: MONO_THEME.name },
    { key: 'soft', selection: 'soft', palette: dark ? SOFT_DARK_THEME : SOFT_LIGHT_THEME, name: '柔和模式' },
    { key: 'naiwa', selection: 'naiwa', palette: naiwa, name: '奶娃模式' },
  ] as const;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3" aria-label="主要主题">
        {featured.map(({ key, selection, palette, name }) => {
          const selected = key === active;
          const colors = resolveThemePalette(palette);
          return (
            <button type="button" key={key} aria-pressed={selected} onClick={() => onSelect(selection)}
              className="group cursor-pointer overflow-hidden rounded-2xl border border-[var(--hairline)] text-left hover:border-[var(--fg)]/45 aria-pressed:border-[var(--fg)] aria-pressed:ring-1 aria-pressed:ring-[var(--fg)]">
              <div className="flex h-[88px] flex-col items-center justify-end px-3 pb-2" style={{ backgroundColor: colors.bg }}>
                <TowerSwatch palette={colors} className="max-w-36"
                  ball={key === 'naiwa' ? <canvas ref={frogPreview} className="h-10 w-[63px]" /> : undefined} />
              </div>
              <div className="flex items-center justify-between gap-1 p-2.5">
                <span className="text-xs font-extrabold sm:text-sm">{name}</span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              </div>
            </button>
          );
        })}
      </div>

      <button type="button" onClick={onOpenShare}
        className="arcade-key inline-flex min-h-9 cursor-pointer items-center gap-1.5 border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-xs font-bold">
        <Share2 size={15} aria-hidden="true" /> 分享配置
      </button>

      <button
        type="button"
        role="switch"
        aria-checked={followSystem}
        onClick={() => onToggleAutoNightTheme(!followSystem)}
        className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-[var(--hairline)] p-3 text-left text-xs font-semibold hover:border-[var(--fg)]/45 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <Moon className="h-4 w-4" aria-hidden="true" />
        <span className="flex-1">随系统切换夜间配色</span>
        <SwitchIndicator checked={followSystem} />
      </button>

      <section className="rounded-xl border border-[var(--hairline)] px-3 py-3">
        <h3 className="text-sm font-bold">更多配色与自定义</h3>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PACK_THEMES.map((preset) => (
            <div key={preset.id} className="min-w-0">
            <button type="button" aria-pressed={active === preset.id} disabled={!profile.purchasedThemeIds.includes(preset.id)} onClick={() => onSelect(preset)}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--hairline)] p-2 text-left text-xs font-semibold hover:border-[var(--fg)]/45 aria-pressed:border-[var(--fg)]">
              <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: resolveThemePalette(preset).slab }} />
              <span>{preset.name}{!profile.purchasedThemeIds.includes(preset.id) && <small className="block text-[var(--muted)]">卡池获得</small>}</span>
            </button>
            </div>
          ))}
        </div>
        <div className="mt-4 border-t border-[var(--hairline)] pt-3">
          <TowerSwatch palette={customColors} className="mx-auto mb-3 max-w-36" />
          <div className="grid grid-cols-2 gap-2 min-[365px]:grid-cols-3">
            {([
              ['bg', '背景'], ['fg', '球与文字'], ['slab', '安全块 A'],
              ['slabAlt', '安全块 B'], ['hazard', '危险斜纹'], ['hazardBg', '斜纹底色'],
            ] as const).map(([field, label]) => (
              <label key={field} className="flex min-h-10 items-center gap-1.5 rounded-lg bg-[var(--surface-subtle)] px-2 text-[11px] font-semibold">
                <input type="color" className="size-7 shrink-0 cursor-pointer" value={customColors[field]}
                  onChange={(event) => onSelect({
                    ...customColors,
                    id: 'custom',
                    name: '自定义',
                    [field]: event.target.value,
                  })} />
                {label}
              </label>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
