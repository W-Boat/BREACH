import {
  Check,
  Clock,
  Crown,
  Flame,
  Layers,
  Shield,
  Star,
  Target,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { ACHIEVEMENTS } from '../game/config';
import { TOWER_EVENTS } from '../game/engine/TowerEvents';
import type { ProgressionStore } from '../game/services/ProgressionStore';
import type { AchievementDef, PlayerProfile } from '../game/types';
import { DrawerShell } from './DrawerShell';

interface AchievementsDrawerProps {
  profile: PlayerProfile;
  store: ProgressionStore;
  embedded?: boolean;
  onClose: () => void;
  onClaim: (achievementId: string) => void;
  onClaimAll: () => void;
}

type FilterTab = 'all' | 'depth' | 'skill' | 'mode' | 'career';

function BadgeEmblem({ icon, className }: { icon: AchievementDef['badgeIcon']; className?: string }) {
  switch (icon) {
    case 'crown':
      return <Crown className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'clock':
      return <Clock className={className} />;
    case 'layers':
    default:
      return <Layers className={className} />;
  }
}

/**
 * 典藏勋章风格成就殿堂：暗黑雕塑感已达成勋章卡 + 顶部总览进度卡 + 一键全部领取
 */
export function AchievementsDrawer({
  profile,
  store,
  embedded = false,
  onClose,
  onClaim,
  onClaimAll,
}: AchievementsDrawerProps) {
  const [filter, setFilter] = useState<FilterTab>('all');

  const unlockedTotal = profile.unlockedAchievements.length;
  const completionPct = Math.round((unlockedTotal / ACHIEVEMENTS.length) * 100);
  const claimableCount = profile.unlockedAchievements.filter(
    (id) => !profile.claimedAchievements.includes(id)
  ).length;

  const filtered = ACHIEVEMENTS.filter((a) =>
    filter === 'all' ? true : a.category === filter
  );

  const sorted = [...filtered].sort((a, b) => {
    const rank = (item: AchievementDef) => {
      const unlocked = profile.unlockedAchievements.includes(item.id);
      const claimed = profile.claimedAchievements.includes(item.id);
      if (unlocked && !claimed) return 0;
      if (unlocked && claimed) return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });

  return (
    <DrawerShell
      title="成就殿堂"
      subtitle="解锁黑曜勋章，赢取专属外观与大量碎晶"
      embedded={embedded}
      onClose={onClose}
    >
      {/* 顶部黑曜总览横幅卡片 */}
      <div className="mb-5 rounded-2xl bg-[var(--inv-bg)] p-5 text-[var(--inv-fg)] shadow-[0_12px_32px_rgba(10,10,10,0.18)]">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[var(--inv-fg)]/75">勋章收集进度</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-num text-3xl font-bold">{unlockedTotal}</span>
              <span className="font-mono-num text-sm text-[var(--inv-fg)]/75">
                / {ACHIEVEMENTS.length} 枚
              </span>
              <span className="ml-1 font-mono-num text-xs font-semibold text-[var(--inv-fg)]/75">
                ({completionPct}%)
              </span>
            </div>
          </div>

          {claimableCount > 0 ? (
            <button
              type="button"
              onClick={onClaimAll}
              className="h-10 rounded-xl bg-[var(--surface)] px-4 text-xs font-extrabold text-[var(--fg)] transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              一键领取全部（{claimableCount}）
            </button>
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--inv-fg)]/20 bg-[var(--inv-fg)]/10">
              <Crown className="h-5 w-5 text-[var(--inv-fg)]" />
            </div>
          )}
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--inv-fg)]/15">
          <div
            className="progress-bar-fill progress-bar-fill-inv h-full rounded-full bg-[var(--surface)]"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>

      {profile.seenTowerEvents.length > 0 && (
        <section aria-labelledby="achievement-event-history" className="mb-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3">
          <h3 id="achievement-event-history" className="text-sm font-extrabold">意外事件</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {profile.seenTowerEvents.map((id) => (
              <li key={id} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--surface-subtle)] px-2.5 text-sm font-semibold text-[var(--fg)]">
                <Check size={14} aria-hidden="true" />
                <s>{TOWER_EVENTS[id].title}</s>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 圆角分类筛选栏（丝滑滑动指示胶囊） */}
      {(() => {
        const tabs = [
          { id: 'all', label: '全部' },
          { id: 'depth', label: '深度' },
          { id: 'skill', label: '技巧' },
          { id: 'mode', label: '模式' },
          { id: 'career', label: '生涯' },
        ] as const;
        const activeIdx = Math.max(
          0,
          tabs.findIndex((t) => t.id === filter)
        );
        return (
          <div className="relative mb-4 grid grid-cols-5 rounded-2xl bg-[var(--surface-subtle)] p-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-xl bg-[var(--inv-bg)] shadow-[0_2px_10px_rgba(0,0,0,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: 'calc((100% - 8px) / 5)',
                transform: `translateX(${activeIdx * 100}%)`,
              }}
            />
            {tabs.map((t) => {
              const active = filter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id)}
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

      {/* 双列雕塑勋章卡片网格 */}
      <div key={filter} className="animate-subtab-in grid grid-cols-1 gap-3 sm:grid-cols-2">
        {sorted.map((ach) => {
          const unlocked = profile.unlockedAchievements.includes(ach.id);
          const claimed = profile.claimedAchievements.includes(ach.id);
          const target = store.getAchievementTarget(ach);
          const current = Math.min(target, store.getAchievementProgress(ach));
          const pct = Math.min(100, Math.round((current / target) * 100));
          const standard = !unlocked && profile.achievementMode === 'standard';
          const dailyDays = standard && ach.id === 'ach_daily_30';
          const description = dailyDays ? '在 3 个不同日期的今日同图里单局破 30 层'
            : standard && ach.id === 'ach_tutorial_beat' ? '单局得分达到上手引导目标的 3 倍'
            : standard && target !== ach.target ? ach.desc.replace(new RegExp(`(?<!\\d)${ach.target}(?!\\d)`), String(target))
            : ach.desc;

          return (
            <div
              key={ach.id}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                unlocked
                  ? 'border-[var(--fg)] bg-[var(--inv-bg)] text-[var(--inv-fg)] shadow-[0_8px_24px_rgba(10,10,10,0.16)]'
                  : 'border-[var(--hairline)] bg-[var(--surface)] text-[var(--fg)]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      unlocked
                        ? 'border-[var(--inv-fg)]/25 bg-[var(--surface)] text-[var(--fg)]'
                        : 'border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                    }`}
                  >
                    <BadgeEmblem icon={ach.badgeIcon} className="h-5 w-5" />
                  </div>

                  <span
                    className={`font-mono-num text-xs font-bold whitespace-nowrap ${
                      unlocked ? 'text-[var(--inv-fg)]/75' : 'text-[var(--muted)]'
                    }`}
                  >
                    +{ach.reward} 碎晶
                  </span>
                </div>

                <h3 className="mt-3 text-sm font-extrabold tracking-tight">
                  {ach.title}
                </h3>
                <p
                  className={`mt-1 text-xs leading-relaxed ${
                    unlocked ? 'text-[var(--inv-fg)]/75' : 'text-[var(--muted)]'
                  }`}
                >
                  {description}
                </p>
              </div>

              <div className="mt-4">
                {unlocked && !claimed ? (
                  <button
                    type="button"
                    onClick={() => onClaim(ach.id)}
                    className="h-9 w-full rounded-xl bg-[var(--surface)] text-xs font-extrabold text-[var(--fg)] transition-transform hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
                  >
                    领取 +{ach.reward} 碎晶
                  </button>
                ) : claimed ? (
                  <div className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[var(--inv-fg)]/20 bg-[var(--inv-fg)]/10 text-xs font-bold text-[var(--inv-fg)]/85">
                    <Check className="h-3.5 w-3.5" />
                    已收入囊中
                  </div>
                ) : (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between font-mono-num text-[11px] text-[var(--muted)]">
                      <span>
                        {current} / {target} {dailyDays ? '天' : ach.unit}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className="progress-bar-fill h-full rounded-full bg-[var(--inv-bg)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </DrawerShell>
  );
}
