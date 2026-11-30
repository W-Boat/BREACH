import { useEffect, useRef } from 'react';
import { renderSkinPreviewCanvas } from '../game/engine/CanvasRenderer';
import type { CustomThemeConfig, OrbSkinId } from '../game/types';

export interface PlayerAvatarProps {
  image: string | null;
  orb: OrbSkinId;
  theme: CustomThemeConfig;
  className?: string;
}

export function PlayerAvatar({ image, orb, theme, className = 'size-11' }: PlayerAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvasRef.current) return renderSkinPreviewCanvas(canvasRef.current, 'orb', orb, theme);
  }, [image, orb, theme]);

  return (
    <div className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--hairline)] bg-[var(--surface-subtle)] ${className}`}>
      {image ? (
        <img src={image} alt="" className="size-full object-cover" />
      ) : (
        <canvas ref={canvasRef} aria-hidden="true" className="absolute h-full w-[157%] max-w-none" />
      )}
    </div>
  );
}
