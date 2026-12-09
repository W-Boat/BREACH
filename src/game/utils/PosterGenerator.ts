import {
  computeMilestoneHook,
  computePercentile,
  getRankTitle,
  MODE_LIST,
  NAIWA_THEME,
  resolveThemePalette,
  TWO_PI,
} from '../config';
import { createPRNG, getTodayInfo } from '../prng';
import { NAIWA_TITLE } from '../services/NaiwaEntry';
import type { RunSummary } from '../types';
import { getNaiwaSprite, NAIWA_FRAME_HEIGHT, NAIWA_FRAME_WIDTH } from './NaiwaSprite';

function getModeLabel(summary: RunSummary): string {
  const today = getTodayInfo();
  if (summary.mode === 'daily') return `今日同图 · ${today.display}`;
  if (summary.mode === 'stage') return `节拍试炼 · 第 ${summary.stageNumber} 关`;
  const meta = MODE_LIST.find((m) => m.id === summary.mode);
  return meta ? meta.name : '破层';
}

export function buildShareText(summary: RunSummary, nickname: string, naiwa = false): string {
  const modeLabel = getModeLabel(summary);
  const rank = getRankTitle(summary.depth);
  const pct = computePercentile(summary.depth);
  const hook = computeMilestoneHook(summary.depth, summary.prevBest, summary.isNewBest);
  const title = naiwa ? NAIWA_TITLE : '破层';

  if (summary.mode === 'stage' && summary.stageCleared) {
    return [
      `《${title}》${modeLabel} 通关`,
      `玩家：${nickname} · 砸穿 ${summary.depth} 层 · 最高连击 ${summary.maxCombo}`,
      naiwa ? '奶蛙顺利通关。来接棒，看看你能带它跳到第几关。' : '单键节奏破层挑战，来试试你能过第几关。',
    ].join('\n');
  }

  return [
    `《${title}》${modeLabel}`,
    `玩家：${nickname} · ${naiwa ? '带奶蛙砸穿' : '突破'} ${summary.depth} 层 · 称号「${rank}」`,
    `最高连击 ${summary.maxCombo} · 擦边 ${summary.nearMissCount} 次 · 超越 ${pct}% 挑战者`,
    `${hook.text}，你能砸穿多少层？`,
  ].join('\n');
}

function drawPosterSegment(
  p: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isHazard: boolean,
  colors: { safe: string; hazardBg: string; hazard: string; outline: string },
): void {
  p.save();
  p.beginPath();
  p.rect(x, y, w, h);
  p.clip();

  if (!isHazard) {
    p.fillStyle = colors.safe;
    p.fillRect(x, y, w, h);
  } else {
    p.fillStyle = colors.hazardBg;
    p.fillRect(x, y, w, h);
    p.strokeStyle = colors.hazard;
    p.lineWidth = 2;
    for (let dx = -h; dx < w + h; dx += 9) {
      p.beginPath();
      p.moveTo(x + dx, y + h);
      p.lineTo(x + dx + h, y);
      p.stroke();
    }
  }
  p.restore();
  p.strokeStyle = colors.outline;
  p.lineWidth = 2;
  p.strokeRect(x, y, w, h);
}

