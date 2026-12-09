import {
  AudioLines, Banknote, Crosshair, Flame, Gem, Hourglass, Layers3, Radio,
  Repeat2, Timer, Waves, type LucideIcon,
} from 'lucide-react';
import type { GameMode, SpecialMode } from '../game/types';
import { isSpecialMode } from '../game/config';

const specialMarks = {
  bank: Banknote,
  resonance: AudioLines,
  rhythm: Timer,
  freeze: Hourglass,
  needle: Crosshair,
  distortion: Repeat2,
  sonar: Radio,
  core: Gem,
  community: Layers3,
  heat: Flame,
  collapse: Waves,
} satisfies Record<SpecialMode, LucideIcon>;

export function ModeCoverArt({ mode }: { mode: GameMode }) {
  if (isSpecialMode(mode)) {
    const Mark = specialMarks[mode];
    return <span className="mode-cover-art mode-cover-special" aria-hidden="true"><Mark size={66} strokeWidth={1.5} /></span>;
  }

  const pieces = mode === 'daily' ? 9 : mode === 'stage' ? 3 : 5;
  return (
    <span className={`mode-cover-art mode-cover-${mode}`} aria-hidden="true">
      {Array.from({ length: pieces }, (_, index) => <i key={index} />)}
    </span>
  );
}
