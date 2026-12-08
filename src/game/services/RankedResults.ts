import { getDifficultyProfile, isSpecialMode } from '../config';
import { GENIUS_MAX } from '../engine/TowerMechanics';
import { getTodayInfo } from '../prng';
import type { RankedResult, RunRecord } from '../types';

export function compareScores(a: Pick<RankedResult, 'score' | 'depth' | 'maxCombo'>, b: typeof a): number {
  return b.score - a.score || b.depth - a.depth || b.maxCombo - a.maxCombo;
}

function legacyScoreMultiplier(level: number): number {
  if (level < 20) return Number((0.5 + level / 19 * 0.15).toFixed(2));
  if (level < 40) return Number((0.85 + (level - 20) / 19 * 0.2).toFixed(2));
  if (level < 65) return Number((1.35 + (level - 40) / 24 * 0.4).toFixed(2));
  if (level < 85) return Number((2.1 + (level - 65) / 19 * 0.6).toFixed(2));
  return Number((3.1 + (level - 85) / 15 * 0.9).toFixed(2));
}

export function recordRankedResult(results: Record<string, RankedResult>, run: RunRecord, today: string, legacy = false): void {
  if (run.assisted || isSpecialMode(run.mode) || !Number.isInteger(run.difficulty) || run.difficulty === undefined ||
    run.difficulty < 0 || run.difficulty > (run.gameplay?.intensity === 'genius' ? GENIUS_MAX : 100) || !Number.isFinite(run.score) || run.score <= 0) return;
  const date = run.mode === 'daily' ? run.dailyDate ?? getTodayInfo(new Date(run.timestamp)).iso : '';
  if (date && date !== today) return;
  const result: RankedResult = {
    mode: run.mode,
    difficulty: run.difficulty,
    date,
    score: legacy ? Math.round(run.score * getDifficultyProfile(run.difficulty).scoreMult / legacyScoreMultiplier(run.difficulty)) : run.score,
    depth: run.mode === 'stage' ? (run.stageNumber ?? 1) : run.depth,
    maxCombo: run.maxCombo,
  };
  const key = `${run.mode}:${run.difficulty}`;
  const previous = results[key];
  if (!previous || previous.date !== result.date || compareScores(result, previous) < 0) {
    results[key] = result;
  }
}
