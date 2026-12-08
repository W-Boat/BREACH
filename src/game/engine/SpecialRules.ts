import type { CorePhase, DistortionRule } from '../types';

export const BOSS_ARMOR = 30;
export const BOSS_THICKNESS = 3;
export const NEEDLE_SAFE_RATIO = 0.15;
export const SONAR_REVEAL_TIME = 0.8;
export const SONAR_REVEAL_LAYERS = 5;
export const HEAT_BONUS_THRESHOLD = 0.7;
export const HEAT_BONUS_MULTIPLIER = 2.5;
export const HEAT_LOCK_SECONDS = 1.2;
export const COLLAPSE_MAX_LEAD = 6;
export const COLLAPSE_ALERT_LEAD = 2.5;
export const COLLAPSE_HIT_ADVANCE = 2;
export const COLLAPSE_REPEL_CHAIN = 4;

export const PHRASE_BEATS = 8;
export function getRhythmPhrase(seed: number, phrase: number) {
  const styles = [
    { beats: [.58, .58, .58, .58], accent: [0, 4], turn: 1, lane: .83 },
    { beats: [.65, .5, .65, .5], accent: [0, 3, 6], turn: -1, lane: .79 },
    { beats: [.51, .51, .64, .51], accent: [0, 2, 5], turn: 1, lane: .76 },
  ];
  return styles[((seed >>> 0) + phrase) % styles.length];
}
export function beatLength(seed: number, beat: number): number {
  const phrase = getRhythmPhrase(seed, Math.floor(beat / PHRASE_BEATS));
  return phrase.beats[beat % phrase.beats.length];
}

const DISTORTION_ORDER: readonly DistortionRule[] = ['normal', 'reverse', 'release', 'armor', 'gravity'];

export const DISTORTION_LABELS: Record<DistortionRule, string> = {
  normal: '正常破层',
  reverse: '红绿反转',
  release: '按停松破',
  armor: '护甲隐身',
  gravity: '重力骤变',
};

export function getDistortionRule(depth: number): DistortionRule {
  return DISTORTION_ORDER[Math.floor(depth / 10) % DISTORTION_ORDER.length];
}

export function getBossPhase(elapsed: number): CorePhase {
  const progress = elapsed % 4;
  if (progress < 2.85) return 'exposed';
  return progress < 3.35 ? 'warning' : 'counter';
}
