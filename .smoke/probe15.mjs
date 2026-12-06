import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
await page.evaluate(() => { document.querySelector('param-panel').shadowRoot.querySelectorAll('.tabs button')[2].click(); });
await page.waitForTimeout(300);
await page.evaluate(() => {
  const root = document.querySelector('param-panel').shadowRoot;
  const sel = root.getElementById('variety');
  sel.value = 'late'; sel.dispatchEvent(new Event('change'));
});
await page.waitForTimeout(500);
await page.evaluate(() => { window.__editor.setMode('delete'); });
await page.evaluate(() => {
  const ed = window.__editor;
  const p = ed.pops[2].plants.find((x) => x.alive);
  ed.camera.target.set(p.pos.x, p.pos.y, p.pos.z);
  ed.camera.radius = 12;
  ed.scene.render();
  // 挂钩 POINTERDOWN 记录
  window.__downs = [];
  ed.scene.onPointerObservable.add((pi) => {
    if (pi.type === 1) window.__downs.push({ x: ed.scene.pointerX, y: ed.scene.pointerY, mode: ed.mode });
  });
});
await page.mouse.click(800, 450);
await page.waitForTimeout(400);
const r = await page.evaluate(() => ({
  downs: window.__downs,
  alive: window.__editor.pops[2].plants.filter((x) => x.alive).length,
}));
console.log(JSON.stringify(r));
await browser.close();
