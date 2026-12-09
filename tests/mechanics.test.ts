import assert from 'node:assert/strict';
import test from 'node:test';
import { TowerGenerator, getEffectiveSegments, resolveImpactSegment } from '../src/game/engine/TowerGenerator';
import { ACHIEVEMENTS, getDifficultyProfile, getTowerDifficulty, TWO_PI } from '../src/game/config';
import { beatLength, getRhythmPhrase, PHRASE_BEATS } from '../src/game/engine/SpecialRules';
import { eventSlab } from '../src/game/engine/TowerEvents';
import { isDebuffMechanic, MECHANIC_TRIGGER, supplyInterval } from '../src/game/engine/TowerMechanics';
import { drawUnowned, OWNABLE_CARDS, PACK_COST } from '../src/game/services/EquipmentPacks';
import { ProgressionStore } from '../src/game/services/ProgressionStore';
import { LocalBackendAdapter } from '../src/game/services/BackendService';
import { getHapticCapabilityInfo, WebPlatformBridge } from '../src/game/services/PlatformBridge';
import type { PlatformBridge } from '../src/game/types';

test('WeChat haptics take priority when available and fall back to the browser on failure', (t) => {
  const restore = (key: 'wx' | 'navigator', value: unknown) => {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, key, before);
      else Reflect.deleteProperty(globalThis, key);
    });
  };
  const web: Array<number | number[]> = [];
  const native: string[] = [];
  let fail: (() => void) | undefined;
  const userActivation = { hasBeenActive: false };
  restore('navigator', { userAgent: '', userActivation, vibrate: (pattern: number | number[]) => { web.push(pattern); return true; } });
  restore('wx', { vibrateShort: ({ type, fail: callback }: { type: string; fail: () => void }) => {
    native.push(type);
    fail = callback;
  } });

  const bridge = new WebPlatformBridge();
  assert.equal(getHapticCapabilityInfo().hasWeChatHaptics, true);
  bridge.vibrate('burst');
  assert.deepEqual(native, ['heavy']);
  assert.deepEqual(web, []);
  fail?.();
  fail?.();
  assert.deepEqual(web, [[48, 18, 56]]);

  const muted = new WebPlatformBridge();
  muted.setHapticMode('off');
  muted.vibrate('heavy');
  assert.deepEqual(native, ['heavy']);

  Object.defineProperty(globalThis, 'wx', { value: { openLocation() {} } });
  assert.equal(getHapticCapabilityInfo().hasWeChatHaptics, false);
  const browser = new WebPlatformBridge();
  browser.vibrate('medium');
  assert.deepEqual(web, [[48, 18, 56]]);
  userActivation.hasBeenActive = true;
  browser.vibrate('medium');
  assert.deepEqual(web, [[48, 18, 56], 42]);
});

