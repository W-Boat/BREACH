import { useEffect, useState } from 'react';
import { isSpecialMode, MODE_LIST } from '../game/config';
import type {
  BackendAdapter,
  GameMode,
  LeaderboardEntry,
  PlayerProfile,
} from '../game/types';
import { DrawerShell } from './DrawerShell';

interface LeaderboardDrawerProps {
  initialMode: GameMode;
  profile: PlayerProfile;
  backend: BackendAdapter;
  embedded?: boolean;
  onClose: () => void;
  onUpdateNickname: (name: string) => void;
}

export function LeaderboardDrawer({
  initialMode,
  profile,
  backend,
  embedded = false,
  onClose,
  onUpdateNickname,
}: LeaderboardDrawerProps) {
  const [mode, setMode] = useState<GameMode>(isSpecialMode(initialMode) ? 'endless' : initialMode);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.nickname);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void backend.fetchLeaderboard(mode, profile).then((list) => {
      if (active) {
        setEntries(list);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [mode, profile, backend]);

  const selfEntry = entries.find((e) => e.isSelf);
  const aboveEntry =
    selfEntry && selfEntry.rank > 1 ? entries[selfEntry.rank - 2] : null;
  const unit = mode === 'stage' ? '关' : '层';

  const handleSaveName = () => {
    if (nameDraft.trim()) {
      onUpdateNickname(nameDraft.trim());
    }
    setEditingName(false);
  };

  return (
    <DrawerShell
      title="排行榜"
      subtitle={backend.modeLabel}
      embedded={embedded}
      onClose={onClose}
    >
      {/* 圆角四栏模式切换（丝滑滑动指示胶囊） */}
      {(() => {
        const activeIdx = Math.max(
          0,
          MODE_LIST.filter((m) => !isSpecialMode(m.id)).findIndex((m) => m.id === mode)
        );
        return (
          <div className="relative mb-4 grid grid-cols-4 rounded-2xl bg-neutral-100 p-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-xl bg-[#0A0A0A] shadow-[0_2px_10px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: 'calc((100% - 8px) / 4)',
                transform: `translateX(${activeIdx * 100}%)`,
              }}
            />
            {MODE_LIST.filter((m) => !isSpecialMode(m.id)).map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`relative z-10 h-9 rounded-xl text-xs font-bold transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                    active ? 'text-white' : 'text-neutral-600 hover:text-[#0A0A0A]'
                  }`}
                >
                  {m.shortName}
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* 我的当前排位与昵称卡片 */}
      <div className="mb-4 rounded-2xl border border-black/12 bg-neutral-50/80 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {editingName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={12}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveName();
                  }}
                  aria-label="修改挑战者代号"
                  className="h-9 w-36 rounded-xl border border-[#0A0A0A] bg-white px-3 text-xs font-bold focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  className="h-9 rounded-xl bg-[#0A0A0A] px-3.5 text-xs font-bold text-white hover:bg-neutral-800 cursor-pointer"
                >
                  保存
                </button>
              </div>
            ) : (
              <div className="flex items-baseline gap-2.5">
                <span className="text-base font-black tracking-tight">{profile.nickname}</span>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(profile.nickname);
                    setEditingName(true);
                  }}
                  className="rounded-lg border border-black/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-neutral-600 transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A] cursor-pointer"
                >
                  改名
                </button>
              </div>
            )}

            <p className="mt-1.5 text-xs text-neutral-600">
              {selfEntry ? (
                aboveEntry ? (
                  <>
                    当前第{' '}
                    <strong className="font-mono-num text-[#0A0A0A]">{selfEntry.rank}</strong> 名 ·
                    距上一名「{aboveEntry.nickname}」差{' '}
                    <strong className="font-mono-num text-[#0A0A0A]">
                      {Math.max(1, aboveEntry.depth - selfEntry.depth)}
                    </strong>{' '}
                    {unit}
                  </>
                ) : (
                  <>已登顶当前榜单第一名</>
                )
              ) : (
                '暂未上榜'
              )}
            </p>
          </div>

          {selfEntry && (
            <div className="text-right shrink-0">
              <div className="font-mono-num text-2xl font-bold leading-none">
                {selfEntry.depth}
                <span className="ml-0.5 text-xs font-medium text-neutral-500">{unit}</span>
              </div>
              <div className="mt-1 text-[11px] font-medium text-neutral-500">
                {selfEntry.title}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 榜单卡片列表 */}
      {loading ? (
        <div className="py-10 text-center text-xs text-neutral-500">正在加载榜单…</div>
      ) : (
        <div key={mode} className="animate-subtab-in space-y-1.5">
          {entries.map((entry) => (
            <div
              key={`${entry.playerId}_${entry.rank}`}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-xs transition-colors ${
                entry.isSelf
                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white shadow-[0_6px_18px_rgba(10,10,10,0.16)]'
                  : 'border-black/10 bg-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                    entry.rank <= 3
                      ? entry.isSelf
                        ? 'bg-white text-[#0A0A0A]'
                        : 'bg-[#0A0A0A] text-white'
                      : entry.isSelf
                      ? 'bg-white/15 text-neutral-200'
                      : 'bg-neutral-100 text-neutral-500'
                  }`}
                >
                  {String(entry.rank).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-bold">
                    {entry.nickname}
                    {entry.isSelf ? '（我）' : ''}
                  </div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      entry.isSelf ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    {entry.title} · 最高连击 {entry.maxCombo}
                  </div>
                </div>
              </div>

              <div className="font-mono-num text-right shrink-0">
                <div className="text-sm font-bold">
                  {entry.depth} {unit}
                </div>
                <div
                  className={`text-[11px] ${
                    entry.isSelf ? 'text-neutral-300' : 'text-neutral-400'
                  }`}
                >
                  {entry.score} 分
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 服务端预留说明 */}
      <p className="mt-4 rounded-xl bg-neutral-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-neutral-500">
        当前为本地确定性赛季榜，排行榜与云存档接口已独立封装于服务端适配层，接入后端或小游戏云函数后即可切换为全网实时排行。
      </p>
    </DrawerShell>
  );
}
