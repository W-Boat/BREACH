import { Calendar, Check, Lock, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LEVEL_SIX } from '../game/engine/TowerMechanics';
import { getStageConfig } from '../game/config';
import { getTodayInfo } from '../game/prng';
import type { PlayerProfile, RotationMod } from '../game/types';
import { DrawerShell } from './DrawerShell';

interface MissionsDrawerProps {
  profile: PlayerProfile;
  embedded?: boolean;
  initialTab?: 'missions' | 'stages';
  onClose: () => void;
  onClaimMission: (missionId: string) => void;
  onStartStage: (stageNumber: number) => void;
  onOpenSpecial: () => void;
}

function getModLabel(mod: RotationMod | 'mixed'): string {
  switch (mod) {
    case 'steady':
      return '匀速';
    case 'pulse':
      return '脉冲';
    case 'pause':
      return '急停';
    case 'oscillate':
      return '钟摆';
    default:
      return '全混编';
  }
}

export function MissionsDrawer({
  profile,
  embedded = false,
  initialTab = 'missions',
  onClose,
  onClaimMission,
  onStartStage,
  onOpenSpecial,
}: MissionsDrawerProps) {
  const [tab, setTab] = useState<'missions' | 'stages'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const today = getTodayInfo();
  const maxUnlockedStage = profile.trialCleared + 1;
  const displayStageCount = Math.max(18, Math.ceil((maxUnlockedStage + 3) / 6) * 6);
  const currentStageCfg = getStageConfig(maxUnlockedStage, Boolean(profile.geniusEnabled && profile.difficulty >= LEVEL_SIX));

  return (
    <DrawerShell
      title="每日悬赏与试炼"
      subtitle={`${today.display} · 连续打卡 ${profile.stats.dailyStreak} 天`}
      embedded={embedded}
      onClose={onClose}
    >
      {/* 圆角双栏切换（丝滑滑动胶囊） */}
      <div className="relative mb-4 grid grid-cols-2 rounded-2xl bg-[var(--surface-subtle)] p-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-xl bg-[var(--inv-bg)] shadow-[0_2px_10px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            width: 'calc((100% - 8px) / 2)',
            transform: `translateX(${tab === 'stages' ? 100 : 0}%)`,
          }}
        />
        <button
          type="button"
          onClick={() => setTab('missions')}
          className={`relative z-10 h-9 rounded-xl text-xs font-bold transition-colors duration-200 cursor-pointer ${
            tab === 'missions' ? 'text-[var(--inv-fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
          }`}
        >
          今日悬赏（3 项）
        </button>
        <button
          type="button"
          onClick={() => setTab('stages')}
          className={`relative z-10 h-9 rounded-xl text-xs font-bold transition-colors duration-200 cursor-pointer ${
            tab === 'stages' ? 'text-[var(--inv-fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
          }`}
        >
          节拍试炼选关
        </button>
      </div>

      {tab === 'missions' ? (
        <div key="missions" className="animate-subtab-in space-y-3">
          {/* 悬赏日期与连续打卡条（迁入页面内部） */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--fg)]">
              <Calendar className="h-3.5 w-3.5 opacity-75" />
              <span className="font-mono-num">{today.display}</span>
              <span className="font-semibold text-[var(--muted)]">· 今日悬赏</span>
            </span>
            <span className="font-mono-num rounded-lg bg-[var(--inv-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--inv-fg)]">
              连续打卡 {profile.stats.dailyStreak} 天
            </span>
          </div>

          {profile.missions.map((m) => {
            const done = m.progress >= m.def.target;
            const pct = Math.min(100, Math.round((m.progress / m.def.target) * 100));
            return (
              <div
                key={m.def.id}
                className={`flex items-center justify-between gap-4 rounded-2xl border p-4 transition-all ${
                  done && !m.claimed
                    ? 'border-[var(--fg)] bg-[var(--surface-subtle)] shadow-[0_6px_18px_rgba(10,10,10,0.08)]'
                    : 'border-[var(--hairline)] bg-[var(--surface)]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-sm font-extrabold text-[var(--fg)]">{m.def.title}</h3>
                    <span className="font-mono-num text-xs font-semibold text-[var(--muted)]">
                      +{m.def.reward} 碎晶
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2.5">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className="progress-bar-fill h-full rounded-full bg-[var(--inv-bg)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[11px] font-medium text-[var(--muted)] whitespace-nowrap">
                      {m.progress} / {m.def.target}
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  {done && !m.claimed ? (
                    <button
                      type="button"
                      onClick={() => onClaimMission(m.def.id)}
                      className="h-9 rounded-xl bg-[var(--inv-bg)] px-4 text-xs font-extrabold text-[var(--inv-fg)] transition-transform hover:opacity-90 active:scale-[0.98] cursor-pointer whitespace-nowrap"
                    >
                      领取
                    </button>
                  ) : m.claimed ? (
                    <span className="rounded-xl bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)] whitespace-nowrap">
                      已完成
                    </span>
                  ) : (
                    <span className="font-mono-num text-xs font-semibold text-[var(--muted)] whitespace-nowrap">
                      {pct}%
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div key="stages" className="animate-subtab-in">
          <button type="button" onClick={onOpenSpecial}
            className="arcade-key mb-4 flex min-h-10 w-full cursor-pointer items-center justify-between border-[var(--hairline)] bg-[var(--surface)] px-3 text-xs font-bold">
            特殊玩法 · 轮换特供 <Play size={14} aria-hidden="true" />
          </button>
          {/* 顶部当前试炼关卡横幅卡 */}
          <div className="mb-4 flex items-center justify-between gap-4 rounded-2xl bg-[var(--inv-bg)] p-4 text-[var(--inv-fg)] shadow-[0_10px_28px_rgba(10,10,10,0.16)]">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[var(--inv-fg)]/75">
                已通关 {profile.trialCleared} 关 · 下一目标
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono-num text-2xl font-black tracking-tight">
                  第 {String(maxUnlockedStage).padStart(2, '0')} 关
                </span>
                <span className="truncate text-xs font-semibold text-[var(--inv-fg)]/75">
                  {currentStageCfg.name}
                </span>
              </div>
              <div className="mt-1 font-mono-num text-[11px] text-[var(--inv-fg)]/75">
                目标 {currentStageCfg.targetDepth} 层 · {currentStageCfg.specialRule ? currentStageCfg.ruleDesc : `${getModLabel(currentStageCfg.preferredMod)}节奏`} · 首通 +{currentStageCfg.reward} 碎晶
              </div>
            </div>

            <button
              type="button"
              onClick={() => onStartStage(maxUnlockedStage)}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--surface)] px-4 text-xs font-extrabold text-[var(--fg)] transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              立即挑战
            </button>
          </div>

          {/* 清晰大号关卡矩阵 */}
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {Array.from({ length: displayStageCount }, (_, i) => i + 1).map((n) => {
              const cfg = getStageConfig(n, Boolean(profile.geniusEnabled && profile.difficulty >= LEVEL_SIX));
              const cleared = n <= profile.trialCleared;
              const unlocked = n <= maxUnlockedStage;
              const isCurrent = n === maxUnlockedStage;

              return (
                <button
                  key={n}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onStartStage(n)}
                  className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-all ${
                    isCurrent
                      ? 'border-[var(--fg)] bg-[var(--inv-bg)] text-[var(--inv-fg)] shadow-[0_8px_20px_rgba(10,10,10,0.18)] cursor-pointer'
                      : cleared
                      ? 'border-[var(--hairline)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--fg)] hover:bg-[var(--surface-subtle)] cursor-pointer'
                      : 'cursor-not-allowed border-[var(--hairline)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-mono-num text-lg font-black leading-none tracking-tight">
                      {String(n).padStart(2, '0')}
                    </span>
                    {cleared ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--fg)]">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : isCurrent ? (
                      <span className="rounded-md bg-[var(--surface)] px-1.5 py-0.5 text-[9px] font-extrabold text-[var(--fg)]">
                        当前
                      </span>
                    ) : (
                      <Lock className="h-3.5 w-3.5 opacity-45" />
                    )}
                  </div>
                  <div className="mt-2 truncate w-full text-[11px] font-bold">
                    {cfg.name.split(' · ')[0]}
                  </div>
                  <div className="mt-0.5 flex w-full items-center justify-between font-mono-num text-[10px] opacity-70">
                    <span>{cfg.targetDepth} 层</span>
                    <span>{cfg.specialRule ? '特供' : getModLabel(cfg.preferredMod)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </DrawerShell>
  );
}
