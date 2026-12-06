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
  const d = root.getElementById('sowing');
  d.value = '2026-03-22'; d.dispatchEvent(new Event('change'));
});
await page.waitForTimeout(500);
const st = await page.evaluate(() => {
  const ed = window.__editor;
  ed.setMode('delete');
  const p = ed.pops[2].plants.find((x) => x.alive);
  ed.camera.target.set(p.pos.x, p.pos.y, p.pos.z);
  ed.camera.radius = 12;
  ed.scene.render();
  return { stage: ed.pops[2].stats().stage, n: ed.pops[2].plants.filter((x) => x.alive).length };
});
console.log('before click:', JSON.stringify(st));
await page.mouse.click(800, 450);
await page.waitForTimeout(400);
const after = await page.evaluate(() => window.__editor.pops[2].plants.filter((x) => x.alive).length);
console.log('after click:', after);
await browser.close();
