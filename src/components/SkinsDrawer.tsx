import { Eye, Lock, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_THEME,
  FX_SKINS,
  getThemeLoadout,
  NAIWA_THEME,
  isSkinAllowedInSoftMode,
  ORB_SKINS,
  SOFT_LIGHT_THEME,
  TOWER_SKINS,
} from '../game/config';
import { renderSkinPreviewCanvas } from '../game/engine/CanvasRenderer';
import { cropSquareImage } from '../game/services/ImageUpload';
import type { CustomThemeConfig, PlayerProfile, SkinItem } from '../game/types';
import { DrawerShell } from './DrawerShell';

interface SkinsDrawerProps {
  profile: PlayerProfile;
  embedded?: boolean;
  onClose: () => void;
  onBuyOrEquip: (skinId: string) => void;
  onUploadOrbImage: (dataUrl: string | null) => void;
  onOpenThemes: () => void;
}

type CategoryTab = 'orb' | 'fx' | 'tower' | 'custom';

export function SkinsDrawer({
  profile,
  embedded = false,
  onClose,
  onBuyOrEquip,
  onUploadOrbImage,
  onOpenThemes,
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

  const loadout = getThemeLoadout(profile);
  const currentTheme = profile.naiwaMode ? NAIWA_THEME : softMode ? SOFT_LIGHT_THEME : loadout.theme || DEFAULT_THEME;

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) {
      const image = await cropSquareImage(file).catch(() => null);
      if (image) onUploadOrbImage(image);
    }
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
        <div className="rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)] whitespace-nowrap">
          碎晶 <strong className="font-mono-num text-sm text-[var(--fg)]">{profile.crystals}</strong>
        </div>
      }
      embedded={embedded}
      onClose={onClose}
    >
      {softMode && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-[var(--fg)]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--inv-bg)] text-[var(--inv-fg)]">
              <Eye className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-extrabold">柔和护眼模式生效中</div>
              <div className="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">
                可更换适合柔和模式的球体、特效和纹理。
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenThemes}
            className="shrink-0 cursor-pointer rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--fg)] transition-colors hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] whitespace-nowrap"
          >
            前往主题
          </button>
        </div>
      )}

      {/* 仅在外观工坊内展示碎晶余额与解锁进度 */}
      {embedded && (
        <div className="mb-4 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--muted)]">
            {tab === 'custom'
              ? '自定义图片与全局色彩方案'
              : `已解锁 ${unlockedCount} / ${items.length}`}
          </span>
          <div className="rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)] whitespace-nowrap">
            碎晶 <strong className="font-mono-num text-sm text-[var(--fg)]">{profile.crystals}</strong>
          </div>
        </div>
      )}

      {/* 四栏圆角分段切换（丝滑滑动指示胶囊） */}
      {(() => {
        const tabs = [
          { id: 'orb', label: '球体' },
          { id: 'fx', label: '特效' },
          { id: 'tower', label: '纹理' },
          { id: 'custom', label: '贴图' },
        ] as const;
        const activeIdx = Math.max(
          0,
          tabs.findIndex((t) => t.id === tab)
        );
        return (
          <div className="relative mb-5 grid grid-cols-4 rounded-2xl bg-[var(--surface-subtle)] p-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-xl bg-[var(--inv-bg)] shadow-[0_2px_10px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                    active ? 'text-[var(--inv-fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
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
            className="animate-subtab-in rounded-2xl border border-dashed border-[var(--hairline)] bg-[var(--surface)] p-6 text-center"
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-subtle)] text-[var(--fg)]">
              <Lock className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-extrabold text-[var(--fg)]">
              柔和模式暂停使用球体贴图
            </h3>
            <p className="mx-auto mt-1.5 max-w-[300px] text-xs leading-relaxed text-[var(--muted)]">
              切换主题后即可上传或装备球体贴图。
            </p>
            <button
              type="button"
              onClick={onOpenThemes}
              className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--inv-bg)] px-4 text-xs font-bold text-[var(--inv-fg)] transition-opacity hover:opacity-90"
            >
              前往主题
            </button>
          </div>
        ) : (
        <div key="custom" className="animate-subtab-in space-y-5">
          {/* 自定义图片球体卡片 */}
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--fg)]">自定义球体图片</h3>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  上传任意本地头像或图案，自动裁切为圆形球体并实时应用到局内
                </p>
              </div>
              <SkinPreview
                category="orb"
                skinId={loadout.customOrbImage ? 'custom_image' : loadout.orb}
                theme={currentTheme}
                customImage={loadout.customOrbImage}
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
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--inv-bg)] px-4 text-xs font-bold text-[var(--inv-fg)] transition-colors hover:opacity-90 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {loadout.customOrbImage ? '更换图片' : '上传球体图片'}
              </button>

              {loadout.customOrbImage && (
                <>
                  {loadout.orb !== 'custom_image' && (
                    <button
                      type="button"
                      onClick={() => onBuyOrEquip('custom_image')}
                      className="h-10 rounded-xl border border-[var(--fg)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--fg)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      使用此图片
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onUploadOrbImage(null)}
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--muted)] hover:border-[var(--fg)] hover:text-[var(--fg)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    清除
                  </button>
                </>
              )}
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
              softMode && !isSkinAllowedInSoftMode(item.category, loadout[item.category])
                ? item.category === 'orb'
                  ? 'classic'
                  : item.category === 'fx'
                  ? 'blocks'
                  : 'hatch'
                : loadout[item.category];
            const equipped = !lockedBySoftMode && effectiveEquippedId === item.id;
            const lockedByAch = !owned && Boolean(item.achievementId);
            const affordable = profile.crystals >= item.price;

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                  lockedBySoftMode
                    ? 'border-[var(--hairline)] bg-[var(--surface-subtle)] opacity-68'
                    : equipped
                    ? 'border-2 border-[var(--fg)] bg-[var(--surface-subtle)]'
                    : 'border-[var(--hairline)] bg-[var(--surface)] hover:border-[var(--fg)]/45'
                }`}
              >
                <div className="flex items-center gap-3">
                  <SkinPreview
                    category={item.category}
                    skinId={item.id}
                    theme={currentTheme}
                  />
                  <div className="min-w-0 flex-1 py-0.5">
                    <div className="flex items-baseline justify-between gap-1.5">
                      <h3 className="truncate text-sm leading-tight font-extrabold">{item.name}</h3>
                      {lockedBySoftMode ? (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--muted)] whitespace-nowrap">
                          <Lock className="h-2.5 w-2.5" />
                          柔和锁定
                        </span>
                      ) : equipped ? (
                        <span className="text-[11px] font-bold text-[var(--fg)] whitespace-nowrap">
                          使用中
                        </span>
                      ) : softMode ? (
                        <span className="rounded-md bg-[#E4F0EA] px-1.5 py-0.5 text-[10px] font-bold text-[var(--fg)] whitespace-nowrap">
                          柔和可用
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs leading-snug text-[var(--muted)]">
                      {item.desc}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5">
                  {lockedBySoftMode ? (
                    <div className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 text-center text-[11px] font-semibold text-[var(--muted)]">
                      <Lock className="h-3 w-3 shrink-0" />
                      <span>柔和模式已锁定高刺激特效</span>
                    </div>
                  ) : equipped ? (
                    <button
                      type="button"
                      disabled
                      className="h-9 w-full rounded-xl bg-[var(--inv-bg)] text-xs font-bold text-[var(--inv-fg)]"
                    >
                      已装备
                    </button>
                  ) : owned ? (
                    <button
                      type="button"
                      onClick={() => onBuyOrEquip(item.id)}
                      className="h-9 w-full rounded-xl border border-[var(--fg)] bg-[var(--surface)] text-xs font-bold text-[var(--fg)] transition-colors hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] cursor-pointer"
                    >
                      立即装备
                    </button>
                  ) : lockedByAch ? (
                    <div className="flex h-9 items-center justify-center rounded-xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 text-center text-[11px] font-medium text-[var(--muted)]">
                      {item.unlockHint}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => onBuyOrEquip(item.id)}
                      className={`h-9 w-full rounded-xl border text-xs font-bold transition-colors ${
                        affordable
                          ? 'border-[var(--fg)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--inv-bg)] hover:text-[var(--inv-fg)] cursor-pointer'
                          : 'cursor-not-allowed border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                      }`}
                    >
                      {item.price === 0 ? '免费装备' : affordable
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
      return renderSkinPreviewCanvas(ref.current, category, skinId, theme, customImage);
    }
  }, [category, skinId, theme, customImage]);

  return (
    <canvas
      ref={ref}
      className="aspect-[11/7] h-auto w-[76px] shrink-0 rounded-xl border border-[var(--hairline)] sm:w-[88px]"
      aria-hidden="true"
    />
  );
}
