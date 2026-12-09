export const NAIWA_FRAME_WIDTH = 96;
export const NAIWA_FRAME_HEIGHT = 104;

let sprite: HTMLImageElement | undefined;

export function getNaiwaSprite(): HTMLImageElement {
  if (!sprite) {
    sprite = new Image();
    sprite.src = `${import.meta.env.BASE_URL}assets/naiwa/spritesheet.webp`;
  }
  return sprite;
}
