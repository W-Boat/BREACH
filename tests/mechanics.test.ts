import assert from 'node:assert/strict';
import test from 'node:test';
import { TowerGenerator, resolveImpactSegment } from '../src/game/engine/TowerGenerator';
import { getDifficultyProfile, TWO_PI } from '../src/game/config';
import { beatLength, getRhythmPhrase, PHRASE_BEATS } from '../src/game/engine/SpecialRules';
import { drawUnowned, OWNABLE_CARDS, PACK_COST } from '../src/game/services/EquipmentPacks';
import { ProgressionStore } from '../src/game/services/ProgressionStore';
import { LocalBackendAdapter } from '../src/game/services/BackendService';
import type { PlatformBridge } from '../src/game/types';

const generate = (difficulty: number, genius: boolean, seed = 297, mode: 'endless' | 'daily' = 'endless', count = 400) => {
  const generator = new TowerGenerator(seed, mode, 1, false, difficulty, false, genius);
  return Array.from({ length: count }, () => generator.nextSlab());
};
test('ordinary difficulty reserves a hazard-only opening and schedules the first three supply tiers correctly', () => {
  for (const [difficulty, first] of [[10, 40], [52, 30], [94, 22]]) {
    for (const seed of [1, 91, 9027145]) {
      const slabs = generate(difficulty, false, seed);
      assert.ok(slabs.slice(0, 6).every(slab => !slab.mechanic && slab.segments.every(part => ['safe','hazard'].includes(part.type))));
      assert.deepEqual(slabs.filter(slab => slab.supplyPerk).slice(0, 3).map(slab => slab.index + 1), [first, first + 58, first + 116]);
      assert.equal(slabs.find(slab => slab.shieldPickup)?.index, first + 13);
      assert.ok(!slabs.some(slab => slab.segments[0].type === 'perk_1'));
      let last = -100;
      for (const slab of slabs) if (slab.mechanic || slab.segments.some(part => part.type === 'spikes')) {
        assert.ok(slab.index - last >= 9);
        last = slab.index;
        assert.ok(!slab.shieldPickup && !slab.supplyPerk);
        assert.ok(slab.segments.some(part => part.type === 'safe'));
      }
    }
  }
});
test('genius levels extend five tiers and gate the legacy and new time mechanics', () => {
  for (const [difficulty, level] of [[100, 5], [101, 6], [120, 6], [121, 7], [140, 7]]) {
    assert.equal(getDifficultyProfile(difficulty).tierIndex, level);
    const slabs = Array.from({ length: 5 }, (_, seed) => generate(difficulty, true, seed, 'endless', 800)).flat();
    assert.ok(slabs.some(slab => slab.segments[0].type === 'perk_1'));
    assert.ok(!slabs.some(slab => slab.supplyPerk));
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'stasis'), level >= 6);
    assert.equal(slabs.some(slab => slab.mechanic?.id === 'surge'), level >= 7);
  }
  assert.deepEqual(generate(25, false, 15, 'daily'), generate(140, true, 15, 'daily'));
});
test('spikes are never softened by angular forgiveness and the orb can move the actual point of contact', () => {
  const slab = generate(25, false)[0];
  slab.angle = 0;
  slab.segments = [{ start: 0, end: .3, type: 'safe' }, { start: .3, end: TWO_PI, type: 'spikes' }];
  assert.equal(resolveImpactSegment(slab, 0, .1, .32).type, 'spikes');
  assert.equal(resolveImpactSegment(slab, 0, .1, .22).type, 'safe');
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