const generate = (difficulty: number, genius: boolean, seed = 297, mode: 'endless' | 'daily' | 'stage' | 'blitz' = 'endless', count = 400) => {
  const generator = new TowerGenerator(seed, mode, 1, false, difficulty, false, genius);
  return Array.from({ length: count }, () => generator.nextSlab());
};
test('ordinary difficulty reserves a hazard-only opening and schedules the first three supply tiers correctly', () => {
  for (const [difficulty, first] of [[10, 40], [52, 30], [94, 22]]) {
    for (const seed of [1, 91, 9027145]) {
      const slabs = generate(difficulty, false, seed);
      const interval = supplyInterval(getDifficultyProfile(difficulty).tierIndex);
      assert.ok(slabs.slice(0, 6).every(slab => !slab.mechanic && slab.segments.every(part => ['safe','hazard'].includes(part.type))));
      assert.deepEqual(slabs.filter(slab => slab.supplyPerk).slice(0, 3).map(slab => slab.index + 1), [first, first + interval, first + interval * 2]);
      assert.equal(slabs.find(slab => slab.shieldPickup)?.index, first + 13);
      assert.ok(!slabs.some(slab => slab.segments[0].type === 'perk_1'));
      let last = -100;
      for (const slab of slabs) if (slab.mechanic || slab.segments.some(part => part.type === 'spikes')) {
        assert.ok(slab.index - last >= 6);
        last = slab.index;
        assert.ok(!slab.shieldPickup && !slab.supplyPerk);
        assert.ok(slab.segments.some(part => part.type === 'safe'));
      }
    }
  }
});
test('both debuff triggers spawn at every tier and higher tiers favor whole-layer debuffs', () => {
  const levels = [10, 25, 52, 75, 95, 112, 135];
  const sample = (difficulty: number, mode: 'endless' | 'blitz' | 'stage') => Array.from({ length: 24 }, (_, seed) =>
    generate(difficulty, difficulty > 100, seed + 19, mode, 700)).flat();
  for (const mode of ['endless', 'blitz', 'stage'] as const) {
    const counts = levels.map(difficulty => {
      const debuffs = sample(difficulty, mode).flatMap(slab => slab.mechanic && isDebuffMechanic(slab.mechanic.id) ? [slab.mechanic] : []);
      const breach = debuffs.filter(tile => MECHANIC_TRIGGER[tile.id] === 'breach');
      const local = breach.filter(tile => tile.band).length;
      assert.ok(local > 0 && local < breach.length);
      return { total: debuffs.length, wholeLayerShare: 1 - local / breach.length };
    });
    for (const [index, count] of counts.entries()) {
      if (index === 0) continue;
      assert.ok(count.total > counts[index - 1].total, mode + ': total debuffs by tier');
      assert.ok(count.wholeLayerShare > counts[index - 1].wholeLayerShare, mode + ': whole-layer share by tier');
    }
  }
  const samples = [sample(10, 'endless'), sample(25, 'endless')];
  const countSlow = (slabs: typeof samples[number]) => slabs.filter(slab => slab.mechanic?.id === 'slow').length;
  assert.ok(countSlow(samples[0]) > 0);
  assert.ok(samples[0].filter(slab => slab.mechanic?.id === 'slow').every(slab => !slab.mechanic?.band));
  assert.ok(samples[0].filter(slab => slab.shieldPickup || slab.supplyPerk).every(slab => !slab.pickupBand));
  assert.ok(samples[1].filter(slab => slab.mechanic?.id === 'slow').every(slab => slab.mechanic?.band));
  assert.ok(samples[1].filter(slab => slab.shieldPickup || slab.supplyPerk).every(slab => slab.pickupBand));
});
test('genius levels extend five tiers and gate the legacy and new time mechanics', () => {
  for (const [difficulty, level] of [[100, 5], [101, 6], [120, 6], [121, 7], [140, 7]]) {
    assert.equal(getDifficultyProfile(difficulty).tierIndex, level);
    const slabs = Array.from({ length: 5 }, (_, seed) => generate(difficulty, true, seed, 'endless', 800)).flat();
    assert.ok(slabs.some(slab => slab.segments[0].type === 'perk_1'));
    assert.ok(!slabs.some(slab => slab.supplyPerk));
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'stasis'), level >= 6);
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'surge'), level >= 7);
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'spikeBloom'), level >= 6);
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'swap'), level >= 6);
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'blink'), level >= 7);
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'echo'), level >= 6);
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'spring'), level >= 7);
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'timedGate'), level >= 7);
  }
  assert.deepEqual(generate(25, false, 15, 'daily'), generate(140, true, 15, 'daily'));
});

test('echo paints and collides on both sides of the angular seam and never erases spikes', () => {
  const slab = new TowerGenerator(7, 'endless').trainingSlab(0, 'echo');
  slab.segments = [{ start: 0, end: 6, type: 'safe' }, { start: 6, end: TWO_PI, type: 'spikes' }];
  const shaded = eventSlab(slab, undefined, 0, undefined, .1);
  assert.equal(resolveImpactSegment(shaded, 0, .08, .49).echo, true);
  assert.equal(resolveImpactSegment(shaded, 0, 0, 6.1).type, 'spikes');
  assert.equal(resolveImpactSegment(shaded, 0, 0, 6.68).echo, true);
  assert.equal(resolveImpactSegment(shaded, 0, 0, .51).type, 'safe');
  assert.equal(resolveImpactSegment(slab, 0, 0, .49).type, 'safe');
  const plain = { ...slab, segments: [{ start: 0, end: TWO_PI, type: 'safe' as const }] };
  assert.equal(resolveImpactSegment(eventSlab(plain, undefined, 0, undefined, .1), 0, 0, 6.1).echo, true);
  const band = { segment: 0, center: .5, width: .15, drift: 0, pulse: 0, speed: 0, phase: 0 };
  const marked = { ...plain, mechanic: { id: 'conveyor' as const, direction: 1 as const, band } };
  assert.equal(resolveImpactSegment(eventSlab(marked, undefined, 0, undefined, .1), 0, 0, Math.PI).mechanic, true);
  assert.equal(resolveImpactSegment(eventSlab(marked, undefined, 0, undefined, Math.PI), 0, 0, Math.PI).echo, true);
});

