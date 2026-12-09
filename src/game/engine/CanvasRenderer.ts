import { paintMechanicIcon } from './MechanicIcons';
import { isDebuffMechanic } from './TowerMechanics';
import { DEFAULT_THEME, HALF_PI, RUN_PERKS, isSpecialMode, PHYSICS, RESONANCE_COLORS, resolveThemePalette, TWO_PI } from '../config';
import { eventSlab, type HazardShift, type TowerEventId } from './TowerEvents';
import type {
  CorePhase,
  CustomThemeConfig,
  EquippedLoadout,
  FxStyleId,
  GameMode,
  GamePhase,
  OrbSkinId,
  SegmentType,
  Slab,
  SlabSegment,
  TowerStyleId,
} from '../types';
import { COLLAPSE_ALERT_LEAD, SONAR_REVEAL_LAYERS, SONAR_REVEAL_TIME } from './SpecialRules';
import { getEffectiveSegments } from './TowerGenerator';

export interface ShardParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  angle: number;
  vAngle: number;
  life: number;
  maxLife: number;
  hatched: boolean;
  shape:
    | 'rect'
    | 'tri'
    | 'dot'
    | 'line'
    | 'ring'
    | 'glitch'
    | 'confetti'
    | 'cross'
    | 'hex'
    | 'lightning';
}

export interface RippleEffect {
  worldY: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  strokeWidth: number;
  kind: 'bounce' | 'smash' | 'crit' | 'star' | 'shield' | 'overdrive';
}

export interface FloatTextEffect {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  large: boolean;
}

export interface RenderState {
  vw: number;
  vh: number;
  mode: GameMode;
  rhythmRise: number;
  corePhase: CorePhase | null;
  hideArmor: boolean;
  fogThrough: number;
  sonarTimeLeft: number;
  timeRate: number;
  phase: GamePhase;
  elapsed: number;
  depth: number;
  bestDepth: number;
  depthMilestoneAt: number;
  combo: number;
  stageNumber: number;
  stageTarget: number;
  stageName: string;
  blitzTimeLeft: number;
  perkChargeProgress: number;
  prevBestAtRunStart: number;
  dailyTarget?: number;
  ghostDepth?: number;
  ghostLabel?: string;
  towerEventId?: TowerEventId;
  hazardShift?: HazardShift;
  echoShadow?: { index: number; angle: number };
  gateProgress?: number;
  springFlight?: 'rising' | 'ready' | 'diving';
  collapseFront?: number;
  hitstopProgress?: number;
  compactRendering?: boolean;
  performanceMode?: boolean;
  isHolding: boolean;
  isOverdrive: boolean;
  overdriveCharge: number;
  overdriveTimer: number;
  overdriveCooldown: number;
  shieldCharges: number;
  slowMoTimer: number;
  slowMoAge: number;
  invulnTimer: number;
  peakReady: number;
  nearMissFlash: number;
  impactFlash: number;
  lastBreachAt: number;
  shieldDeflectedAt: number;
  surfaceHitType: SegmentType;
  globalDir: number;
  activeIndex: number;
  slabs: Slab[];
  camY: number;
  orbY: number;
  orbAngle?: number;
  boardTilt?: number;
  boardFlip?: number;
  orbVy: number;
  orbScaleX: number;
  orbScaleY: number;
  orbAlive: boolean;
  orbTrail: number[];
  shakeTime: number;
  shakeMag: number;
  depthPulse: number;
  shards: ShardParticle[];
  ripples: RippleEffect[];
  floatTexts: FloatTextEffect[];
  loadout: EquippedLoadout;
  towerLength: number;
  towerWidth: number;
  softMode?: boolean;
}

export const DEFAULT_TOWER_LENGTH = 65;
export const DEFAULT_TOWER_WIDTH = 50;

interface SlabRenderDetails {
  corePhase: CorePhase | null;
  hideArmor: boolean;
  showArmorCount: boolean;
  needle: boolean;
  armorLabel?: string;
  distant?: boolean;
  hatchQuality: 'full' | 'cached' | 'compact';
}

/**
 * 圆柱塔横向宽度计算：
 * - 移动端竖屏：默认占屏宽约 66%，兼顾建筑体量感、分区可读性与两侧留白
 * - PC/横屏：结合视口宽高比例收敛在修长优雅的建筑柱宽，避免宽屏过胖扁平
 * - 支持玩家在偏好设置中自由调节横向塔宽（0–100，默认 50 对应 1.0x 基准比例）
 */
export function getTowerWidth(
  vw: number,
  vh = 667,
  widthSetting = DEFAULT_TOWER_WIDTH
): number {
  const isLandscape = vw > vh * 1.15;
  const base = isLandscape
    ? Math.min(Math.max(Math.min(vw * 0.27, vh * 0.43), 248), Math.min(356, vw * 0.48))
    : Math.min(Math.max(vw * 0.66, 224), Math.min(332, vw - 64));
  const clamped = Math.max(0, Math.min(100, widthSetting));
  const scale =
    clamped <= 50
      ? 0.74 + (clamped / 50) * 0.26
      : 1.0 + ((clamped - 50) / 50) * 0.34;
  return Math.round(Math.max(176, Math.min(vw - 36, base * scale)));
}

/**
 * 顶层板面纵坐标计算（决定整根塔柱在屏幕上的可见纵向长度）：
 * - 默认整体更修长，竖屏与横屏均可一眼预判更多下方层数
 * - 支持玩家自由调节纵向塔长（0–100，默认 65，数值越大塔柱越修长）
 */
export function getSurfaceScreenY(
  vh: number,
  vw = 375,
  lengthSetting = DEFAULT_TOWER_LENGTH
): number {
  const isLandscape = vw > vh * 1.15;
  const clamped = Math.max(0, Math.min(100, lengthSetting));
  // lengthSetting 越大 -> surfaceY 越小 -> 塔身在屏幕内越修长
  const ratio = isLandscape
    ? 0.34 - (clamped / 100) * 0.19
    : 0.44 - (clamped / 100) * 0.25;
  const minSafeTop = isLandscape ? Math.max(126, vh * 0.175) : Math.max(142, vh * 0.215);
  const maxSafeTop = vh * (isLandscape ? 0.4 : 0.48);
  return Math.round(Math.max(minSafeTop, Math.min(maxSafeTop, vh * ratio)));
}

// 简易图片缓存，避免每帧重新解码用户上传的球体图片
const imageCache = new Map<string, HTMLImageElement>();

