import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
// 复刻 interact.mjs 的前置步骤
await page.evaluate(() => { document.querySelector('param-panel').shadowRoot.querySelectorAll('.tabs button')[2].click(); });
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector('param-panel').shadowRoot;
  const sel = root.getElementById('variety');
  sel.value = 'late'; sel.dispatchEvent(new Event('change'));
});
await page.waitForTimeout(500);
await page.evaluate(() => {
  const root = document.querySelector('param-panel').shadowRoot;
  const d = root.getElementById('sowing');
  d.value = '2026-03-22'; d.dispatchEvent(new Event('change'));
});
await page.waitForTimeout(500);
await page.evaluate(() => { window.__editor.setMode('delete'); });
await page.waitForTimeout(200);
await page.evaluate(() => {
  const ed = window.__editor;
  const p = ed.pops[2].plants.find((x) => x.alive);
  ed.camera.target.set(p.pos.x, p.pos.y, p.pos.z);
  ed.camera.radius = 12;
  ed.scene.render();
});
await page.waitForTimeout(300);
// 点击前：手动算最近距离
const dbg = await page.evaluate(() => {
  const ed = window.__editor;
  const viewport = ed.camera.viewport.toGlobal(ed.engine.getRenderWidth(), ed.engine.getRenderHeight());
  const transform = ed.scene.getTransformMatrix();
  let min = 1e9, count = 0;
  for (const pop of ed.pops) {
    for (const plant of pop.plants) {
      if (!plant.alive) continue;
      const V = plant.pos.constructor;
      // 用 Babylon 的 Project（从现有对象取构造器）
      const sp = ed.camera.getScene().getTransformMatrix ? null : null;
      const proj = window.__vec3project;
      return { needHelper: true };
    }
  }
  return { needHelper: true };
});
// 直接点击，然后检查
await page.mouse.click(800, 450);
await page.waitForTimeout(400);
const after = await page.evaluate(() => ({
  alive: window.__editor.pops[2].plants.filter((x) => x.alive).length,
  mode: window.__editor.mode,
  pointerEvents: window.__editor.scene.onPointerObservable.hasObservers(),
}));
console.log(JSON.stringify(after));
await browser.close();