test('operator-disabled mechanics are excluded from newly generated towers', () => {
  const generator = new TowerGenerator(18, 'endless', 1, false, 140, false, true, 1, undefined, ['timedGate', 'spring']);
  const slabs = Array.from({ length: 800 }, () => generator.nextSlab());
  assert.ok(!slabs.some(slab => slab.mechanic?.id === 'timedGate' || slab.mechanic?.id === 'spring'));
  assert.ok(slabs.some(slab => slab.mechanic?.id === 'echo'));
});
test('genius hazard changes use the same segments for painting and impacts', () => {
  const slab = new TowerGenerator(7, 'endless').trainingSlab(0, 'breathing');
  const hazard = slab.segments.find(segment => segment.type === 'hazard')!;
  const angle = slab.angle + (hazard.start + hazard.end) / 2;
  assert.equal(resolveImpactSegment(slab, 0, 0, angle).type, 'hazard');
  assert.equal(resolveImpactSegment(eventSlab(slab, undefined, 0, 'spikeBloom'), 0, 0, angle).type, 'spikes');
  assert.equal(resolveImpactSegment(eventSlab(slab, undefined, 0, 'swap'), 0, 0, angle).type, 'safe');
  assert.equal(resolveImpactSegment(eventSlab(slab, undefined, 0, 'swap'), 0, 0, slab.angle + .5).type, 'hazard');
  assert.equal(slab.segments[1].type, 'hazard');
});
test('spikes are never softened by angular forgiveness and the orb can move the actual point of contact', () => {
  const slab = generate(25, false)[0];
  slab.angle = 0;
  slab.segments = [{ start: 0, end: .3, type: 'safe' }, { start: .3, end: TWO_PI, type: 'spikes' }];
  assert.equal(resolveImpactSegment(slab, 0, .1, .32).type, 'spikes');
  assert.equal(resolveImpactSegment(slab, 0, .1, .22).type, 'safe');
});
test('seeded trigger zones move or resize independently and use the same visible boundaries for impacts', () => {
  const target = (slab: ReturnType<TowerGenerator['nextSlab']>, time: number) =>
    getEffectiveSegments(slab, time).find(segment => segment.mechanic)!;
  for (let seed = 1; seed <= 16; seed++) {
    const tower = new TowerGenerator(seed, 'endless');
    for (const placement of ['center', 'random', 'moving', 'breathing', 'mixed'] as const) {
      const geometry = { placement, widthScale: 1.6 };
      const slab = tower.trainingSlab(0, 'spikes', geometry);
      assert.deepEqual(slab, new TowerGenerator(seed, 'endless').trainingSlab(0, 'spikes', geometry));
      const sample = Array.from({ length: 25 }, (_, index) => target(slab, index / 5));
      const width = (segment: typeof sample[number]) => segment.end - segment.start;
      const center = (segment: typeof sample[number]) => (segment.end + segment.start) / 2;
      if (placement === 'moving') {
        assert.ok(sample.some(part => Math.abs(center(part) - center(sample[0])) > .2));
        assert.ok(sample.every(part => Math.abs(width(part) - width(sample[0])) < 1e-9));
      }
      if (placement === 'breathing') {
        assert.ok(sample.some(part => Math.abs(width(part) - width(sample[0])) > .1));
        assert.ok(sample.every(part => Math.abs(center(part) - center(sample[0])) < 1e-9));
      }
      for (const [step, zone] of sample.entries()) {
        assert.ok(zone.start > 0 && zone.end < TWO_PI);
        assert.equal(resolveImpactSegment(slab, step / 5, .1, slab.angle + center(zone)).type, 'spikes');
        assert.equal(resolveImpactSegment(slab, step / 5, .1, slab.angle + zone.end + .01).type, 'safe');
      }
      if (placement === 'center') {
        const narrower = tower.trainingSlab(0, 'spikes', { ...geometry, widthScale: .6 });
        assert.ok(width(target(narrower, 0)) < width(sample[0]));
      }
    }
  }
});
test('ordinary upper tiers have runway and tolerance, Genius refreshes buffs faster, and Daily keeps its original profile', () => {
  const capped = getTowerDifficulty(100, false);
  assert.ok(capped.easyRunwayLayers >= 8);
  assert.ok(capped.speedMult < getDifficultyProfile(100).speedMult);
  assert.ok(capped.edgeForgiveness > 0);
  assert.deepEqual(getTowerDifficulty(100, true), capped);
  assert.deepEqual(getTowerDifficulty(76, false, true), getDifficultyProfile(76));
  const opening = (difficulty: number) => generate(difficulty, true).filter(slab => slab.segments[0].type === 'perk_1').slice(0, 4);
  assert.ok(opening(99)[2].index > opening(110)[2].index && opening(110)[2].index > opening(130)[2].index);
  const { store } = memoryStore({ stats: { totalRuns: 10 } });
  const milestone = ACHIEVEMENTS.find(({ id }) => id === 'ach_depth_10')!;
  assert.equal(store.getAchievementTarget(milestone), 29);
  assert.equal(store.takeGeniusInvitation(), true);
  assert.equal(store.takeGeniusInvitation(), false);
  assert.equal(store.getProfile().geniusEnabled, false);
  store.setGenius(true);
  assert.equal(store.getProfile().difficulty, 25);
  assert.equal(store.getAchievementTarget(milestone), 29);
  store.setDifficulty(60);
  assert.equal(store.getAchievementTarget(milestone), 26);
  store.setDifficulty(130);
  assert.equal(store.getAchievementTarget(milestone), 16);
  store.setGenius(false);
  assert.equal(store.getAchievementTarget(milestone), 29);
});
test('rhythm shifts beat durations, patterns and accent positions on phrase boundaries', () => {
  assert.notEqual(beatLength(0, PHRASE_BEATS - 1), beatLength(0, PHRASE_BEATS));
  assert.notDeepEqual(getRhythmPhrase(0, 0).accent, getRhythmPhrase(0, 1).accent);
  assert.notEqual(getRhythmPhrase(0, 1).lane, getRhythmPhrase(0, 2).lane);
});
test('card draws spend only crystals and never award an owned or duplicate reward', () => {
  const ids = new Set(OWNABLE_CARDS.map(card => card.id));
  assert.equal(ids.size, OWNABLE_CARDS.length);
  const owned = new Set(OWNABLE_CARDS.slice(0, 9).map(card => card.id));
  const batch = drawUnowned(owned, 5, PACK_COST * 5, () => 0)!;
  assert.equal(batch.cost, PACK_COST * 5);
  assert.equal(new Set(batch.picked.map(card => card.id)).size, 5);
  assert.ok(batch.picked.every(card => !owned.has(card.id)));
  assert.equal(drawUnowned(ids, 1, 1000), undefined);
  assert.equal(drawUnowned(owned, 5, PACK_COST * 5 - 1), undefined);
});

