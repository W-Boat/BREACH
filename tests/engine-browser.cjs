const assert = require('node:assert/strict');
const { chromium } = require(process.env.BREACH_PLAYWRIGHT ?? 'playwright-core');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BREACH_CHROME });
  try {
    const base = process.env.BREACH_URL ?? 'http://127.0.0.1:3422/';
    for (const width of [320, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 760 }, reducedMotion: 'reduce' });
      page.setDefaultTimeout(8000);
      await page.addInitScript(() => {
        localStorage.breach_profile_v3 = JSON.stringify({ tutorialDone: true, stats: { totalRuns: 6 }, difficulty: 25 });
        localStorage.breach_muted = '1';
      });
      await page.goto(base);
      await page.getByLabel('破层游戏主画布').waitFor();
      const report = await page.evaluate(async () => {
        const appSource = await fetch('/src/App.tsx').then(res => res.text());
        const module = appSource.match(/from ["']([^"']*\/GameEngine\.ts[^"']*)["']/)[1];
        const { GameEngine } = await import(module);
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
        if (innerWidth > 320) {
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
        engine.triggerFatalImpact();
        return { phase: engine.phase };
      });
      assert.equal(report.phase, 'GAMEOVER');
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
