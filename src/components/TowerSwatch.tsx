import type { CSSProperties, ReactNode } from 'react';
import type { resolveThemePalette } from '../game/config';

interface TowerSwatchProps {
  palette?: ReturnType<typeof resolveThemePalette>;
  ball?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function TowerSwatch({ palette, ball, className, style }: TowerSwatchProps) {
  const fg = palette?.fg ?? 'var(--fg)';
  const hazard = palette?.hazard ?? 'var(--hazard)';
  const hazardBg = palette?.hazardBg ?? 'var(--hazard-bg)';
  return (
    <span aria-hidden="true" className={`grid w-full justify-items-center gap-1 ${className ?? ''}`} style={style}>
      {ball ?? <span className="mb-1 size-5 rounded-full" style={{ backgroundColor: fg }} />}
      <span className="relative block h-2.5 w-full overflow-hidden rounded-full border" style={{ borderColor: fg, backgroundColor: palette?.slab ?? 'var(--slab)' }}>
        <span className="absolute inset-y-0 right-0 w-1/3"
          style={{ background: `repeating-linear-gradient(-45deg, ${hazard} 0 1px, ${hazardBg} 1px 4px)` }} />
      </span>
      <span className="block h-2.5 w-full rounded-full border" style={{ borderColor: fg, backgroundColor: palette?.slabAlt ?? 'var(--slab-alt)' }} />
    </span>
  );
}