export async function exportPoster(summary: RunSummary, nickname: string, naiwa = false): Promise<boolean> {
  try {
    const W = 900;
    const H = 1200;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const p = off.getContext('2d');
    if (!p) return false;
    const theme = resolveThemePalette(NAIWA_THEME);
    const title = naiwa ? NAIWA_TITLE : '破层';
    const paper = naiwa ? theme.bg : '#FFFFFF';
    const ink = naiwa ? theme.fg : '#0A0A0A';
    const muted = naiwa ? '#725847' : '#6E6E6E';
    const accent = naiwa ? theme.slab : ink;
    const reverse = naiwa ? ink : paper;
    const sprite = naiwa ? getNaiwaSprite() : null;
    if (sprite && !sprite.complete) await sprite.decode().catch(() => undefined);
    const titleFont = naiwa ? '900 36px "Breach Serif", serif' : '900 36px "Noto Sans SC", "Plus Jakarta Sans", sans-serif';
    if (naiwa) await document.fonts.load(titleFont, title).catch(() => undefined);

    const today = getTodayInfo();
    const modeTitle = getModeLabel(summary);
    const rank = summary.stageCleared ? '试炼通关' : getRankTitle(summary.depth);
    const pct = computePercentile(summary.depth);
    const hook = computeMilestoneHook(summary.depth, summary.prevBest, summary.isNewBest);

    p.fillStyle = paper;
    p.fillRect(0, 0, W, H);

    // 建筑感外框
    p.strokeStyle = ink;
    p.lineWidth = 6;
    p.strokeRect(36, 36, W - 72, H - 72);

    p.fillStyle = accent;
    p.fillRect(36, 36, W - 72, 92);

    p.fillStyle = reverse;
    p.font = titleFont;
    p.textAlign = 'left';
    p.textBaseline = 'middle';
    p.fillText(title, 72, 84);

    p.font = '600 22px "Noto Sans SC", sans-serif';
    p.textAlign = 'right';
    p.fillText(modeTitle, W - 72, 84);

    // 右侧塔身剖面
    const towerX = 560;
    const towerY = naiwa ? 288 : 186;
    const towerW = 248;
    const sliceCount = naiwa ? 10 : 12;
    const sliceGap = 28;
    const seedRng = createPRNG(summary.runSeed ^ summary.depth);

    if (!naiwa) {
      p.strokeStyle = ink;
      p.lineWidth = 2;
      p.strokeRect(towerX + towerW / 2 - 14, towerY - 14, 28, sliceCount * sliceGap + 24);
    }
    const towerCenter = towerX + towerW / 2;
    if (sprite?.naturalWidth) {
      p.drawImage(sprite, 2 * NAIWA_FRAME_WIDTH, 3 * NAIWA_FRAME_HEIGHT, NAIWA_FRAME_WIDTH, NAIWA_FRAME_HEIGHT,
        towerCenter - 76, towerY - 158, 152, 165);
    } else {
      p.fillStyle = accent;
      p.beginPath();
      p.arc(towerCenter, towerY - 30, 18, 0, TWO_PI);
      p.fill();
    }

    for (let i = 0; i < sliceCount; i++) {
      const sy = towerY + i * sliceGap;
      const split = 0.25 + seedRng() * 0.5;
      const hazLeft = seedRng() < 0.5;
      const lw = towerW * split;
      const rw = towerW - lw;
      const colors = { safe: naiwa && i % 2 ? theme.slabAlt : accent, hazardBg: naiwa ? theme.hazardBg : paper,
        hazard: naiwa ? theme.hazard : ink, outline: ink };
      drawPosterSegment(p, towerX, sy, lw, 18, hazLeft, colors);
      drawPosterSegment(p, towerX + lw, sy, rw, 18, !hazLeft, colors);
    }

    // 左侧核心深度数据
    p.fillStyle = muted;
    p.font = '600 22px "Noto Sans SC", sans-serif';
    p.textAlign = 'left';
    p.textBaseline = 'alphabetic';
    p.fillText(`挑战者 · ${nickname}`, 72, 210);

    p.fillStyle = ink;
    p.font = '700 164px "JetBrains Mono", monospace';
    p.fillText(String(summary.depth).padStart(2, '0'), 64, 368, 470);

    p.font = '700 32px "Noto Sans SC", sans-serif';
    p.fillStyle = naiwa ? muted : '#4A4A4A';
    p.fillText('突破层数', 72, 424);

    // 反色称号条
    p.fillStyle = accent;
    p.fillRect(72, 458, 280, 62);
    p.fillStyle = reverse;
    p.font = '700 30px "Noto Sans SC", sans-serif';
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.fillText(rank, 72 + 140, 489);

    p.fillStyle = ink;
    p.font = '600 24px "Noto Sans SC", sans-serif';
    p.textAlign = 'left';
    p.textBaseline = 'alphabetic';
    p.fillText(`超越 ${pct}% 挑战者`, 72, 568);

    // 分割线
    p.strokeStyle = ink;
    p.lineWidth = 2;
    p.beginPath();
    p.moveTo(72, 610);
    p.lineTo(W - 72, 610);
    p.stroke();

    // 三栏关键战绩
    const boxY = 650;
    const boxH = 148;
    const boxW = W - 144;
    const colW = boxW / 3;
    p.strokeStyle = ink;
    p.lineWidth = 3;
    p.strokeRect(72, boxY, boxW, boxH);

    const metrics = [
      { label: '最高连击', val: String(summary.maxCombo) },
      { label: '危险擦边', val: String(summary.nearMissCount) },
      { label: '综合得分', val: String(summary.score) },
    ];

    metrics.forEach((m, idx) => {
      const x0 = 72 + idx * colW;
      if (idx > 0) {
        p.beginPath();
        p.moveTo(x0, boxY);
        p.lineTo(x0, boxY + boxH);
        p.stroke();
      }
      p.fillStyle = muted;
      p.font = '600 19px "Noto Sans SC", sans-serif';
      p.textAlign = 'center';
      p.fillText(m.label, x0 + colW / 2, boxY + 46);

      p.fillStyle = ink;
      p.font = '700 54px "JetBrains Mono", monospace';
      p.fillText(m.val, x0 + colW / 2, boxY + 114);
    });

    // 差一点激励栏
    const hookY = 840;
    p.save();
    p.setLineDash([10, 8]);
    p.lineWidth = 2.5;
    p.strokeStyle = ink;
    p.strokeRect(72, hookY, boxW, 82);
    p.restore();

    p.fillStyle = ink;
    p.font = '700 26px "Noto Sans SC", sans-serif';
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.fillText(summary.stageCleared ? `已突破第 ${summary.stageNumber} 关试炼，继续下一关` : hook.text, W / 2, hookY + 41);

    // 确定性种子条形纹饰
    const barY = 968;
    const barH = 42;
    const barRng = createPRNG(summary.runSeed);
    let bx = 72;
    p.fillStyle = naiwa ? theme.slabAlt : ink;
    while (bx < W - 72) {
      const bw = 3 + Math.floor(barRng() * 11);
      const gap = 3 + Math.floor(barRng() * 8);
      if (bx + bw <= W - 72) {
        p.fillRect(bx, barY, bw, barH);
      }
      bx += bw + gap;
    }

    // 底部简洁说明
    p.fillStyle = ink;
    p.font = '700 22px "Noto Sans SC", sans-serif';
    p.textAlign = 'left';
    p.textBaseline = 'alphabetic';
    p.fillText(naiwa ? '和奶蛙一起破层 · 长按连砸，松手避开斜纹' : '长按砸穿安全块 · 松手避开斜纹 · 连砸六层狂热反色', 72, 1084);

    p.fillStyle = muted;
    p.font = '500 18px "JetBrains Mono", "Noto Sans SC", monospace';
    p.fillText(`记录日期 ${today.iso}`, 72, 1122);

    const dataUrl = off.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `${title}战报-${today.code}-${summary.depth}层.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}
