import { Eye, Lock, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_THEME,
  FX_SKINS,
  isSkinAllowedInSoftMode,
  ORB_SKINS,
  SOFT_LIGHT_THEME,
  THEME_PRESETS,
  TOWER_SKINS,
} from '../game/config';
import { renderSkinPreviewCanvas } from '../game/engine/CanvasRenderer';
import type { CustomThemeConfig, PlayerProfile, SkinItem } from '../game/types';
import { DrawerShell } from './DrawerShell';

interface SkinsDrawerProps {
  profile: PlayerProfile;
  embedded?: boolean;
  onClose: () => void;
  onBuyOrEquip: (skinId: string) => void;
  onUpdateTheme: (theme: CustomThemeConfig) => void;
  onUploadOrbImage: (dataUrl: string | null) => void;
  onToggleSoftMode?: (enabled: boolean) => void;
}

type CategoryTab = 'orb' | 'fx' | 'tower' | 'custom';

export function SkinsDrawer({
  profile,
  embedded = false,
  onClose,
  onBuyOrEquip,
  onUpdateTheme,
  onUploadOrbImage,
  onToggleSoftMode,
}: SkinsDrawerProps) {
  const [tab, setTab] = useState<CategoryTab>('orb');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const softMode = profile.softMode === true;

  const items: SkinItem[] =
    tab === 'orb' ? ORB_SKINS : tab === 'fx' ? FX_SKINS : TOWER_SKINS;

  const unlockedCount =
    tab === 'custom'
      ? profile.unlockedSkins.length
      : items.filter((i) => profile.unlockedSkins.includes(i.id)).length;

  const currentTheme = softMode ? SOFT_LIGHT_THEME : profile.equipped.theme || DEFAULT_THEME;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // 居中裁剪并压缩为 128x128 轻量 DataURL，适配本地存储
        const size = 128;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = off.toDataURL('image/webp', 0.86);
        onUploadOrbImage(dataUrl);
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <DrawerShell
      title="外观工坊"
      subtitle={
        tab === 'custom'
          ? '自由定制球体图片与全局配色方案'
          : `已解锁 ${unlockedCount} / ${items.length}`
      }
      rightMeta={
        <div className="rounded-xl bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-600 whitespace-nowrap">
          碎晶 <strong className="font-mono-num text-sm text-[#0A0A0A]">{profile.crystals}</strong>
        </div>
      }
      embedded={embedded}
      onClose={onClose}
    >
      {/* 柔和模式锁止提示横幅：保护视力，自动锁止高刺激特效与花哨外观 */}
      {softMode && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#2D4654]/20 bg-[#EDF4F0] px-3.5 py-2.5 text-[#1F3542]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2D4654] text-white">
              <Eye className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-extrabold">柔和护眼模式生效中</div>
              <div className="mt-0.5 text-[11px] leading-snug text-[#466170]">
                已锁定高刺激碎裂特效、花哨纹理与自定义配色，仅保留清爽利落款
              </div>
            </div>
          </div>
          {onToggleSoftMode && (
            <button
              type="button"
              onClick={() => onToggleSoftMode(false)}
              className="shrink-0 cursor-pointer rounded-xl border border-[#2D4654]/30 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#1F3542] transition-colors hover:bg-[#2D4654] hover:text-white whitespace-nowrap"
            >
              关闭柔和
            </button>
          )}
        </div>
      )}

      {/* 仅在外观工坊内展示碎晶余额与解锁进度 */}
      {embedded && (
        <div className="mb-4 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-neutral-500">
            {tab === 'custom'
              ? '自定义图片与全局色彩方案'
              : `已解锁 ${unlockedCount} / ${items.length}`}
          </span>
          <div className="rounded-xl bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-600 whitespace-nowrap">
            碎晶 <strong className="font-mono-num text-sm text-[#0A0A0A]">{profile.crystals}</strong>
          </div>
        </div>
      )}

      {/* 四栏圆角分段切换（丝滑滑动指示胶囊） */}
      {(() => {
        const tabs = [
          { id: 'orb', label: '球体' },
          { id: 'fx', label: '特效' },
          { id: 'tower', label: '纹理' },
          { id: 'custom', label: '自定义' },
        ] as const;
        const activeIdx = Math.max(
          0,
          tabs.findIndex((t) => t.id === tab)
        );
        return (
          <div className="relative mb-5 grid grid-cols-4 rounded-2xl bg-neutral-100 p-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-xl bg-[#0A0A0A] shadow-[0_2px_10px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: 'calc((100% - 8px) / 4)',
                transform: `translateX(${activeIdx * 100}%)`,
              }}
            />
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`relative z-10 h-9 rounded-xl text-xs font-bold transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                    active ? 'text-white' : 'text-neutral-600 hover:text-[#0A0A0A]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        );
      })()}

      {tab === 'custom' ? (
        softMode ? (
          <div
            key="custom-soft-locked"
            className="animate-subtab-in rounded-2xl border border-dashed border-[#2D4654]/30 bg-[#F2F6F4] p-6 text-center"
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2D4654]/12 text-[#2D4654]">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-extrabold text-[#1F3542]">
              柔和模式下已锁定自定义主题与球体贴图
            </h3>
            <p className="mx-auto mt-1.5 max-w-[300px] text-xs leading-relaxed text-[#4C6573]">
              为避免高反差配色与复杂图案造成视觉刺激，柔和模式自动采用专属「清雾柔和 / 静夜柔和」清爽主题。
            </p>
            {onToggleSoftMode && (
              <button
                type="button"
                onClick={() => onToggleSoftMode(false)}
                className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#2D4654] px-4 text-xs font-bold text-white transition-opacity hover:opacity-90"
              >
                关闭柔和模式以自由定制
              </button>
            )}
          </div>
        ) : (
        <div key="custom" className="animate-subtab-in space-y-5">
          {/* 自定义图片球体卡片 */}
          <div className="rounded-2xl border border-black/12 bg-neutral-50/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#0A0A0A]">自定义球体图片</h3>
                <p className="mt-0.5 text-xs text-neutral-500">
                  上传任意本地头像或图案，自动裁切为圆形球体并实时应用到局内
                </p>
              </div>
              <SkinPreview
                category="orb"
                skinId={profile.equipped.customOrbImage ? 'custom_image' : profile.equipped.orb}
                theme={currentTheme}
                customImage={profile.equipped.customOrbImage}
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0A0A0A] px-4 text-xs font-bold text-white transition-colors hover:bg-neutral-800 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {profile.equipped.customOrbImage ? '更换图片' : '上传球体图片'}
              </button>

              {profile.equipped.customOrbImage && (
                <>
                  {profile.equipped.orb !== 'custom_image' && (
                    <button
                      type="button"
                      onClick={() => onBuyOrEquip('custom_image')}
                      className="h-10 rounded-xl border border-[#0A0A0A] bg-white px-3.5 text-xs font-bold text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                    >
                      使用此图片
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onUploadOrbImage(null)}
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-black/15 bg-white px-3 text-xs font-semibold text-neutral-600 hover:border-[#0A0A0A] hover:text-[#0A0A0A] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    清除
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 精选配色方案 */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#0A0A0A]">预设色彩方案</h3>
              <button
                type="button"
                onClick={() => onUpdateTheme({ ...DEFAULT_THEME })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-[#0A0A0A] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                恢复经典黑白
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {THEME_PRESETS.map((preset) => {
                const active =
                  currentTheme.bg.toLowerCase() === preset.bg.toLowerCase() &&
                  currentTheme.fg.toLowerCase() === preset.fg.toLowerCase() &&
                  currentTheme.hazard.toLowerCase() === preset.hazard.toLowerCase();

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateTheme({ ...preset })}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-2 border-[#0A0A0A] bg-neutral-50'
                        : 'border-black/12 bg-white hover:border-black/40'
                    }`}
                  >
                    <span className="text-xs font-bold text-[#0A0A0A] truncate">
                      {preset.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="h-4 w-4 rounded-full border border-black/20"
                        style={{ backgroundColor: preset.bg }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-black/20"
                        style={{ backgroundColor: preset.fg }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-black/20"
                        style={{ backgroundColor: preset.hazard }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 自由调色板 */}
          <div className="rounded-2xl border border-black/12 bg-white p-4">
            <h3 className="text-sm font-extrabold text-[#0A0A0A]">自由配色调整</h3>
            <p className="mt-0.5 text-xs text-neutral-500">
              自定义背景、黑块主色与危险斜纹颜色，狂热反色时自动反转主背景
            </p>
            <div className="mt-3.5 grid grid-cols-3 gap-3">
              <ColorPickerBox
                label="背景色"
                value={currentTheme.bg}
                onChange={(val) =>
                  onUpdateTheme({ ...currentTheme, id: 'custom', name: '自定义', bg: val })
                }
              />
              <ColorPickerBox
                label="黑块与球体"
                value={currentTheme.fg}
                onChange={(val) =>
                  onUpdateTheme({ ...currentTheme, id: 'custom', name: '自定义', fg: val })
                }
              />
              <ColorPickerBox
                label="危险斜纹色"
                value={currentTheme.hazard}
                onChange={(val) =>
                  onUpdateTheme({ ...currentTheme, id: 'custom', name: '自定义', hazard: val })
                }
              />
            </div>
          </div>
        </div>
        )
      ) : (
        <div key={tab} className="animate-subtab-in grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => {
            const owned = profile.unlockedSkins.includes(item.id);
            const lockedBySoftMode =
              softMode && !isSkinAllowedInSoftMode(item.category, item.id);
            const effectiveEquippedId =
              softMode && !isSkinAllowedInSoftMode(item.category, profile.equipped[item.category])
                ? item.category === 'orb'
                  ? 'classic'
                  : item.category === 'fx'
                  ? 'blocks'
                  : 'hatch'
                : profile.equipped[item.category];
            const equipped = !lockedBySoftMode && effectiveEquippedId === item.id;
            const lockedByAch = !owned && Boolean(item.achievementId);
            const affordable = profile.crystals >= item.price;

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                  lockedBySoftMode
                    ? 'border-black/10 bg-neutral-50/70 opacity-68'
                    : equipped
                    ? 'border-2 border-[#0A0A0A] bg-neutral-50/90'
                    : 'border-black/12 bg-white hover:border-black/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  <SkinPreview
                    category={item.category}
                    skinId={item.id}
                    theme={currentTheme}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-sm font-extrabold">{item.name}</h3>
                      {lockedBySoftMode ? (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-black/8 px-1.5 py-0.5 text-[10px] font-bold text-neutral-600 whitespace-nowrap">
                          <Lock className="h-2.5 w-2.5" />
                          柔和锁定
                        </span>
                      ) : equipped ? (
                        <span className="text-[11px] font-bold text-[#0A0A0A] whitespace-nowrap">
                          使用中
                        </span>
                      ) : softMode ? (
                        <span className="rounded-md bg-[#E4F0EA] px-1.5 py-0.5 text-[10px] font-bold text-[#2D4654] whitespace-nowrap">
                          柔和可用
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                      {item.desc}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5">
                  {lockedBySoftMode ? (
                    <div className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-dashed border-black/20 bg-neutral-100/80 px-2 text-center text-[11px] font-semibold text-neutral-500">
                      <Lock className="h-3 w-3 shrink-0" />
                      <span>柔和模式已锁定高刺激特效</span>
                    </div>
                  ) : equipped ? (
                    <button
                      type="button"
                      disabled
                      className="h-9 w-full rounded-xl bg-[#0A0A0A] text-xs font-bold text-white"
                    >
                      已装备
                    </button>
                  ) : owned ? (
                    <button
                      type="button"
                      onClick={() => onBuyOrEquip(item.id)}
                      className="h-9 w-full rounded-xl border border-[#0A0A0A] bg-white text-xs font-bold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white cursor-pointer"
                    >
                      立即装备
                    </button>
                  ) : lockedByAch ? (
                    <div className="flex h-9 items-center justify-center rounded-xl border border-dashed border-black/25 bg-neutral-50 px-2 text-center text-[11px] font-medium text-neutral-600">
                      {item.unlockHint}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => onBuyOrEquip(item.id)}
                      className={`h-9 w-full rounded-xl border text-xs font-bold transition-colors ${
                        affordable
                          ? 'border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white cursor-pointer'
                          : 'cursor-not-allowed border-black/10 bg-neutral-100 text-neutral-400'
                      }`}
                    >
                      {affordable
                        ? `解锁并使用 · ${item.price} 碎晶`
                        : `需 ${item.price} 碎晶（当前不足）`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DrawerShell>
  );
}

function ColorPickerBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5 rounded-xl border border-black/12 bg-neutral-50 p-2.5 cursor-pointer hover:border-[#0A0A0A]">
      <span className="text-[11px] font-semibold text-neutral-600">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-7 cursor-pointer rounded-lg border-0 bg-transparent p-0"
        />
        <span className="font-mono-num text-[11px] font-bold uppercase text-[#0A0A0A]">
          {value}
        </span>
      </div>
    </label>
  );
}

function SkinPreview({
  category,
  skinId,
  theme,
  customImage = null,
}: {
  category: 'orb' | 'fx' | 'tower';
  skinId: string;
  theme: CustomThemeConfig;
  customImage?: string | null;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      renderSkinPreviewCanvas(ref.current, category, skinId, theme, customImage);
    }
  }, [category, skinId, theme, customImage]);

  return (
    <canvas
      ref={ref}
      className="h-[56px] w-[88px] shrink-0 rounded-xl border border-black/12"
      aria-hidden="true"
    />
  );
}
