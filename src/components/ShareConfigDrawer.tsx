import { Download, Link2, Upload } from 'lucide-react';
import { useState } from 'react';
import { ALL_SKINS, MODE_LIST, resolveThemePalette } from '../game/config';
import {
  buildGameShareUrl, MAX_SHARE_INPUT, parseGameShare, type GameShareConfig, type ShareUnlockQuote,
} from '../game/services/GameShare';
import { defaultPlatformBridge } from '../game/services/PlatformBridge';
import { TowerSwatch } from './TowerSwatch';

interface ShareConfigDrawerProps {
  current: GameShareConfig;
  initialImport: GameShareConfig | null;
  getQuote: (config: GameShareConfig) => ShareUnlockQuote;
  onApply: (config: GameShareConfig, total: number) => string | null;
  onCancel: () => void;
}

const BUTTON = 'arcade-key inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-xs font-bold disabled:cursor-default disabled:opacity-45';
const INVALID_CONFIG = '配置无效，请使用《破层》的分享链接或 JSON 文件。';

function exportConfig(config: GameShareConfig) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'breach-config.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ShareConfigDrawer({ current, initialImport, getQuote, onApply, onCancel }: ShareConfigDrawerProps) {
  const [input, setInput] = useState('');
  const [candidate, setCandidate] = useState(initialImport);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const link = buildGameShareUrl(current, window.location.href);
  const quote = candidate ? getQuote(candidate) : null;
  const remaining = quote ? quote.total - quote.balance : 0;

  const preview = (contents: string) => {
    const config = parseGameShare(contents);
    setCandidate(config);
    setError(config ? null : INVALID_CONFIG);
  };

  return (
    <div className="space-y-4">
      <section aria-label="分享当前配置" className="space-y-2">
        <h3 className="text-sm font-black">分享当前配置</h3>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={!link} className={BUTTON} onClick={async () => {
            if (!link) return;
            const ok = await defaultPlatformBridge.copyText(link);
            setCopied(ok);
            setShowLink(!ok);
          }}>
            <Link2 size={15} aria-hidden="true" />{copied ? '链接已复制' : '复制链接'}
          </button>
          <button type="button" className={BUTTON} onClick={() => exportConfig(current)}>
            <Download size={15} aria-hidden="true" />导出 JSON
          </button>
        </div>
        {!link && <p className="text-xs text-[var(--muted)]">贴图较大，请用 JSON 分享。</p>}
        {showLink && link && (
          <input aria-label="分享链接" readOnly value={link} onFocus={(event) => event.target.select()}
            className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--surface)] p-2 text-xs" />
        )}
      </section>
      <section aria-label="导入配置" className="space-y-2">
        <h3 className="text-sm font-black">导入配置</h3>
        <textarea value={input} maxLength={MAX_SHARE_INPUT} rows={3}
          onChange={(event) => {
            setInput(event.target.value);
            setCandidate(null);
            setError(null);
          }}
          aria-label="分享链接或 JSON" placeholder="粘贴分享链接或 JSON"
          className="block w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-2.5 text-sm" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BUTTON} disabled={!input.trim()} onClick={() => preview(input)}>
            预览配置
          </button>
          <label className={`${BUTTON} relative overflow-hidden focus-within:outline-2`}>
            <Upload size={15} aria-hidden="true" />选择 JSON 文件
            <input type="file" accept=".json,application/json" aria-label="选择 JSON 文件"
              className="absolute inset-0 w-full cursor-pointer opacity-0" onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (!file) return;
                try {
                  preview(file.size <= MAX_SHARE_INPUT ? await file.text() : '');
                } catch {
                  setCandidate(null);
                  setError('读取文件失败。');
                }
              }} />
          </label>
        </div>

        {candidate && quote && (
          <div className="space-y-2.5 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3">
            <div className="flex flex-wrap items-center gap-3">
              <TowerSwatch palette={resolveThemePalette(candidate.theme)}
                className="max-w-24 rounded-lg p-2" style={{ backgroundColor: candidate.theme.bg }} />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-black break-words">{candidate.theme.name} · {MODE_LIST.find(({ id }) => id === candidate.mode)?.name}</p>
                <p className="mt-1 text-[var(--muted)]">
                  {(['orb', 'fx', 'tower'] as const).map((category) =>
                    ALL_SKINS.find(({ id }) => id === candidate.appearance[category])?.name ?? '自定义贴图').join(' · ')}
                </p>
              </div>
            </div>
            {quote.items.length > 0 && (
              <div className="space-y-1 border-t border-[var(--hairline)] pt-2 text-xs">
                <p className="font-bold">待解锁</p>
                <ul className="space-y-1">
                  {quote.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-2">
                      <span>{item.name}</span><span>{item.price ? `${item.price} 碎晶` : '免费'}</span>
                    </li>
                  ))}
                </ul>
                {quote.total > 0 && <p className="text-[var(--muted)]">当前余额 {quote.balance} 碎晶{remaining > 0 && ` · 还差 ${remaining}`}</p>}
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" className={BUTTON} onClick={() => {
                setCandidate(null);
                setError(null);
                onCancel();
              }}>取消导入</button>
              <button type="button" disabled={remaining > 0}
                onClick={() => setError(onApply(candidate, quote.total))}
                className="min-h-10 flex-1 cursor-pointer rounded-lg bg-[var(--inv-bg)] px-2 text-xs font-black text-[var(--inv-fg)] disabled:cursor-default disabled:opacity-45">
                {quote.total > 0 ? `花费 ${quote.total} 碎晶解锁并应用` : '应用配置'}
              </button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-xs font-bold">{error}</p>}
      </section>
    </div>
  );
}