function memoryStore(legacy?: object) {
  const storage = new Map<string, string>();
  if (legacy) storage.set('breach_profile_v3', JSON.stringify(legacy));
  const platform: PlatformBridge = {
    getStorage: key => storage.get(key) ?? null, setStorage: (key, value) => { storage.set(key, value); },
    getHapticMode: () => 'off', setHapticMode() {}, vibrate() {}, async copyText() { return false; }, async shareText() { return false; },
  };
  return { store: new ProgressionStore(platform, new LocalBackendAdapter()), platform };
}
test('old saves unlock genius, new saves unlock after five actual standard runs, and difficulty persists separately', () => {
  const old = memoryStore({ tutorialDone: true, stats: { totalRuns: 1 }, equipped: { theme: { id: 'blueprint' } } });
  assert.equal(old.store.getProfile().geniusUnlocked, true);
  assert.ok(old.store.getProfile().purchasedThemeIds.includes('blueprint'));
  const { store, platform } = memoryStore();
  const result = {
    stageNumber: 1, stageTarget: 16, stageCleared: false, difficulty: 25, failed: true,
    runSeed: 31, depth: 5, score: 40, maxCombo: 2, nearMissCount: 0, overdriveCount: 0,
    starCount: 0, critCount: 0, shieldSaves: 0, gateCount: 0, gearCount: 0, perkCount: 0, prevBest: 0, reviveUsed: false,
  };
  assert.equal(store.setGenius(true), false);
  store.recordCompletedRun({ ...result, mode: 'heat' });
  for (let i = 0; i < 5; i++) {
    assert.equal(store.getProfile().geniusUnlocked, false);
    store.recordCompletedRun({ ...result, mode: 'endless' });
  }
  assert.equal(store.setGenius(true), true);
  store.setDifficulty(137);
  const reopened = new ProgressionStore(platform, new LocalBackendAdapter());
  assert.equal(reopened.getProfile().difficulty, 137);
  reopened.setGenius(false);
  assert.equal(reopened.getProfile().difficulty, 25);
});
