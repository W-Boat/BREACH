const assert = require('node:assert/strict');
const { chromium } = require(process.env.BREACH_PLAYWRIGHT ?? 'playwright-core');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BREACH_CHROME });
  try {
    const base = process.env.BREACH_URL ?? 'http://127.0.0.1:3422/';
    const naiwa = await browser.newPage({ viewport: { width: 320, height: 720 }, colorScheme: 'light' });
    await naiwa.addInitScript(() => {
      localStorage.breach_profile_v3 = JSON.stringify({ tutorialDone: true, stats: { totalRuns: 6 },
        geniusInviteSeen: true, specialInvite: { shown: true },
        softMode: true, appearanceOverrides: { orb: 'ring' } });
      Object.defineProperty(navigator, 'share', { value: async data => { window.naiwaShare = data; } });
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (this.src.includes('/assets/music/')) window.testMusicPlayer = this;
        return play.call(this);
      };
    });
    await naiwa.goto(base + '?mode=naiwa', { waitUntil: 'domcontentloaded' });
    await naiwa.getByText('奶蛙爱破层', { exact: true }).waitFor();
    assert.equal(await naiwa.title(), '奶蛙爱破层');
    const music = naiwa.getByRole('complementary', { name: '背景音乐' });
    await music.waitFor();
    assert.equal(await naiwa.evaluate(() => !!window.testMusicPlayer), false);
    await music.getByRole('button', { name: '先不开' }).click();
    await naiwa.reload({ waitUntil: 'domcontentloaded' });
    await naiwa.getByText('奶蛙爱破层', { exact: true }).waitFor();
    assert.equal(await music.count(), 0);
    await naiwa.getByRole('button', { name: '游戏菜单', exact: true }).click();
    await naiwa.getByRole('button', { name: '设置', exact: true }).click();
    await naiwa.getByRole('switch', { name: '背景音乐' }).click();
    await naiwa.waitForFunction(() => window.testMusicPlayer?.src.endsWith('/naiwa.mp3') &&
      window.testMusicPlayer.currentTime > 0 && window.testMusicPlayer.loop);
    await naiwa.goto(base + '?mode=naiwa', { waitUntil: 'domcontentloaded' });
    const launch = await naiwa.evaluate(async () => {
      const appSource = await fetch('/src/App.tsx').then(res => res.text());
      const module = appSource.match(/from ["']([^"']*\/GameEngine\.ts[^"']*)["']/)[1];
      const { GameEngine } = await import(module);
      let engine;
      const render = GameEngine.prototype.render;
      GameEngine.prototype.render = function () { engine = this; return render.call(this); };
      for (let frame = 0; frame < 25 && !engine; frame++) await new Promise(requestAnimationFrame);
      GameEngine.prototype.render = render;
      if (!engine) throw Error('active engine unavailable');
      const loaded = { orb: engine.loadout.orb, bg: engine.loadout.theme.bg,
        savedNaiwa: engine.store.getProfile().naiwaMode, savedSoft: engine.store.getProfile().softMode };
      engine.phase = 'PLAYING';
      engine.depth = 18;
      engine.finishRunAsGameOver();
      return loaded;
    });
    assert.deepEqual(launch, { orb: 'naiwa', bg: '#FFF3DE', savedNaiwa: false, savedSoft: true });
    await naiwa.getByRole('button', { name: '分享战绩', exact: true }).click();
    const share = await naiwa.evaluate(() => window.naiwaShare);
    assert.equal(share.title, '奶蛙爱破层 · 战报');
    assert.match(share.text, /带奶蛙砸穿 18 层/);
    assert.equal(new URL(share.url).search, '?mode=naiwa');

    const poster = naiwa.waitForEvent('download');
    await naiwa.getByRole('button', { name: '战报海报', exact: true }).click();
    const download = await poster;
    assert.match(download.suggestedFilename(), /^奶蛙爱破层战报-.*-18层\.png$/);
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    const artwork = await naiwa.evaluate(async png => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + png;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const paper = [...ctx.getImageData(0, 0, 1, 1).data];
      const spritePixels = ctx.getImageData(644, 148, 80, 92).data;
      const spriteVisible = spritePixels.some((channel, index) => channel !== paper[index % 4]);
      return { paper, spriteVisible };
    }, Buffer.concat(chunks).toString('base64'));
    assert.deepEqual(artwork, { paper: [255, 243, 222, 255], spriteVisible: true });
    await naiwa.goto(base, { waitUntil: 'domcontentloaded' });
    await naiwa.getByText('破层', { exact: true }).waitFor();
    assert.equal(await naiwa.title(), '破层');
    await naiwa.waitForFunction(() => window.testMusicPlayer?.src.endsWith('/standard.mp3'));
    assert.equal(await music.count(), 0);
    await naiwa.getByRole('button', { name: '游戏菜单', exact: true }).click();
    await naiwa.waitForFunction(() => window.testMusicPlayer.currentTime > 0 && window.testMusicPlayer.loop);
    await naiwa.close();
    console.log('Naiwa entry, share, themed PNG, music opt-in persistence and both tracks passed');

    for (const width of [320, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 760 }, reducedMotion: 'reduce' });
      page.setDefaultTimeout(8000);
      await page.addInitScript(() => {
        localStorage.breach_profile_v3 = JSON.stringify({ tutorialDone: true, stats: { totalRuns: 6 }, difficulty: 25, geniusInviteSeen: true, specialInvite: { shown: true } });
        localStorage.breach_muted = '1';
      });
      await page.goto(base);
      await page.getByLabel('破层游戏主画布').waitFor();
      const report = await page.evaluate(async () => {
        const appSource = await fetch('/src/App.tsx').then(res => res.text());
        const module = appSource.match(/from ["']([^"']*\/GameEngine\.ts[^"']*)["']/)[1];
        const { GameEngine } = await import(module);
        const { getEffectiveSegments } = await import('/src/game/engine/TowerGenerator.ts');
        let engine;
        const render = GameEngine.prototype.render;
        GameEngine.prototype.render = function () { engine = this; return render.call(this); };
        for (let i = 0; i < 25 && !engine; i++) await new Promise(requestAnimationFrame);
        GameEngine.prototype.render = render;
        if (!engine) throw Error('active engine unavailable');
        const check = (ok, label) => { if (!ok) throw Error(label); };
        const cfg = { seed: 250107, mode: 'endless', difficulty: 138, gravity: 1, rotation: 1, density: 1, durationScale: 1 };
        function hit(tap = true) {
          const slab = engine.slabs[engine.activeIndex];
          engine.hasStartedAction = true;
          engine.isHolding = !tap;
          engine.pendingTapStrike = tap;
          engine.holdStartedAt = performance.now() - 500;
          engine.orbY = slab.index * 26 - 14.01;
          engine.microFreezeTimer = 0;
          engine.impactStun = 0;
          engine.update(1 / 120);
        }
        function advance(seconds) {
          for (let frame = 0; frame < Math.ceil(seconds * 120); frame++) engine.update(1 / 120);
        }
        function springApex() {
          for (let frame = 0; frame < 180 && engine.springFlight === 'rising'; frame++) engine.update(1 / 120);
          check(engine.springFlight === 'ready', 'reached the spring timing window');
          check(engine.getSurfaceY() + engine.orbY - engine.camY < -14, 'spring launch exits the top of the screen');
          check(engine.getHudSnapshot().statuses.some(status => status.id === 'spring' && status.lasting === '现在砸'),
            'HUD marks the spring timing window');
        }
        const pulses = [];
        window.wx = { vibrateShort: ({ type }) => pulses.push(type) };
        try {
          for (const mode of ['endless', 'bank', 'sonar']) {
            const launch = () => {
              engine.startSandbox({ ...cfg, mode });
              for (const slab of engine.slabs.slice(0, 3)) {
                slab.segments = [{ start: 0, end: Math.PI * 2, type: 'safe' }];
              }
              pulses.length = 0;
              engine.platform.lastVibrateAt = -Infinity;
            };
            launch();
            engine.beginHold();
            engine.endHold();
            hit();
            check(engine.depth === 1 && pulses.join() === 'light,medium', mode + ': tap input and impact reach WeChat');
            launch();
            engine.beginHold();
            engine.platform.lastVibrateAt = -Infinity;
            hit(false);
            engine.platform.lastVibrateAt = -Infinity;
            hit(false);
            check(engine.depth === 2 && pulses.join() === 'light,light,medium,medium',
              mode + ': hold activation and each impact reach WeChat');
          }
        } finally {
          delete window.wx;
        }
        engine.startSandbox({ ...cfg, fixture: 'spring' });
        engine.slabs[1].segments = [{ start: 0, end: Math.PI * 2, type: 'hazard' }];
        engine.slabs[2].segments = [{ start: 0, end: Math.PI * 2, type: 'armor', hp: 3 }];
        engine.triggerOverdrive();
        engine.overdriveTimer = .1;
        hit();
        engine.beginHold();
        check(!engine.isHolding && engine.springFlight === 'rising', 'early press cannot spoil the spring launch');
        springApex();
        engine.beginHold();
        engine.endHold();
        advance(.3);
        check(engine.phase === 'PLAYING' && engine.depth === 3, 'apex tap pierces two actual layers');
        engine.startSandbox({ ...cfg, fixture: 'spring' });
        hit();
        springApex();
        advance(.4);
        check(!engine.springFlight && engine.depth === 1, 'missed apex does not break layers');
        hit();
        check(engine.depth === 2, 'missed apex returns to a normal tap');
        engine.startSandbox({ ...cfg, fixture: 'spring' });
        engine.slabs[2] = engine.generator.trainingSlab(2, 'shield');
        hit();
        springApex();
        engine.beginHold();
        engine.endHold();
        advance(.3);
        check(engine.depth === 2 && engine.slabs[2].shieldPickup === 'charge', 'spring pierce preserves shield pickups');

        engine.startSandbox({ ...cfg, fixture: 'timedGate' });
        check(engine.getHudSnapshot().statuses.some(status => status.id === 'timedGate' && status.seconds === 3), 'gate shows the full deadline');
        hit();
        check(engine.depth === 1 && engine.shieldSaves === 0, 'open gate works without a shield');
        check(!engine.getHudSnapshot().statuses.some(status => status.id === 'timedGate'), 'gate clock clears after passage');
        for (const shield of ['none', 'charge', 'timed']) {
          engine.startSandbox({ ...cfg, fixture: 'timedGate' });
          advance(3.1);
          check(engine.gateRemaining === 0 && engine.phase === 'PLAYING', 'deadline closes without killing an idle player');
          engine.shatterExtraLayers(2, true);
          check(engine.depth === 0, 'extra-layer effects do not bypass a closed gate');
          engine.invulnTimer = 1;
          if (shield === 'charge') engine.shieldCharges = 2;
          if (shield === 'timed') engine.timedShieldRemaining = 2;
          hit();
          if (shield === 'none') check(engine.phase === 'GAMEOVER' && engine.depth === 0, 'closed gate blocks even ordinary immunity');
          else check(engine.depth === 1 && engine.phase === 'PLAYING' && engine.shieldSaves === 1 &&
            engine.shieldCharges === (shield === 'charge' ? 1 : 0) && engine.timedShieldRemaining === 0, shield + ': strong passage spends one shield');
        }
        if (innerWidth > 320) {
          const geometry = { placement: 'center', widthScale: 1 };
          const aimOutsideMarker = () => { engine.slabs[0].angle = 0; };
          engine.startSandbox({ ...cfg, fixture: 'conveyor', geometry });
          aimOutsideMarker();
          hit();
          check(engine.depth === 1 && engine.activeMechanics.has('conveyor'), 'breach activates a negative mechanic away from its icon');
          engine.startSandbox({ ...cfg, fixture: 'conveyor', geometry });
          engine.shatterExtraLayers(1);
          check(engine.depth === 1 && engine.activeMechanics.has('conveyor'), 'bonus shatter also activates negative mechanics');
          engine.startSandbox({ ...cfg, difficulty: 52, geometry });
          const debuffs = Array.from({ length: 900 }, () => engine.generator.nextSlab()).filter(slab => slab.mechanic?.id === 'conveyor');
          const localDebuff = debuffs.find(slab => slab.mechanic.band);
          check(localDebuff && debuffs.some(slab => !slab.mechanic.band), 'both debuff triggers generate at Lv.3');
          for (const strikesMarker of [false, true]) {
            engine.startSandbox({ ...cfg, difficulty: 52, geometry });
            const slab = { ...localDebuff, index: 0, baseSpeed: 0, currentVel: 0, breatheAmp: 0 };
            const target = getEffectiveSegments(slab, 0).find(segment => segment.type === 'safe' && !!segment.mechanic === strikesMarker);
            slab.angle = engine.orbAngle - (target.start + target.end) / 2;
            engine.slabs[0] = slab;
            hit();
            check(engine.depth === 1 && engine.activeMechanics.has('conveyor') === strikesMarker,
              'local debuff triggers only on contact with the marked zone');
          }
          for (const fixture of ['slow', 'stasis', 'spring', 'shield', 'supply']) {
            engine.startSandbox({ ...cfg, fixture, geometry });
            aimOutsideMarker();
            hit();
            check(engine.depth === 1 && !engine.activeMechanics.has(fixture) && !engine.springFlight &&
              !engine.shieldCharges && engine.activePerks.length === 0, fixture + ': missing the marker skips the benefit');
          }
          engine.startSandbox({ ...cfg, difficulty: 10 });
          const easyLayers = Array.from({ length: 200 }, () => engine.generator.nextSlab());
          for (const predicate of [slab => slab.mechanic?.id === 'slow', slab => slab.supplyPerk, slab => slab.shieldPickup]) {
            engine.startSandbox({ ...cfg, difficulty: 10 });
            const layer = easyLayers.find(predicate);
            check(layer, 'generated an automatic benefit on Lv.1');
            const safe = layer.segments.find(segment => segment.type === 'safe');
            engine.slabs[0] = { ...layer, index: 0, angle: .25 - (safe.start + safe.end) * .5 };
            hit();
            check(layer.shieldPickup ? (engine.shieldCharges > 0 || engine.timedShieldRemaining > 0) && engine.depth === 0
              : layer.supplyPerk ? engine.activePerks.includes(layer.supplyPerk)
              : engine.activeMechanics.has('slow'), 'Lv.1 grants the benefit away from its icon');
          }
          engine.startSandbox({ ...cfg, fixture: 'shield', geometry });
          hit();
          check(engine.shieldCharges === 1 && engine.depth === 0, 'shield target still grants protection on the first strike');
          hit();
          check(engine.depth === 1, 'second strike breaks the shield layer');
          engine.startSandbox({ ...cfg, fixture: 'choice', geometry });
          aimOutsideMarker();
          hit();
          check(engine.depth === 1 && engine.activePerks.length === 0, 'blank sector skips the choice reward');
          for (const [id, seconds] of [['conveyor', 2.4], ['slow', 4], ['invert', 3.5], ['tilt', 3.2], ['ricochet', 3.8], ['stasis', 2.8], ['surge', 3.3]]) {
            engine.startSandbox({ ...cfg, fixture: id });
            hit();
            const status = engine.getHudSnapshot().statuses.find(value => value.id === id);
            check(Math.abs(status?.seconds - seconds) < .01, id + ' collision and visible duration');
            for (let i = 0; i < 31; i++) engine.update(1 / 120);
            if (id === 'conveyor') check(engine.orbAngle > .3, 'conveyor horizontal movement');
            if (id === 'slow') check(engine.elapsed < .17, 'whole physics clock scaled');
            if (id === 'invert') check(engine.boardFlip > .85, 'vertical transfer');
            if (id === 'tilt') check(engine.boardTilt > .075, 'tilting board');
            if (id === 'ricochet') check(Math.abs(engine.orbAngle) > .2, 'side impact movement');
            if (id === 'stasis') check(engine.slabs[engine.activeIndex].currentVel === 0, 'static tower');
            if (id === 'surge') check(engine.slabs[engine.activeIndex].currentVel * engine.slabs[engine.activeIndex].baseSpeed < 0, 'surge reverses rotation');
          }
          engine.startSandbox({ ...cfg, fixture: 'spikes' });
          engine.slabs[0].angle = Math.PI / 4;
          engine.shieldCharges = 1;
          hit();
          check(engine.phase === 'PLAYING' && engine.shieldCharges === 0 && engine.shieldSaves === 1, 'spikes consume shield');
          engine.invulnTimer = 0;
          hit();
          check(engine.phase === 'GAMEOVER', 'spikes cause fatal collision without shield');

          for (const [fixture, changed] of [['spikeBloom', 'spikes'], ['swap', 'safe']]) {
            engine.startSandbox({ ...cfg, fixture });
            hit();
            check(engine.getHudSnapshot().statuses.some(status => status.id === fixture && status.seconds > 0),
              fixture + ' starts from an actual impact');
            const raw = engine.slabs[engine.activeIndex];
            const danger = raw.segments.findIndex(segment => segment.type === 'hazard');
            check(danger >= 0 && engine.impactSlab(raw).segments[danger].type === changed, fixture + ' transforms later layers');
          }
          engine.startSandbox({ ...cfg, fixture: 'blink' });
          hit();
          check(engine.getHudSnapshot().statuses.some(status => status.id === 'blink' && status.seconds > 0),
            'blink starts from an actual impact');
          const beforeBlink = engine.activeIndex;
          engine.orbY = -150;
          engine.blinkToNearbyLayer();
          check(engine.activeIndex >= beforeBlink && engine.activeIndex <= beforeBlink + 1 &&
            Math.abs(engine.orbY - (engine.slabs[engine.activeIndex].index * 26 - 14)) < .03, 'blink predicts a nearby real landing');
          const landed = engine.activeIndex;
          engine.blinkToNearbyLayer();
          check(engine.activeIndex === landed, 'one teleport per descent');

          engine.startSandbox({ ...cfg, fixture: 'echo' });
          hit(false);
          check(engine.echoShadow?.index === 1 && !engine.isHolding, 'echo starts on the next ring and interrupts the activation hold');
          check(engine.getHudSnapshot().statuses.some(status => status.id === 'echo' && status.seconds > 0), 'echo countdown');
          engine.endHold();
          hit();
          check(engine.phase === 'GAMEOVER' && engine.depth === 1, 'striking the active echo is lethal');
          engine.startSandbox({ ...cfg, fixture: 'echo' });
          hit();
          advance(2.25);
          check(!engine.echoShadow && !engine.getHudSnapshot().statuses.some(status => status.id === 'echo'), 'echo expires in both simulation and HUD');

          engine.startGeniusTraining();
          check(engine.getHudSnapshot().geniusDrill.count === 9, 'tutorial includes nine lessons');
          for (const [index, id] of [[8, 'spikeBloom'], [12, 'swap'], [20, 'blink']]) {
            check(engine.slabs[index].mechanic?.id === id && engine.slabs[index].segments[0].type === 'safe',
              id + ' is a real lesson fixture');
          }
          engine.setPerkClaimMode('manual');
          const lessons = ['choice', 'stasis', 'spikeBloom', 'swap', 'surge', 'blink', 'echo', 'spring', 'timedGate'];
          for (let step = 0; step < lessons.length; step++) {
            const id = lessons[step];
            const start = step * 4;
            check(engine.activeIndex === start && engine.getHudSnapshot().geniusDrill.id === id, id + ': reached lesson');
            if (id === 'choice') {
              for (let frame = 0; frame < 45 && engine.activeIndex === start; frame++) hit(false);
              check(engine.activePerks.length === 1, 'training grants the selected perk');
              engine.endHold();
              for (let frame = 0; frame < 120; frame++) engine.update(1 / 120);
            } else if (id === 'timedGate') {
              check(engine.getHudSnapshot().statuses.some(status => status.id === id && status.seconds > 0), 'gate starts on arrival');
              hit();
            } else {
              hit();
              check(engine.getHudSnapshot().statuses.some(status => status.id === id && status.seconds > 0),
                id + ': actual activation shows its remaining time');
            }
            check(engine.activeIndex === start + 1, id + ': broke the first slab');
            if (id === 'swap') {
              // The original safe side is now dangerous. Colliding there retries this lesson.
              engine.slabs[engine.activeIndex].angle = -Math.PI * .62;
              hit();
              check(engine.activeIndex === start && engine.getHudSnapshot().geniusDrill.id === id, 'an actual collision restarts only this lesson');
              hit();
            }
            if (id === 'echo') advance(.98);
            if (id === 'spring') {
              springApex();
              engine.beginHold();
              engine.endHold();
              advance(.3);
            } else hit();
            check(engine.activeIndex === start + (id === 'blink' || id === 'spring' ? 3 : 2),
              id + ': collision resolves on the expected layer');
            if (engine.activeIndex === start + 2) hit();
            hit(false);
            if (id !== 'timedGate') {
              check(engine.activeIndex === start + 4 && !engine.isHolding && engine.inputLockedUntilRelease,
                id + ': an uninterrupted hold stops at the lesson boundary');
              engine.beginHold();
              check(!engine.isHolding, 'a fresh press requires a release');
              engine.endHold();
              check(!engine.inputLockedUntilRelease, 'release allows the next lesson');
            }
          }
          check(!engine.getHudSnapshot().geniusDrill && engine.store.getProfile().geniusTutorialDone,
            'all nine lessons return to the game and persist completion');

          engine.startSandbox({ ...cfg, fixture: 'choice' });
          engine.overdriveCharge = .99;
          engine.triggerOverdrive();
          engine.overdriveLayersRemaining = 1;
          const previous = engine.slabs[0].perkChoices?.map(card => card.id).join('|');
          hit(false);
          check(engine.depth === 1 && !engine.isOverdrive, 'overdrive penetrates choice slab');
          const returned = engine.slabs[2];
          check(returned.index === 2 && returned.segments[0].type === 'perk_1' && returned.perkChoices?.map(card => card.id).join('|') === previous,
            'choice reappears with its original contents ahead of the ball');
          engine.startSandbox({ ...cfg, fixture: 'choice' });
          engine.setPerkClaimMode('auto');
          hit(false);
          check(engine.depth === 1 && engine.activePerks.length === 1, 'automatic choice');
          engine.startSandbox({ ...cfg, fixture: 'choice' });
          engine.setPerkClaimMode('manual');
          for (let i = 0; i < 45; i++) hit(false);
          check(engine.depth >= 1 && engine.activePerks.length === 1, 'manual choice');

          engine.startSandbox({ ...cfg, mode: 'collapse' });
          for (let i = 0; i < 2; i++) {
            engine.collapseFront = engine.depth - .1;
            engine.triggerFatalImpact();
            check(engine.phase === 'PLAYING' && engine.collapseGrace > 0, 'protected opening hit ' + i);
          }
          engine.collapseFront = 0;
          engine.triggerFatalImpact();
          check(engine.phase === 'GAMEOVER', 'third collision can end run');

          engine.startSandbox({ ...cfg, mode: 'rhythm' });
          engine.hasStartedAction = true;
          const begin = engine.slabs[0].segments[0].end;
          engine.rhythmTime = 6.5;
          check(engine.getHudSnapshot().statuses.some(status => status.id === 'phrase' && status.seconds > 0), 'rhythm warning');
          engine.rhythmTime = 7.98;
          engine.lastRotatedBeat = 7;
          engine.updateRhythm(.05);
          check(engine.slabs[0].segments[0].end !== begin, 'rhythm phrase regenerates actual geometry');
        }
        engine.startRun('endless');
        engine.hasStartedAction = true;
        engine.combo = 3;
        engine.emitHud(true);
        window.applyHudTestState = (state) => {
          if (state === 'finish') engine.triggerFatalImpact();
          else {
            engine.shieldCharges = state === 'clear' ? 0 : 1;
            engine.activePerks = state === 'perks' || state === 'full' ? ['overclock', 'last_stand'] : [];
            engine.store.setHudBuffLayout(state === 'full' ? 'split' : 'merged');
            engine.emitHud(true);
          }
          return engine.phase;
        };
        return { phase: engine.phase };
      });
      assert.equal(report.phase, 'PLAYING');
      const legacyHud = page.getByLabel('顶部强化状态', { exact: true });
      const rightHud = page.getByLabel('对局状态', { exact: true });
      await legacyHud.getByText('连击×3', { exact: true }).waitFor();
      await page.evaluate(() => window.applyHudTestState('shield'));
      await rightHud.getByText('护盾', { exact: true }).waitFor();
      await legacyHud.getByText('连击×3', { exact: true }).waitFor();
      await page.evaluate(() => window.applyHudTestState('perks'));
      await rightHud.getByText('挡一次撞击', { exact: true }).waitFor();
      await rightHud.getByRole('button', { name: '护盾', exact: true }).waitFor();
      assert.equal(await rightHud.getByText('护盾', { exact: true }).count(), 0);
      assert.equal(await rightHud.locator('.skill-hud-detail').count(), 1);
      await rightHud.getByRole('button', { name: '护盾', exact: true }).click();
      await rightHud.getByText('护盾', { exact: true }).waitFor();
      await rightHud.getByText('挡一次撞击', { exact: true }).waitFor();
      await legacyHud.getByTitle('连破更快进入超神 · 本局', { exact: true }).waitFor();
      assert.equal(await legacyHud.getByTitle('挡一次撞击 · 1 次', { exact: true }).count(), 0);
      await page.evaluate(() => window.applyHudTestState('full'));
      await rightHud.getByText('连破更快进入超神', { exact: true }).waitFor();
      await legacyHud.waitFor({ state: 'hidden' });
      await page.getByText('×3', { exact: true }).waitFor();
      await page.evaluate(() => window.applyHudTestState('clear'));
      await rightHud.waitFor({ state: 'hidden' });
      await legacyHud.waitFor();
      assert.equal(await page.evaluate(() => window.applyHudTestState('finish')), 'GAMEOVER');
      await page.getByRole('button', { name: '再来一局' }).waitFor();
      const panel = page.getByRole('dialog').locator('main');
      const bounds = await panel.boundingBox();
      assert.ok(bounds && bounds.width <= width && bounds.width >= (width === 320 ? 285 : 650));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      console.log(width + 'px settlement and gameplay collision checks passed');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
