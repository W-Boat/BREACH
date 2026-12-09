const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require(process.env.BREACH_PLAYWRIGHT ?? 'playwright-core');

const password = randomBytes(20).toString('hex');
const dataDir = mkdtempSync(join(tmpdir(), 'breach-admin-browser-'));
const server = spawn(process.execPath, ['.breach/build/server.mjs'], {
  env: { ...process.env, BREACH_API_HOST: '127.0.0.1', BREACH_API_PORT: '0', BREACH_DATA_DIR: dataDir,
    BREACH_ADMIN_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const listening = new Promise((resolve, reject) => {
  server.stdout.on('data', (data) => {
    const match = String(data).match(/http:\/\/127\.0\.0\.1:(\d+)/);
    if (match) resolve(match[0]);
  });
  server.once('error', reject);
  server.once('exit', code => reject(Error('Server exited: ' + code)));
});

(async () => {
  const base = await listening;
  const browser = await chromium.launch({ executablePath: process.env.BREACH_CHROME });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 810 }, reducedMotion: 'reduce' });
    const admin = await context.newPage();
    admin.setDefaultTimeout(10_000);
    const errors = [];
    admin.on('pageerror', error => errors.push(error.message));
    await admin.goto(base + '/admin/');
    await admin.getByLabel(/账号/).fill('admin');
    await admin.getByLabel(/密码/).fill(password);
    await admin.getByRole('button', { name: '登录', exact: true }).click();
    await admin.getByRole('heading', { name: '首次登录请更换密码' }).waitFor();
    const replacement = randomBytes(20).toString('hex');
    await admin.getByLabel(/^新密码/).fill(replacement);
    await admin.getByLabel(/^确认新密码/).fill(replacement);
    await admin.getByRole('button', { name: '更换密码并登录', exact: true }).click();
    await admin.getByText('近 24 小时活跃玩家', { exact: true }).waitFor();
    await admin.getByText('近 24 小时独立活跃 IP', { exact: true }).waitFor();

    const game = await context.newPage();
    game.setDefaultTimeout(10_000);
    game.on('pageerror', error => errors.push(error.message));
    await game.addInitScript(() => {
      if (!localStorage.breach_profile_v3) localStorage.breach_profile_v3 = JSON.stringify({
        playerId: 'browser_test_player', nickname: '浏览器验收', tutorialDone: true,
        stats: { totalRuns: 4 }, difficulty: 75, crystals: 180, promptForRevive: false,
      });
      localStorage.breach_muted = '1';
    });
    const registration = game.waitForResponse(res => res.url().endsWith('/api/profile/sync'));
    await game.goto(base);
    const registered = await registration;
    assert.equal(registered.status(), 200);
    await admin.getByRole('menuitem', { name: '玩家', exact: true }).click();
    await admin.getByText('浏览器验收', { exact: true }).waitFor();

    await admin.getByRole('menuitem', { name: '公告', exact: true }).click();
    await admin.getByRole('link', { name: '新建', exact: true }).click();
    await admin.getByLabel('标题').fill('联机验收公告');
    await admin.getByLabel('正文').fill('从运营后台发布到游戏。');
    await admin.getByText('发布到游戏菜单', { exact: true }).click();
    await admin.getByRole('button', { name: '保存', exact: true }).click();
    await admin.getByRole('cell', { name: '联机验收公告', exact: true }).waitFor();
    await game.getByRole('button', { name: '游戏菜单', exact: true }).click();
    await game.getByText('联机验收公告', { exact: true }).click();
    await game.getByText('从运营后台发布到游戏。', { exact: true }).waitFor();

    await admin.getByRole('menuitem', { name: '碎晶发放', exact: true }).click();
    await admin.getByRole('link', { name: '新建', exact: true }).click();
    await admin.getByLabel('玩家 ID').fill('browser_test_player');
    await admin.getByLabel('数量').fill('15');
    await admin.getByLabel('发放原因').fill('联机验收');
    await admin.getByRole('button', { name: '保存', exact: true }).click();
    await admin.getByRole('cell', { name: '联机验收', exact: true }).waitFor();

    await admin.getByRole('menuitem', { name: '服务设置', exact: true }).click();
    await admin.getByRole('cell', { name: '卡池开包与翻牌演出', exact: true }).click();
    await admin.getByText('开放', { exact: true }).click();
    await admin.getByRole('button', { name: '保存', exact: true }).click();
    await admin.getByRole('cell', { name: '卡池开包与翻牌演出', exact: true }).waitFor();
    const liveSettings = game.waitForResponse(res => res.url().endsWith('/api/gameplay/settings'));
    await game.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert.equal((await (await liveSettings).json()).packAnimations, false);
    await game.emulateMedia({ reducedMotion: 'no-preference' });
    await game.getByRole('dialog', { name: '游戏菜单' }).getByRole('button', { name: '碎晶卡池', exact: true }).click();
    await game.getByRole('button', { name: '联机', exact: true }).click();
    await game.getByText('75 联机碎晶', { exact: true }).waitFor();
    await game.getByRole('button', { name: '开启一张 · 25' }).click();
    await game.getByRole('button', { name: '翻开 1/1' }).click();
    assert.equal(await game.getByRole('region', { name: '抽卡牌堆' }).getAttribute('data-animate'), 'false');
    await game.getByText('50 联机碎晶', { exact: true }).waitFor();
    const saved = await game.evaluate(() => JSON.parse(localStorage.breach_profile_v3));
    assert.equal(saved.crystals, 180);
    assert.equal(saved.unlockedSkins.length - 3 + saved.purchasedThemeIds.length, 1);
    await admin.getByRole('menuitem', { name: '开包流水', exact: true }).click();
    await admin.getByRole('cell', { name: '50', exact: true }).waitFor();

    await game.getByRole('button', { name: '关闭面板' }).click();
    await game.getByRole('dialog').waitFor({ state: 'hidden' });
    await game.bringToFront();
    await game.mouse.move(640, 405);
    const submit = game.waitForResponse(res => res.url().endsWith('/api/scores'), { timeout: 20_000 });
    await game.mouse.down();
    const result = await submit;
    await game.mouse.up();
    assert.equal(result.status(), 200);
    await admin.getByRole('menuitem', { name: '成绩审核', exact: true }).click();
    await admin.getByRole('cell', { name: '无尽', exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log('React-admin login, player registration, announcements, wallet grants, stock forms, card ownership and real game score passed');
  } catch (error) {
    for (const page of browser.contexts().flatMap(context => context.pages())) {
      console.error(page.url(), (await page.locator('body').innerText().catch(() => '')).slice(0, 700));
    }
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (server.exitCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  rmSync(dataDir, { recursive: true, force: true });
});
