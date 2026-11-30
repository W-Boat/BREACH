import { useEffect, useState } from 'react';
import { getDifficultyProfile, isSpecialMode, MODE_LIST } from '../game/config';
import type { BackendAdapter, GameMode, LeaderboardEntry, PlayerProfile } from '../game/types';
import { DrawerShell } from './DrawerShell';

interface LeaderboardDrawerProps {
  initialMode: GameMode;
  profile: PlayerProfile;
  backend: BackendAdapter;
  embedded?: boolean;
  onClose: () => void;
  onUpdateNickname: (name: string) => void;
}

const RANKED_MODES = MODE_LIST.filter((mode) => !isSpecialMode(mode.id));
const MEDAL_STYLES: Record<number, string> = {
  1: 'bg-[#F3D471] text-[#573B00]',
  2: 'bg-[#DBE3ED] text-[#364357]',
  3: 'bg-[#EBC6A5] text-[#684122]',
};

export function LeaderboardDrawer({
  initialMode,
  profile,
  backend,
  embedded = false,
  onClose,
  onUpdateNickname,
}: LeaderboardDrawerProps) {
  const [mode, setMode] = useState<GameMode>(isSpecialMode(initialMode) ? 'endless' : initialMode);
  const [sameDifficulty, setSameDifficulty] = useState(false);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.nickname);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    void backend.fetchLeaderboard(mode, profile, sameDifficulty ? profile.difficulty : undefined).then((list) => {
      if (!active) return;
      setEntries(list);
      setStatus('ready');
    }).catch(() => {
      if (!active) return;
      setEntries([]);
      setStatus('failed');
    });
    return () => {
      active = false;
    };
  }, [mode, profile, backend, sameDifficulty]);

  const self = status === 'ready' ? entries.find((entry) => entry.isSelf) : undefined;
  const stage = mode === 'stage';

  return (
    <DrawerShell title="排行榜" embedded={embedded} onClose={onClose}>
      <div role="group" aria-label="排行榜玩法" className="mb-3 grid grid-cols-4 rounded-xl bg-[var(--surface-subtle)] p-1">
        {RANKED_MODES.map((item) => (
          <button key={item.id} type="button" aria-pressed={mode === item.id} onClick={() => setMode(item.id)}
            className="h-9 cursor-pointer rounded-lg text-xs font-extrabold whitespace-nowrap text-[var(--muted)] transition-colors hover:text-[var(--fg)] aria-pressed:bg-[var(--inv-bg)] aria-pressed:text-[var(--inv-fg)]">
            {item.shortName}
          </button>
        ))}
      </div>

      <div role="group" aria-label="难度比较" className="mb-3 grid grid-cols-2 rounded-xl bg-[var(--surface-subtle)] p-1">
        {[false, true].map((same) => (
          <button key={String(same)} type="button" aria-pressed={sameDifficulty === same}
            onClick={() => setSameDifficulty(same)}
            className="h-8 cursor-pointer rounded-lg text-xs font-bold text-[var(--muted)] aria-pressed:bg-[var(--inv-bg)] aria-pressed:text-[var(--inv-fg)]">
            {same ? `同难度 · ${profile.difficulty}` : '跨难度'}
          </button>
        ))}
      </div>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-0.5">
        <div className="flex min-w-0 items-baseline gap-1.5 text-xs">
          <span className="font-semibold text-[var(--muted)]">{backend.modeLabel}</span>
          {self && <span className="font-mono-num whitespace-nowrap font-bold">我 #{self.rank}</span>}
        </div>
        {editingName ? (
          <form className="flex min-w-0 items-center gap-1" onSubmit={(event) => {
            event.preventDefault();
            if (nameDraft.trim()) onUpdateNickname(nameDraft.trim());
            setEditingName(false);
          }}>
            <input autoFocus type="text" maxLength={12} value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)} aria-label="修改挑战者代号"
              className="h-8 w-24 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2 text-xs font-bold" />
            <button type="submit" className="h-8 cursor-pointer rounded-lg bg-[var(--inv-bg)] px-2 text-xs font-bold text-[var(--inv-fg)]">
              保存
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => {
            setNameDraft(profile.nickname);
            setEditingName(true);
          }} className="min-h-8 cursor-pointer rounded-lg border border-[var(--hairline)] px-2 text-xs font-bold hover:bg-[var(--surface-subtle)]">
            改名
          </button>
        )}
      </div>

      {status !== 'ready' || entries.length === 0 ? (
        <p role="status" className="py-10 text-center text-xs text-[var(--muted)]">
          {status === 'loading' ? '正在加载榜单…' : status === 'failed' ? '榜单加载失败' : '暂无排行'}
        </p>
      ) : (
        <div className="space-y-3">
          <ol aria-label="前三名领奖台" className="grid grid-cols-3 items-end gap-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-2 sm:gap-2">
            {entries.slice(0, 3).map((entry) => (
              <li key={entry.playerId} className="min-w-0 text-center"
                style={{ gridColumn: entry.rank === 1 ? 2 : entry.rank === 2 ? 1 : 3, gridRow: 1 }}>
                <div className="truncate text-xs font-extrabold" title={entry.nickname}>{entry.nickname}</div>
                <div className="font-mono-num truncate text-xs font-bold" title={`${entry.score} 分`}>{entry.score.toLocaleString('zh-CN')}</div>
                <div className={`font-mono-num mt-1.5 grid place-items-center rounded-t-md font-black ${MEDAL_STYLES[entry.rank]} ${entry.rank === 1 ? 'h-14 text-xl' : entry.rank === 2 ? 'h-11 text-base' : 'h-9 text-sm'}`}>
                  {entry.rank}
                </div>
              </li>
            ))}
          </ol>
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--surface)]">
            <table className="w-full table-fixed border-collapse text-xs">
              <caption className="sr-only">{RANKED_MODES.find((item) => item.id === mode)?.name}排名</caption>
              <thead className="sticky top-0 z-10 bg-[var(--surface)] text-[11px] font-bold text-[var(--muted)]">
                <tr className="border-b border-[var(--hairline)]">
                  <th scope="col" className="w-11 py-2.5 text-center sm:w-14">名次</th>
                  <th scope="col" className="px-2 py-2.5 text-left">玩家</th>
                  <th scope="col" className="w-[15%] py-2.5 text-right">{stage ? '关卡' : '层数'}</th>
                  {!sameDifficulty && <th scope="col" className="w-[16%] py-2.5 text-right">难度</th>}
                  <th scope="col" aria-sort="descending" className="w-[22%] py-2.5 pr-2.5 pl-1 text-right sm:pr-4">分数</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {entries.map((entry) => (
                  <tr key={`${entry.playerId}-${entry.rank}`} className={entry.isSelf ? 'bg-[var(--surface-subtle)]' : undefined}>
                    <td className="font-mono-num py-2 text-center font-extrabold">
                      <span className={`inline-grid min-h-6 min-w-6 place-items-center rounded px-1 ${MEDAL_STYLES[entry.rank] ?? 'text-[var(--muted)]'}`}>
                        {entry.rank}
                      </span>
                    </td>
                    <th scope="row" className="min-w-0 px-2 py-2 text-left font-bold">
                      <span className="flex items-center gap-1">
                        <span className="truncate" title={entry.nickname}>{entry.nickname}</span>
                        {entry.isSelf && <span className="shrink-0 rounded bg-[var(--inv-bg)] px-1 text-[10px] leading-4 text-[var(--inv-fg)]">你</span>}
                      </span>
                    </th>
                    <td className="font-mono-num py-2 text-right tabular-nums">{entry.depth.toLocaleString('zh-CN')}</td>
                    {!sameDifficulty && (
                      <td className="font-mono-num py-2 text-right text-[var(--muted)]"
                        title={entry.difficulty === undefined ? undefined : getDifficultyProfile(entry.difficulty).shortLabel}>
                        {entry.difficulty ?? '—'}
                      </td>
                    )}
                    <td className="font-mono-num py-2 pr-2.5 pl-1 text-right font-extrabold break-all tabular-nums sm:pr-4">
                      {entry.score.toLocaleString('zh-CN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DrawerShell>
  );
}
