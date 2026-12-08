const assert = require('node:assert/strict');
const { chromium } = require(process.env.BREACH_PLAYWRIGHT ?? 'playwright-core');
const base = process.env.BREACH_URL ?? 'http://127.0.0.1:3422/';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BREACH_CHROME });
  try {
    const debug = await browser.newPage({ viewport: { width: 390, height: 740 } });
    debug.setDefaultTimeout(8000);
    const errors = [];
    debug.on('pageerror', error => errors.push(error.message));
    await debug.goto(base + '?debug=1');
    const hammer = debug.getByRole('region', { name: '沙盒实机' });
    await hammer.waitFor();
    await debug.getByRole('button', { name: '箭头传送带' }).click();
    await debug.keyboard.press('Space');
    const named = name => debug.getByRole('progressbar', { name, exact: true });
    await named('箭头传送带').waitFor();
    assert.match(await named('箭头传送带').getAttribute('aria-valuetext'), /秒/);
    await named('箭头传送带').waitFor({ state: 'hidden' });
    await debug.getByRole('button', { name: '限时护盾' }).click();
    await debug.keyboard.press('Space');
    await named('限时护盾').waitFor();
    assert.match(await hammer.innerText(), /0 层/);
    await debug.keyboard.press('Space');
    await hammer.getByText(/1 层/).waitFor();
    assert.equal(await debug.evaluate(() => localStorage.getItem('breach_profile_v3')), null);
    await debug.getByRole('button', { name: '参数', exact: true }).click();
    await debug.getByRole('button', { name: '应用参数并生成塔' }).waitFor();
    assert.equal(await debug.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
    console.log('mobile debug, actual input, countdown expiry, shield two impacts, no save mutations');

    const page = await browser.newPage({ viewport: { width: 1280, height: 810 } });
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      if (!localStorage.breach_profile_v3) localStorage.breach_profile_v3 = JSON.stringify({
        tutorialDone: true, stats: { totalRuns: 4 }, difficulty: 25, crystals: 180,
      });
      localStorage.breach_muted = '1';
    });
    await page.goto(base);
    const options = page.getByRole('button', { name: '游戏菜单', exact: true });
    await options.click();
    await page.getByRole('dialog', { name: '游戏菜单' }).getByRole('button', { name: '设置', exact: true }).click();
    await page.getByRole('link', { name: '调试工作台' }).waitFor();
    await page.getByRole('button', { name: '天才', exact: true }).click();
    await page.getByText('天才训练 1/3', { exact: true }).waitFor();
    await page.getByRole('button', { name: '跳过', exact: true }).click();
    await page.getByText('天才训练 1/3', { exact: true }).waitFor({ state: 'hidden' });
    await options.click();
    await page.getByRole('dialog', { name: '游戏菜单' }).getByRole('button', { name: '设置', exact: true }).click();
    await page.getByRole('button', { name: '重练天才模式' }).waitFor();
    await page.getByRole('button', { name: '返回游戏菜单' }).click();
    await page.getByRole('dialog', { name: '游戏菜单' }).getByRole('button', { name: '主题', exact: true }).click();
    await page.getByRole('button', { name: '碎晶卡池', exact: true }).click();
    await page.getByRole('button', { name: '开启五张 · 125' }).click();
    await page.getByRole('button', { name: '翻开 1/5' }).waitFor();
    for (let i = 1; i <= 5; i++) await page.getByRole('button', { name: '翻开 ' + i + '/5' }).click();
    const data = await page.evaluate(() => JSON.parse(localStorage.breach_profile_v3));
    assert.equal(data.crystals, 55);
    assert.equal(data.unlockedSkins.length - 3 + data.purchasedThemeIds.length, 5);
    assert.deepEqual(errors, []);
    console.log('existing player unlock, first genius instruction, replay entry, five distinct cards and crystal deduction');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
