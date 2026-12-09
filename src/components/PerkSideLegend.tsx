import { Hand, Layers, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import type { RunPerkDef, PerkClaimMode } from '../game/types';
import './perk-legend.css';

interface PerkSideLegendProps {
  choices: RunPerkDef[];
  focusedIndex: number;
  distance: number;
  chargeProgress: number;
  claimMode: PerkClaimMode;
  onToggleClaimMode: () => void;
  full?: boolean;
  training?: ReactNode;
}

export function PerkSideLegend({
  choices, focusedIndex, distance, chargeProgress, claimMode, onToggleClaimMode, full = false, training,
}: PerkSideLegendProps) {
  if (choices.length === 0) return null;

  const onSlab = distance === 0;
  const auto = claimMode === 'auto';
  const currentStep = onSlab ? (auto ? '砸穿即领' : '长按选区') : `前方 ${distance} 层`;
  const ModeIcon = auto ? Zap : Hand;

  return (
    <aside className="perk-legend" aria-label="三选一强化" data-full={full}>
      {training && <div className="mb-1 border-b border-[var(--hairline)]">{training}</div>}
      <header className="perk-legend-head">
        <span className="perk-legend-title"><Layers size={15} aria-hidden="true" />强化</span>
        <span className="perk-legend-step font-mono-num" aria-live="polite">{currentStep}</span>
        <button type="button" className="perk-legend-toggle" onClick={onToggleClaimMode}
          aria-label={auto ? '切换为手动自选' : '切换为自动领取'}>
          <ModeIcon size={13} aria-hidden="true" />{auto ? '自动' : '手动'}
        </button>
      </header>
      <ol className="perk-legend-cards">
        {choices.map((perk, index) => {
          const focused = onSlab && index === focusedIndex;
          return (
            <li key={perk.id} className="perk-legend-card" data-focused={focused}
              aria-current={focused ? 'true' : undefined} title={perk.desc}>
              <span className="perk-legend-number font-mono-num" data-slot={index + 1} aria-hidden="true">
                <span>{index + 1}</span>
              </span>
              {perk.tier === 'rare' && <span className="perk-legend-rare"><span className="sr-only">稀有</span></span>}
              <span className="perk-legend-name">{perk.name}</span>
              {full && <p className="perk-legend-desc">{perk.desc}</p>}
              {focused && !auto && <span className="perk-legend-meter" role="progressbar" aria-label="强化蓄力"
                aria-valuenow={Math.round(Math.max(0, Math.min(1, chargeProgress)) * 100)}>
                <span style={{ transform: `scaleX(${chargeProgress})` }} />
              </span>}
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
