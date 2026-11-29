import { useEffect } from 'react';
import type { PerkId, RunPerkDef } from '../game/types';

interface PerkSelectModalProps {
  depth: number;
  choices: RunPerkDef[];
  onSelect: (perkId: PerkId) => void;
}

/**
 * 无尽模式节点强化芯片三选一弹窗（支持键盘 1/2/3 秒选续战）
 */
export function PerkSelectModal({ depth, choices, onSelect }: PerkSelectModalProps) {
  useEffect(() => {
    if (choices.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1' && choices[0]) onSelect(choices[0].id);
      if (e.key === '2' && choices[1]) onSelect(choices[1].id);
      if (e.key === '3' && choices[2]) onSelect(choices[2].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices, onSelect]);

  if (choices.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="perk-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-[460px] rounded-3xl border border-black/15 bg-white p-6 text-[#0A0A0A] shadow-[0_24px_64px_rgba(10,10,10,0.2)]">
        <div className="mb-5">
          <p className="font-mono-num text-xs font-semibold text-neutral-500">
            已突破第 {depth} 层 · 选择一项局内强化
          </p>
          <h2
            id="perk-modal-title"
            className="mt-1 text-2xl font-black tracking-tight text-[#0A0A0A]"
          >
            破层强化
          </h2>
        </div>

        <div className="space-y-3">
          {choices.map((perk, idx) => (
            <button
              key={perk.id}
              type="button"
              onClick={() => onSelect(perk.id)}
              className="group flex w-full items-start justify-between gap-4 rounded-2xl border border-black/15 bg-neutral-50/70 p-4 text-left transition-all hover:border-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white cursor-pointer"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold opacity-50">
                    0{idx + 1}
                  </span>
                  <span className="text-base font-extrabold tracking-tight">
                    {perk.name}
                  </span>
                  <span className="text-xs font-medium opacity-60">· {perk.tag}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed opacity-75">
                  {perk.desc}
                </p>
              </div>
              <span className="mt-1 shrink-0 rounded-full border border-current px-2.5 py-1 text-[11px] font-bold opacity-70 transition-opacity group-hover:opacity-100 whitespace-nowrap">
                选用
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
