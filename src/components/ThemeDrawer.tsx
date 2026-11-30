import { Check, Moon, X } from 'lucide-react';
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
  THEME_PRESETS,
} from '../game/config';
import { renderSkinPreviewCanvas } from '../game/engine/CanvasRenderer';
import type { CustomThemeConfig, PlayerProfile, ThemeSelection } from '../game/types';

interface ThemeDrawerProps {
  profile: PlayerProfile;
  sharedThemes: CustomThemeConfig[];
  osDarkMode: boolean;
  onSelect: (selection: ThemeSelection) => void;
  onToggleAutoNightTheme: (enabled: boolean) => void;
  onClose: () => void;
}

export function ThemeDrawer({ profile, sharedThemes, osDarkMode, onSelect, onToggleAutoNightTheme, onClose }: ThemeDrawerProps) {
  const active = getThemeEquipmentKey(profile);
  const stored = profile.equipped.theme;
  const followSystem = profile.autoNightTheme;
  const dark = followSystem && osDarkMode;
  const naiwa = dark ? NAIWA_DARK_THEME : NAIWA_THEME;
  const frogPreview = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (frogPreview.current) return renderSkinPreviewCanvas(frogPreview.current, 'orb', 'naiwa', naiwa);
  }, [naiwa]);

  const featured = [
    { key: DEFAULT_THEME.id, selection: DEFAULT_THEME, palette: dark ? MINT_DARK_THEME : DEFAULT_THEME, name: DEFAULT_THEME.name, detail: '薄荷绿与雾蓝' },
    { key: MONO_THEME.id, selection: MONO_THEME, palette: MONO_THEME, name: MONO_THEME.name, detail: '纯黑白与清晰斜纹' },
    { key: 'soft', selection: 'soft', palette: dark ? SOFT_DARK_THEME : SOFT_LIGHT_THEME, name: '柔和模式', detail: '更少闪烁与碎裂动效' },
    { key: 'naiwa', selection: 'naiwa', palette: naiwa, name: '奶娃模式', detail: '布丁塔与会笑的奶蛙' },
  ] as const;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black tracking-tight">主题</h2>
          <p className="mt-1 text-xs leading-relaxed text-neutral-600">
            切换主题会应用该主题的默认搭配。之后可在外观工坊更换球体、特效和塔身纹理。
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="关闭主题"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/15 hover:bg-neutral-100">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3" aria-label="主要主题">
        {featured.map(({ key, selection, palette, name, detail }) => {
          const selected = key === active;
          const colors = resolveThemePalette(palette);
          return (
            <button type="button" key={key} aria-pressed={selected} onClick={() => onSelect(selection)}
              className="group cursor-pointer overflow-hidden rounded-2xl border border-black/15 text-left hover:border-black/50 aria-pressed:border-black aria-pressed:ring-1 aria-pressed:ring-black">
              <div className="flex h-[88px] flex-col items-center justify-end px-3 pb-2" style={{ backgroundColor: colors.bg }}>
                {key === 'naiwa' ? (
                  <canvas ref={frogPreview} aria-hidden="true" className="h-10 w-[63px]" />
                ) : (
                  <span aria-hidden="true" className="mb-2 h-5 w-5 rounded-full" style={{ backgroundColor: colors.fg }} />
                )}
                <div aria-hidden="true" className="grid w-full max-w-36 gap-0.5">
                  <div className="flex h-2 overflow-hidden rounded-sm border" style={{ borderColor: colors.fg }}>
                    <span className="w-2/3" style={{ backgroundColor: colors.slab }} />
                    <span className="flex-1" style={{ background: `repeating-linear-gradient(-45deg, ${colors.hazard} 0 1px, ${colors.hazardBg} 1px 4px)` }} />
                  </div>
                  <div className="h-2 rounded-sm border" style={{ backgroundColor: colors.slabAlt, borderColor: colors.fg }} />
                </div>
              </div>
              <div className="flex items-start justify-between gap-1 p-2.5">
                <div>
                  <div className="text-xs font-extrabold sm:text-sm">{name}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-neutral-600">{detail}</div>
                </div>
                {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              </div>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={followSystem}
        onClick={() => onToggleAutoNightTheme(!followSystem)}
        className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-black/10 p-3 text-left text-xs font-semibold hover:border-black/30 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <Moon className="h-4 w-4" aria-hidden="true" />
        <span className="flex-1">随系统切换夜间配色</span>
        <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full motion-safe:transition-colors ${followSystem ? 'bg-[#0A0A0A]' : 'bg-black/15'}`}>
          <span className={`absolute top-[3px] left-[3px] h-4.5 w-4.5 rounded-full bg-white shadow-xs motion-safe:transition-transform ${followSystem ? 'translate-x-5' : ''}`} />
        </span>
      </button>

      <details className="rounded-xl border border-black/10 px-3 py-2.5">
        <summary className="cursor-pointer text-sm font-bold">更多配色与自定义</summary>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[...THEME_PRESETS.filter((preset) => preset.id !== DEFAULT_THEME.id), ...sharedThemes].map((preset) => (
            <button key={preset.id} type="button" aria-pressed={active === preset.id} onClick={() => onSelect(preset)}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-black/15 p-2 text-left text-xs font-semibold hover:border-black/50 aria-pressed:border-black">
              <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: resolveThemePalette(preset).slab }} />
              {preset.name}
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {([['bg', '背景'], ['fg', '安全块与球体'], ['hazard', '危险斜纹']] as const).map(([field, label]) => (
            <label key={field} className="flex flex-col gap-1 text-xs font-semibold">
              {label}
              <input type="color" value={stored[field]}
                onChange={(event) => onSelect({ ...stored, id: 'custom', name: '自定义', [field]: event.target.value })} />
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
