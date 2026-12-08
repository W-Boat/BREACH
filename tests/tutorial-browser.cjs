const { chromium } = require(process.env.BREACH_PLAYWRIGHT ?? 'playwright-core');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BREACH_CHROME });
  try {
    const p = await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});
    p.setDefaultTimeout(8000);
    await p.goto(process.env.BREACH_URL ?? 'http://127.0.0.1:3422/');
    const text = (name) => p.getByText(name, { exact: true }).first();
    const instructions = () => p.locator('#tutorial-step-title').innerText();
    console.log(await instructions());
    await p.keyboard.press('ArrowDown');
    await p.waitForFunction(() => document.getElementById('tutorial-step-title')?.textContent.includes('按住'));
    console.log(await instructions());
    await p.keyboard.down('Space');
    await p.waitForFunction(() => document.getElementById('tutorial-step-title')?.textContent.includes('松手'));
    await p.keyboard.up('Space');
    await p.waitForFunction(() => document.getElementById('tutorial-step-title')?.textContent.includes('轻点'));
    await p.keyboard.press('ArrowDown');
    await text('轻点破开强化补给').waitFor();
    await p.keyboard.press('ArrowDown');
    await text('轻点护盾块，拿到护盾').waitFor();
    await p.keyboard.press('ArrowDown');
    await text('护盾到手，再点下潜').waitFor();
    await p.keyboard.press('ArrowDown');
    await text('按住连破，充满狂热').waitFor();
    await p.keyboard.down('Space');
    await text('狂热开启，穿过斜纹').waitFor();
    await p.keyboard.up('Space');
    await p.getByRole('button', { name: '卡顿，开启性能模式' }).waitFor();
    console.log('fresh tutorial: tap, hold, release at hazard, supply, twice-hit shield, fever, performance prompt');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
