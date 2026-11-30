import { getRankTitle, MODE_LIST } from '../game/config';
import type { PlayerProfile } from '../game/types';
import { DrawerShell } from './DrawerShell';

interface StatsDrawerProps {
  profile: PlayerProfile;
  embedded?: boolean;
  onClose: () => void;
}

export function StatsDrawer({ profile, embedded = false, onClose }: StatsDrawerProps) {
  const s = profile.stats;
  const bestOverall = Math.max(
    s.bestDepthByMode.daily,
    s.bestDepthByMode.endless,
    s.bestDepthByMode.blitz,
    s.dailyBestDepth
  );
  const currentRank = getRankTitle(bestOverall);
  const avgDepth = s.totalRuns > 0 ? Math.round(s.totalDepth / s.totalRuns) : 0;

  const trendRuns = [...profile.recentRuns].slice(0, 15).reverse();
  const maxTrend = Math.max(20, ...trendRuns.map((r) => r.depth));

  return (
    <DrawerShell
      title="生涯战绩"
      subtitle={`${profile.nickname} · ${currentRank}`}
      embedded={embedded}
      onClose={onClose}
    >
      {/* 顶部四张圆角汇总卡 */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatCard label="累计破层" value={`${s.totalDepth}`} dark />
        <StatCard label="挑战局数" value={`${s.totalRuns}`} />
        <StatCard label="最高连击" value={`${s.bestCombo}`} />
        <StatCard label="场均深度" value={`${avgDepth} 层`} />
      </div>

      {/* 各模式最高纪录 */}
      <div className="mt-5">
        <h3 className="text-xs font-extrabold tracking-[0.04em] text-[var(--muted)]">
          各模式最佳成绩
        </h3>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <ModeBestCard label="无尽破层" value={`${s.bestDepthByMode.endless} 层`} sub="芯片构筑" />
          <ModeBestCard label="今日同图" value={`${s.dailyBestDepth} 层`} sub={`连胜 ${s.dailyStreak} 天`} />
          <ModeBestCard label="极速六十秒" value={`${s.bestDepthByMode.blitz} 层`} sub="限时冲刺" />
          <ModeBestCard label="节拍试炼" value={`第 ${s.highestStageCleared} 关`} sub="已通关卡" />
        </div>
      </div>

      {/* 技巧细项卡片 */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-subtle)] px-4 py-3 text-xs text-[var(--muted)]">
        <span>
          擦边 <strong className="font-mono-num text-[var(--fg)]">{s.totalNearMiss}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          狂热 <strong className="font-mono-num text-[var(--fg)]">{s.totalOverdrives}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          星标 <strong className="font-mono-num text-[var(--fg)]">{s.totalStars}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          重砸 <strong className="font-mono-num text-[var(--fg)]">{s.totalCrits}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          护盾救命 <strong className="font-mono-num text-[var(--fg)]">{s.totalShieldSaves}</strong>
        </span>
      </div>

      {/* 近期走势折线图 */}
      <div className="mt-5">
        <div className="flex items-baseline justify-between">
          <h3 className="text-xs font-extrabold tracking-[0.04em] text-[var(--muted)]">
            近期破层走势
          </h3>
          <span className="font-mono-num text-[11px] text-[var(--muted)]">
            最近 {trendRuns.length} 局
          </span>
        </div>

        {trendRuns.length < 2 ? (
          <div className="mt-2.5 rounded-2xl border border-dashed border-[var(--hairline)] py-7 text-center text-xs text-[var(--muted)]">
            完成至少 2 局后生成破层走势曲线
          </div>
        ) : (
          <div className="mt-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3.5">
            <svg viewBox="0 0 360 100" className="h-24 w-full" aria-label="近期破层深度走势">
              <line x1="8" y1="88" x2="352" y2="88" stroke="#D4D4D4" strokeWidth="1" />
              <line x1="8" y1="48" x2="352" y2="48" stroke="#E5E5E5" strokeDasharray="4 4" strokeWidth="1" />
              <polyline
                fill="none"
                stroke="#0A0A0A"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={trendRuns
                  .map((r, i) => {
                    const x = 12 + (i / (trendRuns.length - 1)) * 336;
                    const y = 86 - (r.depth / maxTrend) * 72;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ')}
              />
              {trendRuns.map((r, i) => {
                const x = 12 + (i / (trendRuns.length - 1)) * 336;
                const y = 86 - (r.depth / maxTrend) * 72;
                return <circle key={r.id} cx={x} cy={y} r="3.2" fill="#0A0A0A" />;
              })}
            </svg>
          </div>
        )}
      </div>

      {/* 近期对局记录 */}
      <div className="mt-5">
        <h3 className="text-xs font-extrabold tracking-[0.04em] text-[var(--muted)]">
          近期对局记录
        </h3>
        {profile.recentRuns.length === 0 ? (
          <div className="mt-2.5 rounded-2xl border border-dashed border-[var(--hairline)] py-6 text-center text-xs text-[var(--muted)]">
            暂无对局记录，立刻开始第一局破层
          </div>
        ) : (
          <div className="mt-2.5 space-y-2">
            {profile.recentRuns.slice(0, 10).map((run) => {
              const modeName =
                run.mode === 'stage'
                  ? `试炼第 ${run.stageNumber || 1} 关`
                  : MODE_LIST.find((m) => m.id === run.mode)?.name || '破层';
              const timeStr = new Date(run.timestamp).toLocaleTimeString('zh-CN', {
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <div
                  key={run.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-[var(--fg)] whitespace-nowrap">
                      {modeName}
                    </span>
                    <span className="text-[var(--muted)]">·</span>
                    <span className="font-mono-num text-[var(--muted)]">{timeStr}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono-num shrink-0">
                    <span className="font-bold text-[var(--fg)]">{run.depth} 层</span>
                    <span className="text-[var(--muted)]">{run.maxCombo} 连击</span>
                    <span className="text-[var(--muted)]">+{run.crystalsEarned} 碎晶</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DrawerShell>
  );
}

function StatCard({
  label,
  value,
  dark = false,
}: {
  label: string;
  value: string;
  dark?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-3.5 text-center ${
        dark
          ? 'border-[var(--fg)] bg-[var(--inv-bg)] text-[var(--inv-fg)]'
          : 'border-[var(--hairline)] bg-[var(--surface)] text-[var(--fg)]'
      }`}
    >
      <div className={`text-[11px] font-medium ${dark ? 'text-[var(--inv-fg)]/75' : 'text-[var(--muted)]'}`}>
        {label}
      </div>
      <div className="mt-1 font-mono-num text-lg font-bold">{value}</div>
    </div>
  );
}

function ModeBestCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-3">
      <div className="text-[11px] font-medium text-[var(--muted)]">{label}</div>
      <div className="mt-1 font-mono-num text-base font-bold text-[var(--fg)]">{value}</div>
      <div className="mt-0.5 text-[11px] text-[var(--muted)]">{sub}</div>
    </div>
  );
}
