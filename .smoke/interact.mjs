import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);

const statsOf = () => page.evaluate(() => window.__editor.pops.map((p) => p.stats()).map((s) => ({
  id: s.fieldId, v: s.varietyName, n: s.count, h: Math.round(s.avgHeightCm), d: +s.density.toFixed(1), stage: s.stage,
})));

console.log('初始:', JSON.stringify(await statsOf()));

// 1) 田块3 换晚稻 + 行距 8 寸（规格书里的例子）
await page.evaluate(() => {
  const panel = document.querySelector('param-panel');
  const root = panel.shadowRoot;
  root.querySelectorAll('.tabs button')[2].click(); // 选田块3
});
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector('param-panel').shadowRoot;
  const sel = root.getElementById('variety');
  sel.value = 'late';
  sel.dispatchEvent(new Event('change'));
});
await page.waitForTimeout(500);
await page.evaluate(() => {
  const root = document.querySelector('param-panel').shadowRoot;
  const row = root.getElementById('row');
  row.value = '8';
  row.dispatchEvent(new Event('input'));
});
await page.waitForTimeout(500);
console.log('田块3换晚稻+行距8寸:', JSON.stringify(await statsOf()));
await page.evaluate(() => { const ed = window.__editor; ed.camera.target.set(43, 0, 33); ed.camera.beta = 0.9; ed.camera.radius = 60; });
await page.waitForTimeout(400);
await page.screenshot({ path: '.smoke/t1-late-rice.png' });

// 2) 播期往前推一个月 → 长势往前推一档
const before = (await statsOf())[2];
await page.evaluate(() => {
  const root = document.querySelector('param-panel').shadowRoot;
  const d = root.getElementById('sowing');
  d.value = '2026-03-22';
  d.dispatchEvent(new Event('change'));
});
await page.waitForTimeout(500);
const after = (await statsOf())[2];
console.log('播期提前30天:', before.stage, before.h, '->', after.stage, after.h);

// 3) 点选删除单株：在田块3 中央点一下
await page.evaluate(() => { window.__editor.setMode('delete'); });
await page.waitForTimeout(200);
const nBefore = (await statsOf())[2].n;
// 把相机对准一株活植株，点画面中央
await page.evaluate(() => {
  const ed = window.__editor;
  const p = ed.pops[2].plants.find((x) => x.alive);
  ed.camera.target.set(p.pos.x, p.pos.y, p.pos.z);
  ed.camera.radius = 12;
  ed.scene.render(); // 无头渲染帧慢，强制刷一帧让变换矩阵生效
});
await page.waitForTimeout(300);
await page.mouse.click(800, 450);
await page.waitForTimeout(300);
const nAfter = (await statsOf())[2].n;
console.log('点选删除:', nBefore, '->', nAfter, nAfter === nBefore - 1 ? 'OK' : 'FAIL');

// 4) 框选稀疏：在田块3 上拖一个框
await page.evaluate(() => { window.__editor.setMode('thin'); });
await page.waitForTimeout(200);
await page.mouse.move(600, 350);
await page.mouse.down();
await page.mouse.move(1000, 650, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(400);
const nThin = (await statsOf())[2].n;
console.log('框选稀疏:', nAfter, '->', nThin, nThin < nAfter ? 'OK' : 'FAIL');
await page.screenshot({ path: '.smoke/t4-thinned.png' });

// 5) 地形抬升：在田块3 中央刷一笔，检查植株贴地
await page.evaluate(() => { window.__editor.setMode('raise'); });
await page.waitForTimeout(200);
await page.mouse.move(750, 480);
await page.mouse.down();
await page.mouse.move(850, 480, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(500);
const snap = await page.evaluate(() => {
  const ed = window.__editor;
  const pop = ed.pops[2];
  let maxErr = 0;
  for (const p of pop.plants) {
    const err = Math.abs(p.pos.y - ed.terrain.sample(p.pos.x, p.pos.z));
    if (err > maxErr) maxErr = err;
  }
  return maxErr;
});
console.log('地形抬升后贴地误差:', snap.toFixed(4), snap < 0.001 ? 'OK' : 'FAIL');
await page.screenshot({ path: '.smoke/t5-terrain.png' });

console.log('PAGEERRORS:', JSON.stringify(errors));
await browser.close();