function getCachedOrbImage(dataUrl: string | null): HTMLImageElement | null {
  if (!dataUrl) return null;
  let img = imageCache.get(dataUrl);
  if (!img) {
    img = new Image();
    img.src = dataUrl;
    imageCache.set(dataUrl, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/**
 * 2.5D 圆柱塔身与可扩展自定义渲染器
 * 支持自定义配色、自定义上传球体图片、10 款几何球体、6 款碎裂特效与 5 款塔身纹理
 */
export class CanvasRenderer {
  private readonly motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  private paletteTheme?: CustomThemeConfig;
  private paletteMode = -1;
  private palette = resolveThemePalette(DEFAULT_THEME);

  public render(ctx: CanvasRenderingContext2D, s: RenderState): void {
    const { vw, vh } = s;
    const isSoft = Boolean(s.softMode);
    const special = isSpecialMode(s.mode);
    const paletteMode = Number(s.isOverdrive && !isSoft) + (special ? 2 : 0);
    if (this.paletteTheme !== s.loadout.theme || this.paletteMode !== paletteMode) {
      this.paletteTheme = s.loadout.theme;
      this.paletteMode = paletteMode;
      this.palette = resolveThemePalette(s.loadout.theme, s.isOverdrive, isSoft);
      if (special) {
        this.palette.hazard = '#BA3E3E';
        this.palette.hazardBg = '#F8D6D4';
      }
    }
    const palette = this.palette;
    const bgColor = palette.bg;
    const fgColor = palette.fg;
    const hazardColor = palette.hazard;

    ctx.save();
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, vw, vh);
    if (s.timeRate < 1) {
      ctx.fillStyle = isSoft ? '#70989912' : '#6798AB22';
      ctx.fillRect(0, 0, vw, vh);
    }
    if (s.towerEventId === 'sleepy') {
      const shade = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) / 3, vw / 2, vh / 2, Math.hypot(vw, vh) / 2);
      shade.addColorStop(0, 'transparent');
      shade.addColorStop(1, '#12132948');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, vw, vh);
    }

    // 柔和模式狂热期间，仅展示极轻盈的四周柔光框代替刺眼全屏反色
    if (isSoft && s.isOverdrive && s.phase === 'PLAYING') {
      ctx.save();
      ctx.strokeStyle = fgColor;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, vw - 8, vh - 8);
      ctx.restore();
    }

    // 擦边触发时的横向切线（柔和模式下显著淡化防刺眼）
    if (s.nearMissFlash > 0.02) {
      const surfaceY = getSurfaceScreenY(vh, vw, s.towerLength);
      ctx.save();
      ctx.strokeStyle = fgColor;
      ctx.globalAlpha = s.nearMissFlash * (isSoft ? 0.18 : 0.55);
      ctx.lineWidth = isSoft ? 1.5 : 2;
      ctx.beginPath();
      ctx.moveTo(0, surfaceY);
      ctx.lineTo(vw, surfaceY);
      ctx.stroke();
      ctx.restore();
    }

    if (s.slowMoTimer > 0 && s.phase === 'PLAYING') {
      drawSlowMotionFrame(ctx, s, fgColor, palette.slabAlt, isSoft || this.motionPreference.matches);
    }

    // 屏幕微震动
    if (s.shakeTime > 0 && s.shakeMag > 0.1) {
      const sx = (Math.random() * 2 - 1) * s.shakeMag;
      const sy = (Math.random() * 2 - 1) * s.shakeMag;
      ctx.translate(sx, sy);
    }

    const cx = vw * 0.5;
    const towerW = getTowerWidth(vw, vh, s.towerWidth);
    const halfW = towerW * 0.5;
    const surfaceY = getSurfaceScreenY(vh, vw, s.towerLength) - s.rhythmRise;
    const compactTop = surfaceY < 168;

    // 1. 居中巨幅视觉主表盘：极速模式为大号像素秒表，试炼模式为清晰关卡号+进度条，无尽/每日为脉冲层数
    if (s.mode === 'blitz') {
      const clampedSec = Math.max(0, s.blitzTimeLeft);
      const urgent = clampedSec <= 10;
      const wholeSec = Math.floor(clampedSec);
      const fracPart = clampedSec - wholeSec;
      const tickPulse = urgent ? Math.pow(1 - fracPart, 3) * 0.08 : 0;
      const timeStr = clampedSec.toFixed(2).padStart(5, '0'); // e.g. "59.42"
      const pixelSize = Math.max(
        4.6,
        Math.min(vw * 0.024, compactTop ? 7.4 : 11.5)
      );

      ctx.save();
      ctx.translate(cx, Math.max(58, surfaceY - (compactTop ? 40 : 56)));
      ctx.scale(1 + tickPulse, 1 + tickPulse);
      drawPixelMatrixText(
        ctx,
        timeStr,
        0,
        0,
        pixelSize,
        fgColor,
        s.isOverdrive ? 0.24 : urgent ? 0.22 : 0.14
      );

      // 像素秒表下方分段像素进度条
      const totalCells = 24;
      const filledCells = Math.ceil((clampedSec / PHYSICS.BLITZ_DURATION) * totalCells);
      const cellW = Math.max(4, Math.min(8, vw * 0.017));
      const cellGap = 3;
      const barW = totalCells * (cellW + cellGap) - cellGap;
      const barY = pixelSize * 4.5 + 8;
      ctx.fillStyle = fgColor;
      for (let c = 0; c < totalCells; c++) {
        ctx.globalAlpha = c < filledCells ? (urgent ? 0.34 : 0.2) : 0.06;
        ctx.fillRect(-barW / 2 + c * (cellW + cellGap), barY, cellW, 4);
      }

      // 极速模式当前已破层数微标
      ctx.globalAlpha = s.isOverdrive ? 0.38 : 0.28;
      ctx.font = '700 12px "JetBrains Mono", "Noto Sans SC", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const depthText = `已破 ${String(s.depth).padStart(3, '0')} 层`;
      ctx.fillText(depthText, 0, barY + 8);
      drawDepthMilestone(ctx, depthText, 0, barY + 8, s);
      ctx.restore();
    } else if (s.mode === 'stage') {
      ctx.save();
      const pulseScale = 1 + s.depthPulse * 0.075;
      const stageCode = String(s.stageNumber).padStart(2, '0');
      const shortStageTitle = s.stageName.includes('·')
        ? s.stageName.split('·')[1].trim()
        : '';

      // 顶置清晰关卡标识（第 01 关 · 匀速启航）
      ctx.fillStyle = fgColor;
      ctx.globalAlpha = s.isOverdrive ? 0.36 : 0.26;
      ctx.font = '800 13px "JetBrains Mono", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        shortStageTitle ? `第 ${stageCode} 关 · ${shortStageTitle}` : `第 ${stageCode} 关`,
        cx,
        Math.max(46, surfaceY - (compactTop ? 62 : 96))
      );

      // 中央大号当前层数 / 目标层数
      const wmSize = Math.min(vw * 0.26, compactTop ? 88 : 138);
      ctx.translate(cx, Math.max(66, surfaceY - (compactTop ? 24 : 36)));
      ctx.scale(pulseScale, pulseScale);
      ctx.globalAlpha = s.isOverdrive ? 0.14 : 0.085;
      ctx.font = `600 ${wmSize}px "JetBrains Mono", "Plus Jakarta Sans", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const curStr = String(s.depth).padStart(2, '0');
      const tgtStr = `/${String(s.stageTarget).padStart(2, '0')}`;
      ctx.fillText(curStr, -wmSize * 0.24, 0);
      drawDepthMilestone(ctx, curStr, -wmSize * 0.24, 0, s, vw * 0.49);
      ctx.font = `500 ${Math.round(wmSize * 0.42)}px "JetBrains Mono", monospace`;
      ctx.fillText(tgtStr, wmSize * 0.62, wmSize * 0.18);

      // 关卡推进进度条
      const pct = s.stageTarget > 0 ? Math.min(1, s.depth / s.stageTarget) : 0;
      const trackW = Math.min(vw * 0.46, 180);
      const trackY = wmSize * 0.46;
      ctx.globalAlpha = 0.12;
      ctx.fillRect(-trackW / 2, trackY, trackW, 3);
      ctx.globalAlpha = 0.34;
      ctx.fillRect(-trackW / 2, trackY, trackW * pct, 3);
      ctx.restore();
    } else {
      ctx.save();
      const pulseScale = 1 + s.depthPulse * 0.085;
      const bigText = String(s.depth).padStart(3, '0');
      const baseSize = Math.min(vw * 0.4, vh * 0.3, compactTop ? 132 : 220);
      const centerY = Math.max(68, surfaceY - (compactTop ? 10 : 18));
      const fontFamily = '"JetBrains Mono", "Plus Jakarta Sans", monospace';
      ctx.font = `400 ${baseSize}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const maxWidth = vw * 0.88 / pulseScale;
      const fit = Math.min(1, maxWidth / ctx.measureText(bigText).width);
      ctx.font = `400 ${baseSize * fit}px ${fontFamily}`;
      const topOfNumber = centerY - ctx.measureText(bigText).actualBoundingBoxAscent * pulseScale;

      ctx.save();
      ctx.fillStyle = fgColor;
      ctx.globalAlpha = 0.34;
      ctx.font = `700 ${vw < 420 ? 10 : 11}px ${fontFamily}`;
      ctx.fillText(`MAX : ${String(s.bestDepth).padStart(3, '0')}`, cx, topOfNumber - 10, vw * 0.85);
      ctx.restore();

      ctx.translate(cx, centerY);
      ctx.scale(pulseScale, pulseScale);
      ctx.fillStyle = fgColor;
      ctx.globalAlpha = s.isOverdrive ? 0.12 : 0.075;
      ctx.fillText(bigText, 0, 0);
      drawDepthMilestone(ctx, bigText, 0, 0, s, maxWidth);
      ctx.restore();
    }

    const orbX = cx + halfW * Math.sin(s.orbAngle ?? 0);
    const reduced = this.motionPreference.matches;
    const flip = reduced ? (s.boardFlip ?? 0) >= .5 ? 1 : 0 : s.boardFlip ?? 0;
    const tilt = reduced ? Math.round((s.boardTilt ?? 0) * 10) / 10 : s.boardTilt ?? 0;
    if (flip > .001 || Math.abs(tilt) > .001) {
      ctx.translate(cx, vh * .52);
      ctx.rotate(tilt);
      const scale = Math.cos(flip * Math.PI);
      ctx.scale(1, Math.sign(scale || 1) * Math.max(.15, Math.abs(scale)));
      ctx.translate(-cx, -vh * .52);
    }

    // 2. 建筑中轴立柱
    const coreHalfW = 11;
    const spineTopY = surfaceY + (s.activeIndex * PHYSICS.SLAB_PITCH - s.camY) + 4;
    ctx.fillStyle = bgColor;
    ctx.fillRect(cx - coreHalfW, spineTopY, coreHalfW * 2, vh - spineTopY + 60);
    ctx.save();
    ctx.strokeStyle = fgColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - coreHalfW, spineTopY);
    ctx.lineTo(cx - coreHalfW, vh + 60);
    ctx.moveTo(cx + coreHalfW, spineTopY);
    ctx.lineTo(cx + coreHalfW, vh + 60);
    ctx.stroke();
    ctx.restore();

    // 3. 逐层渲染 2.5D 圆柱环板（自下而上）
    const maxVisible = Math.ceil((vh - surfaceY + 80) / PHYSICS.SLAB_PITCH) + 3;
    const endIdx = Math.min(s.slabs.length - 1, s.activeIndex + maxVisible);

    const fadeStart = s.compactRendering ? 10 : 14;
    const slabRendering: SlabRenderDetails = {
      corePhase: null,
      hideArmor: s.hideArmor,
      armorLabel: s.towerEventId === 'silence' ? '?' : s.towerEventId === 'thursday' ? 'V50' : undefined,
      showArmorCount: s.towerEventId === 'fragile' || s.mode === 'freeze' || s.mode === 'distortion' || s.mode === 'sonar',
      needle: s.mode === 'needle',
      distant: false,
      hatchQuality: s.compactRendering ? 'compact' : s.performanceMode ? 'cached' : 'full',
    };
    for (let idx = endIdx; idx >= s.activeIndex; idx--) {
      const original = s.slabs[idx];
      if (original.core === 'body') continue;
      const y = surfaceY + (original.index * PHYSICS.SLAB_PITCH - s.camY);
      if (y > vh + 40 || y < -50) continue;
      const echo = s.echoShadow?.index === idx ? s.echoShadow.angle : undefined;
      const source = eventSlab(original, s.towerEventId, s.elapsed, s.hazardShift, echo);
      const slab: Slab = s.isOverdrive && source.segments[0]?.type === 'perk_1'
        ? { ...source, segments: [{ start: 0, end: TWO_PI, type: 'safe' }] } : source;

      const depthOffset = idx - s.activeIndex;
      const alpha = depthOffset > fadeStart ? Math.max(0.16, 1 - (depthOffset - fadeStart) * 0.12) : 1;
      ctx.globalAlpha = alpha;
      if (idx > s.fogThrough) {
        ctx.globalAlpha *= 0.16;
        ctx.fillStyle = fgColor;
        ctx.fillRect(cx - halfW, y, halfW * 2, PHYSICS.SLAB_HEIGHT);
        continue;
      }
      slabRendering.corePhase = idx === s.activeIndex ? s.corePhase : null;
      slabRendering.distant = s.compactRendering === true && depthOffset >= 12;
      this.drawCylindricalSlab(
        ctx,
        slab,
        cx,
        halfW,
        y,
        palette,
        idx === s.activeIndex,
        s.loadout.tower,
        s.elapsed,
        slabRendering
      );
      if (idx === s.activeIndex && s.gateProgress !== undefined) {
        const left = cx - halfW;
        ctx.fillStyle = s.gateProgress ? fgColor : hazardColor;
        if (s.gateProgress > 0) {
          ctx.fillRect(left, y - 4, halfW * 2 * s.gateProgress, 3);
        } else {
          ctx.fillRect(left, y, halfW * 2, PHYSICS.SLAB_HEIGHT);
          ctx.strokeStyle = bgColor;
          ctx.lineWidth = 2;
          paintMechanicIcon(ctx, 'sealedGate', cx, y + PHYSICS.SLAB_HEIGHT / 2, 15, bgColor);
        }
      }
    }
    ctx.globalAlpha = 1;
    if (s.collapseFront !== undefined) {
      const frontY = surfaceY + s.collapseFront * PHYSICS.SLAB_PITCH - s.camY;
      if (frontY > 0) {
        const close = s.depth - s.collapseFront <= COLLAPSE_ALERT_LEAD;
        ctx.save();
        ctx.fillStyle = hazardColor;
        ctx.globalAlpha = close ? 0.14 : 0.065;
        ctx.fillRect(0, 0, vw, frontY);
        ctx.strokeStyle = hazardColor;
        ctx.globalAlpha = close ? 1 : 0.64;
        ctx.lineWidth = close ? 2 : 1.5;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.moveTo(0, frontY);
        ctx.lineTo(vw, frontY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(9, frontY - 3);
        ctx.lineTo(17, frontY + 5);
        ctx.lineTo(25, frontY - 3);
        ctx.moveTo(vw - 25, frontY - 3);
        ctx.lineTo(vw - 17, frontY + 5);
        ctx.lineTo(vw - 9, frontY - 3);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (s.sonarTimeLeft > 0) {
      const traveled = Math.min(1, (1 - s.sonarTimeLeft / SONAR_REVEAL_TIME) * 3);
      const origin = s.fogThrough - SONAR_REVEAL_LAYERS;
      const y = surfaceY + ((origin + traveled * SONAR_REVEAL_LAYERS) * PHYSICS.SLAB_PITCH - s.camY);
      ctx.save();
      ctx.globalAlpha = (1 - traveled) * (isSoft ? 0.25 : 0.56);
      ctx.strokeStyle = '#69C49E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, y, halfW * 0.92, 6 + traveled * 8, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    const recordDepth = s.prevBestAtRunStart;
    const milestone = s.mode === 'stage' ? s.stageTarget : (s.dailyTarget ?? (Math.floor(s.depth / 25) + 1) * 25);
    const markers = [
      { depth: recordDepth, text: '个人最高纪录', tint: fgColor },
      { depth: milestone, text: s.mode === 'stage' || s.dailyTarget ? '通关目标' : '下一阶段目标', tint: palette.slab },
      { depth: s.ghostDepth ?? 0, text: s.ghostLabel ?? '竞速游标', tint: palette.slabAlt, ghost: true },
    ];
    const drawn = new Set<number>();
    for (const marker of markers) {
      if (marker.depth <= 0 || (!marker.ghost && drawn.has(marker.depth))) continue;
      const offset = marker.ghost && drawn.has(marker.depth) ? 12 : 0;
      drawn.add(marker.depth);
      const worldY = surfaceY + marker.depth * PHYSICS.SLAB_PITCH - s.camY - 4 + offset;
      if (!marker.ghost && (worldY <= 74 || worldY >= vh - 20)) continue;
      const markerY = marker.ghost ? Math.max(86, Math.min(vh - 62, worldY)) : worldY;
      const distance = marker.depth - s.depth;
      const close = distance >= 0 && distance <= 5;
      ctx.save();
      ctx.globalAlpha = close ? 0.73 + Math.sin(s.elapsed * 4) * 0.21 : 0.67;
      ctx.strokeStyle = marker.tint;
      ctx.lineWidth = close ? 2 : 1.35;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(cx - halfW, markerY);
      ctx.lineTo(cx + halfW, markerY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 11px "Noto Sans SC", "JetBrains Mono", sans-serif';
      const direction = marker.ghost && worldY !== markerY ? (worldY < markerY ? ' ↑' : ' ↓') : '';
      const label = `${marker.text} ${Math.floor(marker.depth)} 层${direction}`;
      const width = ctx.measureText(label).width + 14;
      const x = Math.min(cx + halfW + 4, vw - width - 8);
      roundRectPath(ctx, x, markerY - 9, width, 18, 6);
      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fgColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + width / 2, markerY);
      ctx.restore();
    }

    // 5. 升级版落点系统：高度联动接地阴影 + 实时危险/安全准星括号 + 下落引导线 + 旋转方向箭头
    const topSlab = s.slabs[s.activeIndex];
    const topSlabWorldY = s.activeIndex * PHYSICS.SLAB_PITCH;
    const topSlabY = surfaceY + (topSlabWorldY - s.camY);
    if (topSlab && s.activeIndex <= s.fogThrough) {
      const distAbove = Math.max(0, topSlabWorldY - (s.orbY + PHYSICS.ORB_RADIUS));
      const prox = Math.max(0, Math.min(1, 1 - distAbove / 72));
      const orbScreenY = surfaceY + (s.orbY - s.camY);
      const isDangerBelow = (s.surfaceHitType === 'hazard' || s.surfaceHitType === 'spikes') && !s.isOverdrive && s.invulnTimer <= 0;

      ctx.save();

      // 5a. 下落垂直微光引导线（下砸或高点窗口时浮现，一眼锁定落点）
      if (s.orbAlive && distAbove > 6 && (s.isHolding || s.peakReady > 0.12 || prox > 0.35)) {
        const lineStartY = orbScreenY + PHYSICS.ORB_RADIUS + 2;
        const lineEndY = topSlabY - 2;
        if (lineEndY > lineStartY) {
          ctx.strokeStyle = isDangerBelow ? hazardColor : fgColor;
          ctx.globalAlpha = s.isHolding ? 0.32 : 0.1 + prox * 0.18;
          ctx.lineWidth = s.isHolding ? 1.5 : 1;
          ctx.setLineDash(isDangerBelow ? [3, 4] : []);
          ctx.beginPath();
          ctx.moveTo(orbX, lineStartY);
          ctx.lineTo(orbX, lineEndY);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // 5b. 动态高度联动接地投影（越靠近板面越紧致清晰）
      if (s.orbAlive) {
        const shadowRx = 18.5 - prox * 5.2;
        const shadowRy = 4.4 - prox * 1.3;
        ctx.fillStyle = fgColor;
        ctx.globalAlpha = 0.08 + prox * 0.28;
        ctx.beginPath();
        ctx.ellipse(orbX, topSlabY + 1.5, shadowRx, shadowRy, 0, 0, TWO_PI);
        ctx.fill();
      }

      // 5c. 落点精确锁定括号与安全/危险微标（位于顶层板面上沿中央）
      const bracketSpread = 16.5 - prox * 6.5;
      const bracketH = 4.5 + prox * 1.5;
      ctx.strokeStyle = isDangerBelow ? hazardColor : bgColor;
      ctx.globalAlpha = isDangerBelow ? 0.85 : 0.65 + prox * 0.3;
      ctx.lineWidth = 1.6;
      // 左括号
      ctx.beginPath();
      ctx.moveTo(orbX - bracketSpread + 3, topSlabY + 2);
      ctx.lineTo(orbX - bracketSpread, topSlabY + 2);
      ctx.lineTo(orbX - bracketSpread, topSlabY + 2 + bracketH);
      // 右括号
      ctx.moveTo(orbX + bracketSpread - 3, topSlabY + 2);
      ctx.lineTo(orbX + bracketSpread, topSlabY + 2);
      ctx.lineTo(orbX + bracketSpread, topSlabY + 2 + bracketH);
      ctx.stroke();

      // 中央精准落点芯：安全为清晰白点，斜纹危险为锐利微叉
      if (isDangerBelow) {
        ctx.strokeStyle = hazardColor;
        ctx.globalAlpha = 0.72 + Math.sin(s.elapsed * 22) * 0.22;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(orbX - 3.5, topSlabY - 6.5);
        ctx.lineTo(orbX + 3.5, topSlabY - 0.5);
        ctx.moveTo(orbX + 3.5, topSlabY - 6.5);
        ctx.lineTo(orbX - 3.5, topSlabY - 0.5);
        ctx.stroke();
      } else {
        ctx.fillStyle = bgColor;
        ctx.globalAlpha = 0.7 + prox * 0.3;
        ctx.beginPath();
        ctx.arc(orbX, topSlabY + 5, 1.8 + prox * 1.1, 0, TWO_PI);
        ctx.fill();
      }

      // 5d. 瞬时破层板面高光切线（impactFlash）
      if (s.impactFlash > 0.02) {
        const flashW = halfW * (0.42 + (1 - s.impactFlash) * 0.72);
        ctx.strokeStyle = fgColor;
        ctx.globalAlpha = s.impactFlash * 0.78;
        ctx.lineWidth = 2.6 * s.impactFlash + 0.8;
        ctx.beginPath();
        ctx.moveTo(cx - flashW, topSlabY);
        ctx.lineTo(cx + flashW, topSlabY);
        ctx.stroke();
      }

      // 5e. 旋转方向指示箭头
      const dirSign = topSlab.currentVel >= 0 ? 1 : -1;
      const arrowX = cx + dirSign * (halfW + 14);
      const arrowY = topSlabY + PHYSICS.SLAB_HEIGHT * 0.5;
      ctx.strokeStyle = fgColor;
      ctx.globalAlpha = 0.58;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(arrowX - dirSign * 4, arrowY - 4);
      ctx.lineTo(arrowX + dirSign * 3, arrowY);
      ctx.lineTo(arrowX - dirSign * 4, arrowY + 4);
      ctx.stroke();
      ctx.restore();
    }

    // 6. 多层次 2.5D 建筑涟漪与冲击波动画
    for (let i = 0; i < s.ripples.length; i++) {
      const rp = s.ripples[i];
      const p = Math.max(0, Math.min(1, rp.life / rp.maxLife));
      const easeOut = 1 - Math.pow(1 - p, 3);
      const curR = PHYSICS.ORB_RADIUS * 0.65 + (rp.maxR - PHYSICS.ORB_RADIUS * 0.65) * easeOut;
      const ry = surfaceY + (rp.worldY - s.camY);
      const aspect = 0.27;
      const fade = Math.pow(1 - p, 1.45);

      ctx.save();
      ctx.strokeStyle = fgColor;

      // 主波纹环（随扩散平滑渐细）
      ctx.globalAlpha = fade * (rp.kind === 'bounce' ? 0.52 : 0.82);
      ctx.lineWidth = Math.max(0.6, rp.strokeWidth * (1 - p * 0.72));
      ctx.beginPath();
      ctx.ellipse(cx, ry, curR, curR * aspect, 0, 0, TWO_PI);
      ctx.stroke();

      // 内层回响波纹（延迟追随，呈现立体水波/建筑共振感）
      if (p > 0.08) {
        const p2 = Math.min(1, (p - 0.08) / 0.92);
        const ease2 = 1 - Math.pow(1 - p2, 2.4);
        const r2 = PHYSICS.ORB_RADIUS * 0.45 + (rp.maxR * 0.68 - PHYSICS.ORB_RADIUS * 0.45) * ease2;
        ctx.globalAlpha = (1 - p2) * (rp.kind === 'bounce' ? 0.28 : 0.48);
        ctx.lineWidth = Math.max(0.5, rp.strokeWidth * 0.55 * (1 - p2 * 0.6));
        ctx.beginPath();
        ctx.ellipse(cx, ry, r2, r2 * aspect, 0, 0, TWO_PI);
        ctx.stroke();
      }

      // 破层/暴击/星标/狂热：水平翼尖冲击刻度线
      if (rp.kind !== 'bounce') {
        const tickLen = 5 + easeOut * (rp.kind === 'crit' || rp.kind === 'overdrive' ? 12 : 6);
        ctx.globalAlpha = fade * 0.72;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - curR - tickLen, ry);
        ctx.lineTo(cx - curR + 2, ry);
        ctx.moveTo(cx + curR - 2, ry);
        ctx.lineTo(cx + curR + tickLen, ry);
        ctx.stroke();
      }

      // 重砸/狂热/护盾：外圈动力学虚线冲击波
      if (rp.kind === 'crit' || rp.kind === 'overdrive' || rp.kind === 'shield' || rp.kind === 'star') {
        const r3 = curR * 1.18;
        ctx.globalAlpha = fade * 0.48;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.ellipse(cx, ry, r3, r3 * aspect, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    }

    // 7. 玩家球体 + 高点重砸脉冲环 + 狂热进度环 + 护盾环
    if (s.orbAlive) {
      const orbScreenY = surfaceY + (s.orbY - s.camY);

      if (s.springFlight && orbScreenY < PHYSICS.ORB_RADIUS) {
        const markerY = Math.min(58, vh * .18);
        const spread = s.springFlight === 'ready' ? 8 + s.peakReady * 8 : 7;
        ctx.save();
        ctx.fillStyle = bgColor;
        ctx.strokeStyle = fgColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(orbX, markerY, 20, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        if (s.springFlight === 'ready') {
          ctx.arc(orbX, markerY, spread, 0, TWO_PI);
        } else {
          const direction = s.springFlight === 'diving' ? -1 : 1;
          ctx.moveTo(orbX - spread, markerY + 3 * direction);
          ctx.lineTo(orbX, markerY - 4 * direction);
          ctx.lineTo(orbX + spread, markerY + 3 * direction);
        }
        ctx.stroke();
        ctx.restore();
      }

      if ((s.loadout.orb === 'comet' || s.isOverdrive || s.isHolding) && s.orbTrail.length > 1) {
        for (let i = 0; i < s.orbTrail.length; i++) {
          const ty = surfaceY + (s.orbTrail[i] - s.camY);
          const frac = (i + 1) / (s.orbTrail.length + 1);
          ctx.save();
          ctx.globalAlpha = frac * (s.isOverdrive ? 0.28 : 0.16);
          ctx.fillStyle = fgColor;
          ctx.beginPath();
          ctx.arc(orbX, ty, PHYSICS.ORB_RADIUS * (0.4 + frac * 0.45), 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }
      }

      if (!s.isHolding && s.peakReady > 0.05 && s.phase === 'PLAYING') {
        const pr = PHYSICS.ORB_RADIUS + 4 + (1 - s.peakReady) * 14;
        ctx.save();
        ctx.strokeStyle = fgColor;
        ctx.globalAlpha = s.peakReady * 0.85;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(orbX, orbScreenY, pr, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      const ringProgress = s.isOverdrive
        ? Math.max(0, s.overdriveTimer / PHYSICS.OVERDRIVE_DURATION)
        : s.overdriveCharge;

      if (ringProgress > 0.01) {
        const ringR = PHYSICS.ORB_RADIUS + 9;
        ctx.save();
        ctx.strokeStyle = fgColor;
        ctx.globalAlpha = 0.16;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(orbX, orbScreenY, ringR, 0, TWO_PI);
        ctx.stroke();

        ctx.globalAlpha = s.overdriveCooldown > 0 && !s.isOverdrive ? 0.35 : 1;
        ctx.strokeStyle = fgColor;
        ctx.lineWidth = s.isOverdrive ? 3 : 2.5;
        if (s.overdriveCooldown > 0 && !s.isOverdrive) {
          ctx.setLineDash([4, 4]);
        }
        ctx.beginPath();
        ctx.arc(orbX, orbScreenY, ringR, -HALF_PI, -HALF_PI + TWO_PI * ringProgress);
        ctx.stroke();
        ctx.restore();
      }

      if (s.shieldCharges > 0) {
        const shieldR = PHYSICS.ORB_RADIUS + 15;
        ctx.save();
        ctx.translate(orbX, orbScreenY);
        ctx.rotate(s.elapsed * 1.6);
        ctx.strokeStyle = fgColor;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, shieldR, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      const blinkHidden = s.invulnTimer > 0 && Math.floor(s.elapsed * 16) % 2 === 0;

      if (s.isHolding && s.phase === 'PLAYING') {
        ctx.save();
        ctx.strokeStyle = fgColor;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(orbX - PHYSICS.ORB_RADIUS * 0.65, orbScreenY - PHYSICS.ORB_RADIUS - 4);
        ctx.lineTo(orbX - PHYSICS.ORB_RADIUS * 0.65, orbScreenY - PHYSICS.ORB_RADIUS - 22);
        ctx.moveTo(orbX + PHYSICS.ORB_RADIUS * 0.65, orbScreenY - PHYSICS.ORB_RADIUS - 4);
        ctx.lineTo(orbX + PHYSICS.ORB_RADIUS * 0.65, orbScreenY - PHYSICS.ORB_RADIUS - 22);
        ctx.stroke();
        ctx.restore();
      }

      if (!blinkHidden) {
        const showCharacter = s.loadout.orb === 'naiwa' || s.loadout.orb === 'slime' || s.loadout.orb === 'dafeiyu';
        const [pose, animationTime] = showCharacter ? getOrbAction(s) : ['idle', s.elapsed] as const;
        const contactOffset = showCharacter ? (1 - s.orbScaleY) * PHYSICS.ORB_RADIUS : 0;
        ctx.save();
        ctx.translate(orbX, orbScreenY + contactOffset);
        ctx.scale(s.orbScaleX, s.orbScaleY);
        drawOrbSkin(
          ctx,
          s.loadout.orb,
          PHYSICS.ORB_RADIUS,
          fgColor,
          bgColor,
          showCharacter && isSoft ? 0 : animationTime,
          s.loadout.customOrbImage,
          topSlab ? Math.sign(topSlab.currentVel) : 1,
          pose
        );
        ctx.restore();
      }

      if (s.phase === 'HITSTOP') {
        ctx.save();
        ctx.strokeStyle = '#E23D42';
        const impact = Math.max(0, Math.min(1, s.hitstopProgress ?? 0));
        const impactY = orbScreenY + PHYSICS.ORB_RADIUS;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(orbX, impactY, PHYSICS.ORB_RADIUS + 5, 0, TWO_PI);
        ctx.stroke();
        ctx.globalAlpha = 0.8 * (1 - impact);
        ctx.beginPath();
        ctx.arc(orbX, impactY, PHYSICS.ORB_RADIUS + 8 + 23 * impact, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      // 强化层长按刺破蓄力环（直观显示刺破进度，不暂停游戏）
      if (s.perkChargeProgress > 0.01 && s.phase === 'PLAYING') {
        const pr = PHYSICS.ORB_RADIUS + 13;
        ctx.save();
        ctx.strokeStyle = fgColor;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(orbX, orbScreenY, pr, 0, TWO_PI);
        ctx.stroke();

        ctx.globalAlpha = 0.96;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(orbX, orbScreenY, pr, -HALF_PI, -HALF_PI + TWO_PI * s.perkChargeProgress);
        ctx.stroke();
        ctx.restore();
      }

      if (s.combo >= 2 && s.phase === 'PLAYING') {
        ctx.save();
        ctx.fillStyle = fgColor;
        ctx.font = '700 13px "JetBrains Mono", "Noto Sans SC", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`×${String(s.combo).padStart(2, '0')}`, orbX + PHYSICS.ORB_RADIUS + 20, orbScreenY);
        ctx.restore();
      }
    }

    // 8. 飞溅几何碎片（支持 6 种特效形态）
    for (let i = 0; i < s.shards.length; i++) {
      const p = s.shards[i];
      const margin = Math.max(p.w, p.h) * 1.5 + s.shakeMag;
      if (p.x < -margin || p.x > vw + margin || p.y < -margin || p.y > vh + margin) continue;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = alpha;

      if (p.shape === 'tri') {
        ctx.beginPath();
        ctx.moveTo(0, -p.h * 0.7);
        ctx.lineTo(p.w * 0.65, p.h * 0.6);
        ctx.lineTo(-p.w * 0.65, p.h * 0.6);
        ctx.closePath();
        if (p.hatched) {
          ctx.fillStyle = bgColor;
          ctx.fill();
          ctx.strokeStyle = hazardColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = fgColor;
          ctx.fill();
        }
      } else if (p.shape === 'dot') {
        ctx.fillStyle = fgColor;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2.5, p.w * 0.34), 0, TWO_PI);
        ctx.fill();
      } else if (p.shape === 'line') {
        ctx.strokeStyle = fgColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-p.w * 0.75, 0);
        ctx.lineTo(p.w * 0.75, 0);
        ctx.stroke();
      } else if (p.shape === 'ring') {
        ctx.strokeStyle = fgColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(3, p.w * 0.42), 0, TWO_PI);
        ctx.stroke();
      } else if (p.shape === 'glitch') {
        ctx.fillStyle = p.hatched ? hazardColor : fgColor;
        ctx.fillRect(-p.w * 1.15, -p.h * 0.22, p.w * 2.3, Math.max(2.5, p.h * 0.44));
      } else if (p.shape === 'confetti') {
        ctx.fillStyle = p.hatched ? bgColor : fgColor;
        ctx.fillRect(-p.w * 0.85, -2, p.w * 1.7, 4);
        if (p.hatched) {
          ctx.strokeStyle = fgColor;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(-p.w * 0.85, -2, p.w * 1.7, 4);
        }
      } else if (p.shape === 'cross') {
        const arm = Math.max(4, p.w * 0.46);
        ctx.strokeStyle = fgColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-arm, 0);
        ctx.lineTo(arm, 0);
        ctx.moveTo(0, -arm);
        ctx.lineTo(0, arm);
        ctx.stroke();
      } else if (p.shape === 'hex') {
        const hr = Math.max(4, p.w * 0.42);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TWO_PI;
          const hx = Math.cos(a) * hr;
          const hy = Math.sin(a) * hr;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        if (p.hatched) {
          ctx.fillStyle = bgColor;
          ctx.fill();
          ctx.strokeStyle = fgColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = fgColor;
          ctx.fill();
        }
      } else if (p.shape === 'lightning') {
        const lw = Math.max(8, p.w * 0.9);
        ctx.strokeStyle = p.hatched ? hazardColor : fgColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-lw * 0.6, -4);
        ctx.lineTo(-lw * 0.1, 1);
        ctx.lineTo(lw * 0.15, -3);
        ctx.lineTo(lw * 0.65, 4);
        ctx.stroke();
      } else {
        if (p.hatched) {
          ctx.fillStyle = bgColor;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.strokeStyle = hazardColor;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.beginPath();
          ctx.moveTo(-p.w / 2, p.h / 2);
          ctx.lineTo(p.w / 2, -p.h / 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = fgColor;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
      }
      ctx.restore();
    }

    // 9. 圆角反色浮动提示（含弹性缩放弹出动画）
    for (let i = 0; i < s.floatTexts.length; i++) {
      const ft = s.floatTexts[i];
      const p = ft.life / ft.maxLife;
      const alpha = p < 0.72 ? 1 : Math.max(0, 1 - (p - 0.72) / 0.28);
      // 弹性弹出曲线：前 16% 快速放大至 1.09 倍再回落至 1.0
      let popScale = 1;
      if (p < 0.1) {
        popScale = 0.72 + (p / 0.1) * 0.37;
      } else if (p < 0.22) {
        popScale = 1.09 - ((p - 0.1) / 0.12) * 0.09;
      } else if (p > 0.78) {
        popScale = 1 - ((p - 0.78) / 0.22) * 0.08;
      }
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = alpha;
      ctx.font = ft.large
        ? '700 14px "Noto Sans SC", "Plus Jakarta Sans", sans-serif'
        : '700 12px "Noto Sans SC", "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const tw = ctx.measureText(ft.text).width + 20;
      const th = ft.large ? 30 : 25;
      roundRectPath(ctx, -tw / 2, -th / 2, tw, th, 9);
      ctx.fillStyle = fgColor;
      ctx.fill();
      ctx.fillStyle = bgColor;
      ctx.fillText(ft.text, 0, 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawCylindricalSlab(
    ctx: CanvasRenderingContext2D,
    slab: Slab,
    cx: number,
    halfW: number,
    y: number,
    palette: ReturnType<typeof resolveThemePalette>,
    isTopActive: boolean,
    towerStyle: TowerStyleId,
    elapsed: number,
    details: SlabRenderDetails
  ): void {
    const h = PHYSICS.SLAB_HEIGHT + (slab.core === 'head' ? PHYSICS.SLAB_PITCH * 2 : 0);
    const { fg: fgColor, bg: bgColor, hazard: hazardColor, hazardBg } = palette;
    const safeColor = slab.index % 2 === 0 ? palette.slab : palette.slabAlt;
    const debuff = slab.mechanic !== undefined && isDebuffMechanic(slab.mechanic.id);
    const markerColor = debuff ? hazardColor : fgColor;
    const segments: SlabSegment[] = details.corePhase === 'counter'
      ? [{ start: 0, end: TWO_PI, type: 'hazard' }]
      : getEffectiveSegments(slab, elapsed);

    ctx.fillStyle = bgColor;
    ctx.fillRect(cx - halfW, y, halfW * 2, h);

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const baseStart = seg.start + slab.angle;
      const baseEnd = seg.end + slab.angle;

      const kMin = Math.ceil((-HALF_PI - baseEnd) / TWO_PI);
      const kMax = Math.floor((HALF_PI - baseStart) / TWO_PI);

      for (let k = kMin; k <= kMax; k++) {
        const s0 = baseStart + k * TWO_PI;
        const s1 = baseEnd + k * TWO_PI;
        const c0 = Math.max(-HALF_PI, s0);
        const c1 = Math.min(HALF_PI, s1);
        if (c1 <= c0 + 0.001) continue;

        const x0 = cx + halfW * Math.sin(c0);
        const x1 = cx + halfW * Math.sin(c1);
        const segW = x1 - x0;
        if (segW < 0.5) continue;

        const segmentSafeColor = seg.color ? RESONANCE_COLORS[seg.color] : safeColor;
        if (details.distant) {
          ctx.fillStyle = seg.type === 'hazard' || seg.type === 'spikes' ? hazardColor
            : seg.mechanic ? markerColor : seg.type === 'safe' ? segmentSafeColor : fgColor;
          ctx.fillRect(x0, y, segW + 0.5, h);
          continue;
        }

        if (seg.type === 'safe') {
          ctx.fillStyle = segmentSafeColor;
          ctx.fillRect(x0, y, segW + 0.5, h);
          if (safeColor !== fgColor) {
            ctx.fillStyle = '#FFFFFF42';
            ctx.fillRect(x0, y, segW + 0.5, 4);
            ctx.fillStyle = '#00000020';
            ctx.fillRect(x0, y + h - 4, segW + 0.5, 4);
          }
          if (details.needle) {
            const center = baseStart + (seg.end - seg.start) / 2 + k * TWO_PI;
            if (center >= c0 && center <= c1) {
              ctx.fillStyle = '#214538';
              ctx.fillRect(cx + halfW * Math.sin(center) - 2, y + 3, 4, h - 6);
            }
          }
          if (seg.mechanic) {
            const key = slab.mechanic?.id ?? (slab.shieldPickup === 'timed' ? 'timedShield' : slab.shieldPickup ? 'shield' : 'supply');
            ctx.fillStyle = markerColor;
            ctx.fillRect(x0, y + 1, segW, h - 2);
            const center = (s0 + s1) * .5;
            if (center >= c0 && center <= c1 && segW >= 9) {
              paintMechanicIcon(ctx, key, cx + halfW * Math.sin(center), y + h / 2,
                Math.min(15, segW - 2), bgColor, key === 'conveyor' && slab.mechanic?.direction === -1);
            }
          }
        } else if (seg.type === 'armor') {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, y, segW, h);
          ctx.clip();

          ctx.fillStyle = fgColor;
          ctx.fillRect(x0, y, segW + 0.5, h);

          ctx.strokeStyle = bgColor;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x0 + 2, y + 3, Math.max(0, segW - 4), h - 6);

          const armorLabel = details.armorLabel === '?' || (details.armorLabel === 'V50' && seg.hp === 3)
            ? details.armorLabel : undefined;
          if (!details.hideArmor && (armorLabel || slab.core === 'head' || details.showArmorCount) && segW >= 20) {
            ctx.fillStyle = bgColor;
            ctx.font = `700 ${slab.core === 'head' ? 21 : 11}px monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(armorLabel ?? String(seg.hp ?? 1), (x0 + x1) * 0.5, y + h * 0.5);
          } else if (!details.hideArmor && seg.hp === 3 && segW >= 19) {
            const mid = (x0 + x1) * 0.5;
            for (let offset = -5; offset <= 5; offset += 5) {
              ctx.fillStyle = bgColor;
              ctx.fillRect(mid + offset - 1, y + h * 0.36, 2, h * 0.28);
            }
          } else if (!details.hideArmor && (seg.hp ?? 2) <= 1) {
            ctx.lineWidth = 2;
            ctx.beginPath();
            const midX = (x0 + x1) * 0.5;
            ctx.moveTo(midX - 8, y);
            ctx.lineTo(midX - 2, y + h * 0.45);
            ctx.lineTo(midX + 4, y + h * 0.6);
            ctx.lineTo(midX + 1, y + h);
            ctx.stroke();
          } else if (!details.hideArmor) {
            ctx.beginPath();
            ctx.moveTo(x0, y + h * 0.5);
            ctx.lineTo(x1, y + h * 0.5);
            ctx.stroke();
          }
          ctx.restore();
        } else if (seg.type === 'star') {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, y, segW, h);
          ctx.clip();

          ctx.fillStyle = fgColor;
          ctx.fillRect(x0, y, segW + 0.5, h);

          const midX = (x0 + x1) * 0.5;
          const midY = y + h * 0.5;
          const pulse = 1 + 0.16 * Math.sin(elapsed * 9);
          const rx = Math.min(segW * 0.34, 7.2) * pulse;
          const ry = 5.4 * pulse;
          if (segW > 8) {
            ctx.fillStyle = bgColor;
            ctx.beginPath();
            ctx.moveTo(midX, midY - ry);
            ctx.lineTo(midX + rx, midY);
            ctx.lineTo(midX, midY + ry);
            ctx.lineTo(midX - rx, midY);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        } else if (seg.type === 'gear') {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, y, segW, h);
          ctx.clip();

          ctx.fillStyle = fgColor;
          ctx.fillRect(x0, y, segW + 0.5, h);

          const midX = (x0 + x1) * 0.5;
          const midY = y + h * 0.5;
          ctx.strokeStyle = bgColor;
          ctx.lineWidth = 1.6;
          if (segW > 14) {
            ctx.beginPath();
            ctx.moveTo(midX - 6, midY - 2.5);
            ctx.lineTo(midX + 6, midY - 2.5);
            ctx.lineTo(midX + 2.5, midY - 5.5);
            ctx.moveTo(midX + 6, midY + 2.5);
            ctx.lineTo(midX - 6, midY + 2.5);
            ctx.lineTo(midX - 2.5, midY + 5.5);
            ctx.stroke();
          }
          ctx.restore();
        } else if (seg.type === 'gate') {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, y, segW, h);
          ctx.clip();

          ctx.fillStyle = fgColor;
          ctx.fillRect(x0, y, segW + 0.5, h);

          ctx.strokeStyle = bgColor;
          ctx.lineWidth = 2;
          ctx.strokeRect(x0 + 2, y + 2, Math.max(0, segW - 4), h - 4);

          const midX = (x0 + x1) * 0.5;
          const midY = y + h * 0.5;
          if (segW > 10) {
            ctx.fillStyle = bgColor;
            ctx.beginPath();
            ctx.arc(midX, midY, 2.8, 0, TWO_PI);
            ctx.fill();
          }
          ctx.restore();
        } else if (seg.type === 'spikes') {
          ctx.fillStyle = bgColor;
          ctx.fillRect(x0, y, segW, h);
          ctx.fillStyle = hazardColor;
          const teeth = Math.max(1, Math.round(segW / 9));
          for (let tooth = 0; tooth < teeth; tooth++) {
            const step = segW / teeth;
            const x = x0 + tooth * step;
            ctx.beginPath();
            ctx.moveTo(x, y + h - 2);
            ctx.lineTo(x + step * .5, y + 2);
            ctx.lineTo(x + step, y + h - 2);
            ctx.fill();
          }
        } else if (seg.type === 'perk_1' || seg.type === 'perk_2' || seg.type === 'perk_3') {
          drawPerkSlabSegment(
            ctx,
            seg.type,
            x0,
            y,
            segW,
            h,
            fgColor,
            bgColor,
            isTopActive
          );
        } else if (seg.echo) {
          ctx.fillStyle = hazardColor;
          ctx.fillRect(x0, y, segW + .5, h);
          if (segW >= 8) {
            ctx.strokeStyle = hazardBg;
            ctx.setLineDash([3, 3]);
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x0 + 2, y + 3, segW - 4, h - 6);
            ctx.setLineDash([]);
          }
        } else {
          drawHazardTexture(
            ctx,
            towerStyle,
            cx,
            halfW,
            slab.angle,
            c0,
            c1,
            x0,
            y,
            segW,
            h,
            hazardColor,
            hazardBg,
            details.hatchQuality
          );

          if (slab.breatheAmp > 0) {
            ctx.strokeStyle = hazardColor;
            ctx.lineWidth = 3;
            if (s0 > -HALF_PI + 0.02 && s0 < HALF_PI - 0.02) {
              ctx.beginPath();
              ctx.moveTo(x0, y);
              ctx.lineTo(x0, y + h);
              ctx.stroke();
            }
            if (s1 > -HALF_PI + 0.02 && s1 < HALF_PI - 0.02) {
              ctx.beginPath();
              ctx.moveTo(x1, y);
              ctx.lineTo(x1, y + h);
              ctx.stroke();
            }
          }
        }

        ctx.strokeStyle = fgColor;
        ctx.lineWidth = 1.6;
        if (s0 > -HALF_PI + 0.01 && s0 < HALF_PI - 0.01) {
          ctx.beginPath();
          ctx.moveTo(x0, y);
          ctx.lineTo(x0, y + h);
          ctx.stroke();
        }
      }
    }

    if (details.corePhase === 'warning') {
      ctx.fillStyle = '#F5A52352';
      ctx.fillRect(cx - halfW, y, halfW * 2, h);
    }
    ctx.strokeStyle = details.corePhase === 'warning' ? '#A94120' : fgColor;
    ctx.lineWidth = isTopActive ? 2 : 1.4;
    ctx.strokeRect(cx - halfW, y, halfW * 2, h);

    const mandatory = debuff && !slab.mechanic?.band;
    if (mandatory) {
      ctx.fillStyle = hazardColor;
      ctx.fillRect(cx - halfW, y + 1, halfW * 2, 2);
    }
    if ((!slab.pickupBand && (slab.shieldPickup || slab.supplyPerk)) || (slab.mechanic && !slab.mechanic.band)) {
      const icon = slab.mechanic?.id ?? (slab.shieldPickup === 'timed' ? 'timedShield' : slab.shieldPickup ? 'shield' : 'supply');
      const supplyName = isTopActive && slab.supplyPerk ? RUN_PERKS.find(({ id }) => id === slab.supplyPerk)?.name : undefined;
      ctx.save();
      ctx.font = 'bold 11px system-ui, sans-serif';
      const width = Math.min(halfW * 1.9, supplyName ? ctx.measureText(supplyName).width + 31 : 25);
      const left = cx - width / 2;
      ctx.fillStyle = markerColor;
      ctx.fillRect(left, y + 1, width, h - 2);
      paintMechanicIcon(ctx, icon, supplyName ? left + 12 : cx, y + h / 2, Math.min(15, width - 2), bgColor,
        icon === 'conveyor' && slab.mechanic?.direction === -1);
      if (supplyName) {
        ctx.fillStyle = bgColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(supplyName, left + 23, y + h / 2, Math.max(1, width - 27));
      }
      ctx.restore();
    }
    if (details.distant) return;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.moveTo(cx - halfW + 5, y);
    ctx.lineTo(cx - halfW + 5, y + h);
    ctx.moveTo(cx + halfW - 5, y);
    ctx.lineTo(cx + halfW - 5, y + h);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawSlowMotionFrame(
  ctx: CanvasRenderingContext2D,
  state: RenderState,
  foreground: string,
  accent: string,
  calm: boolean
): void {
  const shortSide = Math.min(state.vw, state.vh);
  const lockProgress = Math.min(1, state.slowMoAge / 0.13);
  const recoil = calm ? 0 : (1 - lockProgress) ** 3;
  const inset = Math.max(8, Math.min(16, shortSide * 0.028)) - recoil * 4;
  const fade = Math.min(1, state.slowMoTimer / 0.18);
  const cornerLength = Math.min(30, Math.max(14, shortSide * 0.06));
  const cut = cornerLength * 0.3;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = foreground;
  ctx.globalAlpha = fade * (calm ? 0.15 : 0.26);
  ctx.lineWidth = 1;
  ctx.setLineDash([9, 6, 2, 6]);
  ctx.lineDashOffset = calm ? 0 : -state.slowMoAge * 24;
  roundRectPath(ctx, inset, inset, state.vw - inset * 2, state.vh - inset * 2, cut + 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.globalAlpha = fade * (calm ? 0.32 : 0.58 + recoil * 0.24);
  ctx.lineWidth = calm ? 1.6 : 2.2;
  traceFrameCorners(ctx, inset, state.vw, state.vh, cornerLength, cut);
  ctx.stroke();

  if (!calm && !state.performanceMode) {
    ctx.globalAlpha = fade * (0.64 + recoil * 0.2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.25;
    traceFrameCorners(ctx, inset + 4, state.vw, state.vh, cornerLength * 0.62, cut * 0.56);
    ctx.stroke();
  }
  ctx.restore();
}

function traceFrameCorners(
  ctx: CanvasRenderingContext2D, inset: number, width: number, height: number, length: number, cut: number
): void {
  ctx.beginPath();
  for (const sideX of [1, -1]) {
    const x = sideX > 0 ? inset : width - inset;
    for (const sideY of [1, -1]) {
      const y = sideY > 0 ? inset : height - inset;
      ctx.moveTo(x, y + sideY * length);
      ctx.lineTo(x, y + sideY * cut);
      ctx.lineTo(x + sideX * cut, y);
      ctx.lineTo(x + sideX * length, y);
    }
  }
}

function drawDepthMilestone(
  ctx: CanvasRenderingContext2D,
  digits: string,
  x: number,
  y: number,
  state: RenderState,
  maxWidth?: number
): void {
  const age = state.elapsed - state.depthMilestoneAt;
  const duration = 1.05;
  if (age < 0 || age >= duration) return;

  const progress = age / duration;
  const calm = state.softMode || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const width = Math.min(ctx.measureText(digits).width, maxWidth ?? Infinity);
  ctx.save();
  ctx.globalAlpha = (calm ? 0.65 : 0.91) * (1 - Math.pow(progress, 2.4));
  if (calm) {
    ctx.fillStyle = '#BF8A37';
  } else {
    const sweep = x - width * 0.85 + width * 1.7 * progress;
    const gold = ctx.createLinearGradient(sweep - width * 0.36, y, sweep + width * 0.36, y);
    gold.addColorStop(0, '#9B691B');
    gold.addColorStop(0.33, '#E8B94E');
    gold.addColorStop(0.53, '#FFF2B1');
    gold.addColorStop(0.8, '#DDA53C');
    gold.addColorStop(1, '#9B691B');
    ctx.fillStyle = gold;
    ctx.shadowColor = '#D7A13985';
    ctx.shadowBlur = 8 * (1 - progress);
  }
  ctx.fillText(digits, x, y, maxWidth);
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

const HATCH_PHASES = 24;
const HATCH_STEP = 0.145;
const hatchTextures = new WeakMap<CanvasRenderingContext2D, Map<string, HTMLCanvasElement[]>>();
const compactHatchPatterns = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern>>();

function drawCompactHatch(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, fg: string, bg: string): boolean {
  let patterns = compactHatchPatterns.get(ctx);
  if (!patterns) {
    patterns = new Map();
    compactHatchPatterns.set(ctx, patterns);
  }
  const key = `${fg}/${bg}`;
  let pattern = patterns.get(key);
  if (!pattern) {
    const tile = document.createElement('canvas');
    tile.width = 8;
    tile.height = 16;
    const surface = tile.getContext('2d', { alpha: false });
    if (!surface) return false;
    surface.fillStyle = bg;
    surface.fillRect(0, 0, 8, 16);
    surface.strokeStyle = fg;
    surface.lineWidth = 1.6;
    surface.beginPath();
    for (let offset = -8; offset <= 8; offset += 8) {
      surface.moveTo(offset, 16);
      surface.lineTo(offset + 8, 0);
    }
    surface.stroke();
    const stamp = ctx.createPattern(tile, 'repeat');
    if (!stamp) return false;
    pattern = stamp;
    if (patterns.size >= 8) patterns.delete(patterns.keys().next().value!);
    patterns.set(key, pattern);
  }
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, width, height);
  return true;
}

function drawCachedHatch(
  ctx: CanvasRenderingContext2D, cx: number, halfW: number, angle: number,
  x: number, y: number, width: number, height: number, fg: string, bg: string,
): boolean {
  const tileWidth = Math.ceil(halfW * 2);
  const tileHeight = Math.ceil(height);
  const scale = 2;
  const key = `${tileWidth}/${tileHeight}/${fg}/${bg}`;
  let palettes = hatchTextures.get(ctx);
  if (!palettes) {
    palettes = new Map();
    hatchTextures.set(ctx, palettes);
  }
  let frames = palettes.get(key);
  if (!frames) {
    if (palettes.size >= 4) palettes.delete(palettes.keys().next().value!);
    frames = [];
    palettes.set(key, frames);
  }
  const phase = Math.round(angle / HATCH_STEP * HATCH_PHASES) % HATCH_PHASES;
  let tile = frames[phase];
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = tileWidth * scale;
    tile.height = tileHeight * scale;
    const surface = tile.getContext('2d', { alpha: false });
    if (!surface) return false;
    surface.scale(scale, scale);
    surface.fillStyle = bg;
    surface.fillRect(0, 0, tileWidth, tileHeight);
    surface.strokeStyle = fg;
    surface.lineWidth = 1.65;
    surface.beginPath();
    const radius = tileWidth * 0.5;
    const offset = phase * HATCH_STEP / HATCH_PHASES;
    for (let theta = offset - Math.ceil((HALF_PI + 0.27) / HATCH_STEP) * HATCH_STEP; theta <= HALF_PI + 0.15; theta += HATCH_STEP) {
      if (theta + 0.12 < -HALF_PI - 0.15) continue;
      const from = Math.max(-HALF_PI, Math.min(HALF_PI, theta));
      const to = Math.max(-HALF_PI, Math.min(HALF_PI, theta + 0.12));
      surface.moveTo(radius * (1 + Math.sin(from)), tileHeight + 1);
      surface.lineTo(radius * (1 + Math.sin(to)), -1);
    }
    surface.stroke();
    frames[phase] = tile;
  }
  const ratio = tile.width / (halfW * 2);
  const sourceLeft = Math.max(0, (x - cx + halfW) * ratio);
  const sourceWidth = Math.min(width * ratio, tile.width - sourceLeft);
  ctx.drawImage(tile, sourceLeft, 0, sourceWidth, tile.height, x, y, sourceWidth / ratio, height);
  return true;
}

export function drawHazardTexture(
  ctx: CanvasRenderingContext2D,
  style: TowerStyleId,
  cx: number,
  halfW: number,
  slabAngle: number,
  c0: number,
  c1: number,
  x0: number,
  y: number,
  segW: number,
  h: number,
  fgColor: string,
  bgColor: string,
  hatchQuality: 'full' | 'cached' | 'compact' = 'full'
): void {
  if (style === 'hatch') {
    if (hatchQuality === 'compact' && drawCompactHatch(ctx, x0, y, segW, h, fgColor, bgColor)) return;
    if (hatchQuality === 'cached' && drawCachedHatch(ctx, cx, halfW, slabAngle, x0, y, segW, h, fgColor, bgColor)) return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y, segW, h);
  ctx.clip();

  ctx.fillStyle = bgColor;
  ctx.fillRect(x0, y, segW, h);

  ctx.strokeStyle = fgColor;
  const localStart = c0 - slabAngle;
  const localEnd = c1 - slabAngle;

  if (style === 'bars') {
    ctx.lineWidth = 2.2;
    const step = 0.13;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    ctx.beginPath();
    for (let hi = first; hi <= last; hi++) {
      const th = hi * step + slabAngle;
      if (th < -HALF_PI - 0.1 || th > HALF_PI + 0.1) continue;
      const x = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, th)));
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + h);
    }
    ctx.stroke();
  } else if (style === 'grid') {
    ctx.lineWidth = 1.3;
    const step = 0.16;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    ctx.beginPath();
    for (let hi = first; hi <= last; hi++) {
      const th = hi * step + slabAngle;
      if (th < -HALF_PI - 0.1 || th > HALF_PI + 0.1) continue;
      const x = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, th)));
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + h);
    }
    ctx.moveTo(x0, y + h * 0.35);
    ctx.lineTo(x0 + segW, y + h * 0.35);
    ctx.moveTo(x0, y + h * 0.7);
    ctx.lineTo(x0 + segW, y + h * 0.7);
    ctx.stroke();
  } else if (style === 'double') {
    const step = 0.19;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    for (let hi = first; hi <= last; hi++) {
      const tb = hi * step + slabAngle;
      const tt = tb + 0.12;
      if (tt < -HALF_PI - 0.15 || tb > HALF_PI + 0.15) continue;
      const xb = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, tb)));
      const xt = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, tt)));
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(xb, y + h + 1);
      ctx.lineTo(xt, y - 1);
      ctx.stroke();

      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xb + 4.5, y + h + 1);
      ctx.lineTo(xt + 4.5, y - 1);
      ctx.stroke();
    }
  } else if (style === 'chevron') {
    ctx.lineWidth = 1.8;
    const step = 0.17;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    ctx.beginPath();
    for (let hi = first; hi <= last; hi++) {
      const th = hi * step + slabAngle;
      const thMid = th + 0.08;
      if (thMid < -HALF_PI - 0.15 || th > HALF_PI + 0.15) continue;
      const xa = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, th)));
      const xm = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, thMid)));
      ctx.moveTo(xa, y);
      ctx.lineTo(xm, y + h * 0.5);
      ctx.lineTo(xa, y + h);
    }
    ctx.stroke();
  } else if (style === 'dots') {
    ctx.fillStyle = fgColor;
    const step = 0.15;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    for (let hi = first; hi <= last; hi++) {
      const th = hi * step + slabAngle;
      if (th < -HALF_PI - 0.1 || th > HALF_PI + 0.1) continue;
      const x = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, th)));
      const dotR = Math.max(1.2, 2.2 * Math.cos(Math.max(-HALF_PI, Math.min(HALF_PI, th))));
      const rowOffset = hi % 2 === 0 ? 0.3 : 0.7;
      ctx.beginPath();
      ctx.arc(x, y + h * rowOffset, dotR, 0, TWO_PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y + h * (1 - rowOffset), dotR * 0.72, 0, TWO_PI);
      ctx.fill();
    }
  } else if (style === 'zigzag') {
    ctx.lineWidth = 1.8;
    const step = 0.16;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    ctx.beginPath();
    for (let hi = first; hi <= last; hi++) {
      const t0 = hi * step + slabAngle;
      const t1 = t0 + step * 0.5;
      const t2 = t0 + step;
      if (t2 < -HALF_PI - 0.15 || t0 > HALF_PI + 0.15) continue;
      const xA = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, t0)));
      const xB = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, t1)));
      const xC = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, t2)));
      ctx.moveTo(xA, y + h * 0.25);
      ctx.lineTo(xB, y + h * 0.78);
      ctx.lineTo(xC, y + h * 0.25);
    }
    ctx.stroke();
  } else if (style === 'bricks') {
    ctx.lineWidth = 1.4;
    const step = 0.22;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    ctx.beginPath();
    ctx.moveTo(x0, y + h * 0.5);
    ctx.lineTo(x0 + segW, y + h * 0.5);
    for (let hi = first; hi <= last; hi++) {
      const thTop = hi * step + slabAngle;
      const thBot = (hi + 0.5) * step + slabAngle;
      if (thTop >= -HALF_PI - 0.1 && thTop <= HALF_PI + 0.1) {
        const xt = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, thTop)));
        ctx.moveTo(xt, y);
        ctx.lineTo(xt, y + h * 0.5);
      }
      if (thBot >= -HALF_PI - 0.1 && thBot <= HALF_PI + 0.1) {
        const xb = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, thBot)));
        ctx.moveTo(xb, y + h * 0.5);
        ctx.lineTo(xb, y + h);
      }
    }
    ctx.stroke();
  } else if (style === 'pulse_wave') {
    ctx.lineWidth = 1.9;
    const step = 0.18;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    ctx.beginPath();
    for (let hi = first; hi <= last; hi++) {
      const t0 = hi * step + slabAngle;
      const t1 = t0 + step * 0.3;
      const t2 = t0 + step * 0.55;
      const t3 = t0 + step * 0.8;
      if (t3 < -HALF_PI - 0.15 || t0 > HALF_PI + 0.15) continue;
      const xA = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, t0)));
      const xB = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, t1)));
      const xC = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, t2)));
      const xD = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, t3)));
      ctx.moveTo(xA, y + h * 0.55);
      ctx.lineTo(xB, y + h * 0.16);
      ctx.lineTo(xC, y + h * 0.86);
      ctx.lineTo(xD, y + h * 0.55);
    }
    ctx.stroke();
  } else {
    ctx.lineWidth = 1.65;
    const step = 0.145;
    const first = Math.floor(localStart / step) - 1;
    const last = Math.ceil(localEnd / step) + 1;
    ctx.beginPath();
    for (let hi = first; hi <= last; hi++) {
      const tb = hi * step + slabAngle;
      const tt = tb + 0.12;
      if (tt < -HALF_PI - 0.15 || tb > HALF_PI + 0.15) continue;
      const xb = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, tb)));
      const xt = cx + halfW * Math.sin(Math.max(-HALF_PI, Math.min(HALF_PI, tt)));
      ctx.moveTo(xb, y + h + 1);
      ctx.lineTo(xt, y - 1);
    }
    ctx.stroke();
  }

  ctx.restore();
}

type OrbPose = 'idle' | 'bounce' | 'dive' | 'laugh' | 'overdrive' | 'shock' | 'look' | 'relief' | 'deflect' | 'celebrate';

function getOrbAction(s: RenderState): readonly [OrbPose, number] {
  const sinceBreak = s.elapsed - s.lastBreachAt;
  const sinceDeflect = s.elapsed - s.shieldDeflectedAt;
  if (s.phase === 'HITSTOP') return ['shock', 0];
  if (s.phase === 'STAGE_CLEAR') return ['celebrate', s.elapsed];
  if (s.isOverdrive) return ['overdrive', s.elapsed];
  if (s.isHolding) return ['dive', s.elapsed];
  if (sinceDeflect < 0.45) return ['deflect', sinceDeflect];
  if (s.nearMissFlash > 0) return ['relief', (1 - s.nearMissFlash) / 4.5];
  if (sinceBreak < 0.6) return ['laugh', sinceBreak];
  if (s.peakReady > 0.55) return ['look', (1 - s.peakReady) * 0.48];
  if (s.orbVy < -80) return ['bounce', s.elapsed];
  return ['idle', s.elapsed];
}

const NAIWA_FRAME_WIDTH = 96;
const NAIWA_FRAME_HEIGHT = 104;
const NAIWA_ANIMATIONS = {
  idle: { row: 0, frames: 7, fps: 5 },
  bounce: { row: 1, frames: 4, fps: 12 },
  dive: { row: 2, frames: 3, fps: 0 },
  laugh: { row: 3, frames: 5, fps: 10 },
  overdrive: { row: 3, frames: 5, fps: 16 },
  shock: { row: 4, frames: 1, fps: 0 },
  look: { row: 5, frames: 6, fps: 25 },
  relief: { row: 6, frames: 6, fps: 24 },
  deflect: { row: 7, frames: 5, fps: 14 },
  celebrate: { row: 1, frames: 4, fps: 8 },
} satisfies Record<OrbPose, { row: number; frames: number; fps: number }>;

let naiwaSprite: HTMLImageElement | undefined;
let slimeSprite: HTMLImageElement | undefined;
let dafeiyuSprite: HTMLImageElement | undefined;

function getNaiwaSprite(): HTMLImageElement {
  if (!naiwaSprite) {
    naiwaSprite = new Image();
    naiwaSprite.src = `${import.meta.env.BASE_URL}assets/naiwa/spritesheet.webp`;
  }
  return naiwaSprite;
}

function getSlimeSprite(): HTMLImageElement {
  if (!slimeSprite) {
    slimeSprite = new Image();
    slimeSprite.src = `${import.meta.env.BASE_URL}assets/slime/spritesheet.png`;
  }
  return slimeSprite;
}

function getDafeiyuSprite(): HTMLImageElement {
  if (!dafeiyuSprite) {
    dafeiyuSprite = new Image();
    dafeiyuSprite.src = `${import.meta.env.BASE_URL}assets/dafeiyu/spritesheet.webp`;
  }
  return dafeiyuSprite;
}

function drawDafeiyuOrb(ctx: CanvasRenderingContext2D, r: number, lookDir: number, pose: OrbPose, elapsed: number): boolean {
  const sprite = getDafeiyuSprite();
  if (!sprite.complete || !sprite.naturalWidth) return false;
  const facingSide = pose === 'dive' || pose === 'look';
  const jumping = pose === 'bounce' || pose === 'celebrate';
  const cheering = pose === 'laugh' || pose === 'overdrive';
  const row = pose === 'shock' ? 5 : facingSide ? (lookDir < 0 ? 2 : 1) : jumping ? 4 : cheering ? 3 : 0;
  const frames = [6, 8, 8, 4, 5, 8][row];
  const frame = Math.floor(elapsed * (row === 0 ? 5 : 12)) % frames;
  const height = r * 3.1;
  const width = height * 192 / 208;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, frame * 192, row * 208, 192, 208, -width / 2, r * 1.2 - height, width, height);
  ctx.restore();
  return true;
}

function drawSlimeOrb(ctx: CanvasRenderingContext2D, r: number, lookDir: number, pose: OrbPose, elapsed: number): boolean {
  const sprite = getSlimeSprite();
  if (!sprite.complete || !sprite.naturalWidth) return false;
  const sideView = pose === 'look' || pose === 'dive';
  const row = sideView ? (lookDir < 0 ? 3 : 1) : 0;
  const frame = pose === 'shock' ? 2 : Math.floor(elapsed * (pose === 'idle' ? 5 : 12)) % 4;
  const width = r * 2.9;
  const height = width * 0.9;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, frame * 32 + 6, row * 32 + 7, 20, 18, -width / 2, r - height, width, height);
  ctx.restore();
  return true;
}

function drawNaiwaOrb(
  ctx: CanvasRenderingContext2D,
  r: number,
  lookDir: number,
  pose: OrbPose,
  elapsed: number
): boolean {
  const sprite = getNaiwaSprite();
  if (!sprite.complete || !sprite.naturalWidth) return false;

  const { row, frames, fps } = NAIWA_ANIMATIONS[pose];
  const frame = Math.floor(elapsed * fps);
  const playsOnce = pose === 'laugh' || pose === 'look' || pose === 'relief' || pose === 'deflect';
  const column =
    playsOnce ? Math.min(frame, frames - 1) :
    pose === 'dive' && elapsed > 0 ? (lookDir > 0 ? 1 : lookDir < 0 ? 2 : 0) :
    frame % frames;
  const height = r * 3;
  const width = height * NAIWA_FRAME_WIDTH / NAIWA_FRAME_HEIGHT;
  ctx.drawImage(
    sprite,
    column * NAIWA_FRAME_WIDTH, row * NAIWA_FRAME_HEIGHT,
    NAIWA_FRAME_WIDTH, NAIWA_FRAME_HEIGHT,
    -width / 2, r - height, width, height
  );
  return true;
}

export function drawOrbSkin(
  ctx: CanvasRenderingContext2D,
  skin: OrbSkinId,
  r: number,
  fg: string,
  bg: string,
  elapsed: number,
  customImage: string | null = null,
  lookDir = 1,
  pose: OrbPose = 'idle'
): void {
  if (skin === 'custom_image') {
    const img = getCachedOrbImage(customImage);
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.clip();
      ctx.drawImage(img, -r, -r, r * 2, r * 2);
      ctx.restore();

      ctx.strokeStyle = fg;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.stroke();
      return;
    }
  }

  switch (skin) {
    case 'slime':
    case 'dafeiyu':
    case 'naiwa': {
      const drawCharacter = skin === 'slime' ? drawSlimeOrb : skin === 'dafeiyu' ? drawDafeiyuOrb : drawNaiwaOrb;
      if (drawCharacter(ctx, r, lookDir, pose, elapsed)) break;
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      break;
    }
    case 'hollow': {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = fg;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, TWO_PI);
      ctx.fill();
      break;
    }
    case 'diamond': {
      ctx.save();
      ctx.rotate(Math.sin(elapsed * 2.5) * 0.15);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.16);
      ctx.lineTo(r * 1.05, 0);
      ctx.lineTo(0, r * 1.16);
      ctx.lineTo(-r * 1.05, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = bg;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.lineTo(r * 0.52, 0);
      ctx.lineTo(0, r * 0.62);
      ctx.lineTo(-r * 0.52, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'crosshair': {
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = bg;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, 0);
      ctx.lineTo(r * 0.55, 0);
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(0, r * 0.55);
      ctx.stroke();
      ctx.strokeStyle = fg;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 1.28, 0);
      ctx.lineTo(-r * 0.95, 0);
      ctx.moveTo(r * 0.95, 0);
      ctx.lineTo(r * 1.28, 0);
      ctx.moveTo(0, -r * 1.28);
      ctx.lineTo(0, -r * 0.95);
      ctx.moveTo(0, r * 0.95);
      ctx.lineTo(0, r * 1.28);
      ctx.stroke();
      break;
    }
    case 'sawblade': {
      ctx.save();
      ctx.rotate(elapsed * 5.2);
      const teeth = 10;
      ctx.fillStyle = fg;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const ang = (i / (teeth * 2)) * TWO_PI;
        const rad = i % 2 === 0 ? r * 1.15 : r * 0.78;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'prism_eye': {
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.72, r * 0.44, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(lookDir * r * 0.2, 0, r * 0.26, 0, TWO_PI);
      ctx.fill();
      break;
    }
    case 'pixel': {
      const s = r * 1.68;
      ctx.fillStyle = fg;
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.fillStyle = bg;
      ctx.fillRect(-s * 0.28, -s * 0.28, s * 0.24, s * 0.24);
      ctx.strokeStyle = bg;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-s / 2 + 2.5, -s / 2 + 2.5, s - 5, s - 5);
      break;
    }
    case 'orbit': {
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, TWO_PI);
      ctx.fill();
      const a1 = elapsed * 4.2;
      const a2 = a1 + Math.PI;
      const or = r * 1.15;
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(Math.cos(a1) * or, Math.sin(a1) * or * 0.55, 3.2, 0, TWO_PI);
      ctx.arc(Math.cos(a2) * or, Math.sin(a2) * or * 0.55, 3.2, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = fg;
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, or, or * 0.55, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    }
    case 'taiji': {
      ctx.save();
      ctx.rotate(elapsed * 2.2);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1.2, -HALF_PI, HALF_PI);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, -r * 0.48, r * 0.48, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, r * 0.48, r * 0.48, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, -r * 0.48, r * 0.16, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, r * 0.48, r * 0.16, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = fg;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'comet': {
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = bg;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, -HALF_PI * 1.4, HALF_PI * 0.4);
      ctx.stroke();
      break;
    }
    case 'hex_core': {
      ctx.save();
      ctx.rotate(elapsed * 0.7);
      ctx.fillStyle = fg;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TWO_PI - HALF_PI;
        const x = Math.cos(a) * r * 1.08;
        const y = Math.sin(a) * r * 1.08;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      const pulse = 0.34 + 0.08 * Math.sin(elapsed * 6);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r * pulse, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = bg;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TWO_PI - HALF_PI;
        const x = Math.cos(a) * r * 0.7;
        const y = Math.sin(a) * r * 0.7;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'shuriken': {
      ctx.save();
      ctx.rotate(elapsed * 6.4);
      ctx.fillStyle = fg;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TWO_PI;
        const rad = i % 2 === 0 ? r * 1.24 : r * 0.42;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'eclipse': {
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.94, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(r * 0.26, -r * 0.14, r * 0.64, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = fg;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, TWO_PI);
      ctx.stroke();
      break;
    }
    case 'radar': {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = fg;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.save();
      ctx.rotate(elapsed * 3.8);
      ctx.fillStyle = fg;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 0.92, -0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.92, 0);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, TWO_PI);
      ctx.fill();
      break;
    }
    case 'cube_wire': {
      ctx.save();
      ctx.rotate(elapsed * 1.8);
      const s1 = r * 1.45;
      ctx.strokeStyle = fg;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-s1 / 2, -s1 / 2, s1, s1);
      ctx.rotate(-elapsed * 3.2 + Math.PI / 4);
      const s2 = r * 0.95;
      ctx.fillStyle = fg;
      ctx.fillRect(-s2 / 2, -s2 / 2, s2, s2);
      ctx.fillStyle = bg;
      ctx.fillRect(-s2 * 0.22, -s2 * 0.22, s2 * 0.44, s2 * 0.44);
      ctx.restore();
      break;
    }
    case 'singularity': {
      ctx.save();
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = fg;
      ctx.lineWidth = 1.6;
      ctx.rotate(elapsed * 2.4);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.24, r * 0.44, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.24, r * 0.44, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'classic':
    default: {
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.fillRect(-5, -6, 3.6, 3.6);
      break;
    }
  }
}

export function renderSkinPreviewCanvas(
  canvas: HTMLCanvasElement,
  category: 'orb' | 'fx' | 'tower',
  skinId: string,
  theme: CustomThemeConfig = DEFAULT_THEME,
  customImage: string | null = null
): void | (() => void) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = 88;
  const h = 56;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (category === 'orb') {
    const sprite = skinId === 'naiwa' ? getNaiwaSprite()
      : skinId === 'slime' ? getSlimeSprite()
      : skinId === 'dafeiyu' ? getDafeiyuSprite() : null;
    const drawPreview = () => {
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, sprite ? 34 : h / 2);
      drawOrbSkin(ctx, skinId as OrbSkinId, 15, theme.fg, theme.bg, sprite ? 0 : 0.9, customImage, 1);
      ctx.restore();
    };
    drawPreview();
    if (sprite && !sprite.complete) {
      sprite.addEventListener('load', drawPreview, { once: true });
      return () => sprite.removeEventListener('load', drawPreview);
    }
    return;
  }

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);

  if (category === 'tower') {
    const palette = resolveThemePalette(theme);
    const segW = 68;
    const x0 = (w - segW) / 2;
    const y0 = (h - 20) / 2;
    drawHazardTexture(
      ctx,
      skinId as TowerStyleId,
      w / 2,
      segW / 2,
      0.2,
      -HALF_PI,
      HALF_PI,
      x0,
      y0,
      segW,
      20,
      palette.hazard,
      palette.hazardBg
    );
    ctx.strokeStyle = theme.fg;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x0, y0, segW, 20);
  } else {
    const fx = skinId as FxStyleId;
    ctx.fillStyle = theme.fg;
    ctx.strokeStyle = theme.fg;
    const pts = [
      { x: 24, y: 20, s: 8, a: 0.3 },
      { x: 44, y: 14, s: 10, a: -0.4 },
      { x: 64, y: 22, s: 7, a: 0.6 },
      { x: 32, y: 38, s: 9, a: -0.2 },
      { x: 56, y: 37, s: 8, a: 0.5 },
    ];
    for (const p of pts) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      if (fx === 'shards') {
        ctx.beginPath();
        ctx.moveTo(0, -p.s * 0.7);
        ctx.lineTo(p.s * 0.65, p.s * 0.6);
        ctx.lineTo(-p.s * 0.65, p.s * 0.6);
        ctx.closePath();
        ctx.fill();
      } else if (fx === 'ink') {
        ctx.beginPath();
        ctx.arc(0, 0, p.s * 0.42, 0, TWO_PI);
        ctx.fill();
      } else if (fx === 'sparks') {
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-p.s * 0.7, 0);
        ctx.lineTo(p.s * 0.7, 0);
        ctx.stroke();
      } else if (fx === 'rings') {
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, p.s * 0.48, 0, TWO_PI);
        ctx.stroke();
      } else if (fx === 'glitch') {
        ctx.fillRect(-p.s * 1.1, -2, p.s * 2.2, 3.5);
      } else if (fx === 'confetti') {
        ctx.fillRect(-p.s * 0.85, -1.8, p.s * 1.7, 3.6);
      } else if (fx === 'cross') {
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(-p.s * 0.5, 0);
        ctx.lineTo(p.s * 0.5, 0);
        ctx.moveTo(0, -p.s * 0.5);
        ctx.lineTo(0, p.s * 0.5);
        ctx.stroke();
      } else if (fx === 'hex') {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TWO_PI;
          const hx = Math.cos(a) * p.s * 0.5;
          const hy = Math.sin(a) * p.s * 0.5;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();
      } else if (fx === 'lightning') {
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(-p.s * 0.65, -3);
        ctx.lineTo(-p.s * 0.1, 1);
        ctx.lineTo(p.s * 0.15, -2.5);
        ctx.lineTo(p.s * 0.65, 3.5);
        ctx.stroke();
      } else {
        ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.7);
      }
      ctx.restore();
    }
    if (fx === 'ink') {
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 20, 0, TWO_PI);
      ctx.stroke();
    }
  }
}

/**
 * 5x7 建筑风像素点阵字体表（用于极速六十秒大号秒表像素数字，零模糊、绝对锐利）
 */
const PIXEL_FONT_5X7: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '.': ['00', '00', '00', '00', '00', '11', '11'],
  ':': ['00', '11', '11', '00', '11', '11', '00'],
};

function drawPixelMatrixText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  pixelSize: number,
  color: string,
  alpha: number
): void {
  const gap = Math.max(1.2, pixelSize * 0.18);
  const step = pixelSize + gap;
  const charGap = step * 1.15;

  let totalCols = 0;
  const glyphs: string[][] = [];
  for (let i = 0; i < text.length; i++) {
    const g = PIXEL_FONT_5X7[text[i]] || PIXEL_FONT_5X7['0'];
    glyphs.push(g);
    totalCols += g[0].length;
  }

  const totalW = totalCols * step + Math.max(0, glyphs.length - 1) * charGap - gap;
  const totalH = 7 * step - gap;

  let cursorX = centerX - totalW * 0.5;
  const startY = centerY - totalH * 0.5;

  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();

  for (let gi = 0; gi < glyphs.length; gi++) {
    const g = glyphs[gi];
    const cols = g[0].length;
    for (let r = 0; r < g.length; r++) {
      const row = g[r];
      for (let c = 0; c < cols; c++) {
        if (row[c] === '1') {
          ctx.rect(cursorX + c * step, startY + r * step, pixelSize, pixelSize);
        }
      }
    }
    cursorX += cols * step + charGap;
  }

  ctx.fill();
  ctx.restore();
}

/**
 * 渲染无尽模式「破层强化层」三等分独立视觉样式（1 / 2 / 3）
 * - perk_1: 黑曜实心块 + 上下细白轨道 + 反色白底黑字「1」方标
 * - perk_2: 纯白双框块 + 粗黑嵌套描边 + 醒目黑字「2」菱标
 * - perk_3: 建筑横纹条码块 + 实心黑圆徽 + 醒目白字「3」圆标
 */
function drawPerkSlabSegment(
  ctx: CanvasRenderingContext2D,
  type: 'perk_1' | 'perk_2' | 'perk_3',
  x0: number,
  y: number,
  segW: number,
  h: number,
  fgColor: string,
  bgColor: string,
  isTopActive: boolean
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y, segW, h);
  ctx.clip();

  const midX = x0 + segW * 0.5;
  const midY = y + h * 0.5;

  if (type === 'perk_1') {
    // 样式 1：实心黑底 + 细白双轨道 + 醒目白标「1」
    ctx.fillStyle = fgColor;
    ctx.fillRect(x0, y, segW + 0.5, h);

    ctx.strokeStyle = bgColor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y + 3);
    ctx.lineTo(x0 + segW, y + 3);
    ctx.moveTo(x0, y + h - 3);
    ctx.lineTo(x0 + segW, y + h - 3);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (segW > 18) {
      const badgeW = 14;
      const badgeH = 12;
      ctx.fillStyle = bgColor;
      roundRectPath(ctx, midX - badgeW / 2, midY - badgeH / 2, badgeW, badgeH, 3);
      ctx.fill();
      ctx.fillStyle = fgColor;
      ctx.font = '900 10px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1', midX, midY + 0.5);
    }
  } else if (type === 'perk_2') {
    // 样式 2：留白底 + 双层粗黑框 + 居中黑字「2」
    ctx.fillStyle = bgColor;
    ctx.fillRect(x0, y, segW + 0.5, h);

    ctx.strokeStyle = fgColor;
    ctx.lineWidth = isTopActive ? 2.2 : 1.6;
    ctx.strokeRect(x0 + 1.5, y + 2, Math.max(0, segW - 3), h - 4);

    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 4.5, y + 4.5, Math.max(0, segW - 9), h - 9);
    ctx.globalAlpha = 1;

    if (segW > 18) {
      ctx.fillStyle = fgColor;
      ctx.font = '900 11px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2', midX, midY + 0.5);
    }
  } else {
    // 样式 3：建筑水平条纹底 + 实心黑圆徽「3」
    ctx.fillStyle = bgColor;
    ctx.fillRect(x0, y, segW + 0.5, h);

    ctx.strokeStyle = fgColor;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let ly = y + 3; ly <= y + h - 2; ly += 4) {
      ctx.moveTo(x0, ly);
      ctx.lineTo(x0 + segW, ly);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (segW > 18) {
      ctx.fillStyle = fgColor;
      ctx.beginPath();
      ctx.arc(midX, midY, 6.8, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = bgColor;
      ctx.font = '900 10px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3', midX, midY + 0.5);
    }
  }

  ctx.restore();
}

