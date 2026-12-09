import { MECHANIC_ICON_PATHS, type MechanicIconId } from '../game/engine/MechanicIcons';

export function MechanicIcon({ id, size = 20, mirrored = false }: { id: MechanicIconId; size?: number; mirrored?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" data-mechanic-icon={id}
      fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={MECHANIC_ICON_PATHS[id]} transform={mirrored ? 'translate(24 0) scale(-1 1)' : undefined} />
    </svg>
  );
}
