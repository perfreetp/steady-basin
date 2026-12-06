import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
await page.evaluate(() => { document.querySelector('param-panel').shadowRoot.querySelectorAll('.tabs button')[2].click(); });
await page.evaluate(() => {
  const root = document.querySelector('param-panel').shadowRoot;
  const d = root.getElementById('sowing');
  d.value = '2026-03-22'; d.dispatchEvent(new Event('change'));
});
await page.waitForTimeout(500);
const r = await page.evaluate(() => {
  const ed = window.__editor;
  ed.setMode('delete');
  const p = ed.pops[2].plants.find((x) => x.alive);
  ed.camera.target.set(p.pos.x, p.pos.y, p.pos.z);
  ed.camera.radius = 12;
  ed.scene.render();
  const V3 = ed.camera.target.constructor;
  const M = ed.camera.getWorldMatrix().constructor;
  const viewport = ed.camera.viewport.toGlobal(ed.engine.getRenderWidth(), ed.engine.getRenderHeight());
  const transform = ed.scene.getTransformMatrix();
  let min = 1e9;
  for (const pop of ed.pops) {
    for (const plant of pop.plants) {
      if (!plant.alive) continue;
      const sp = V3.Project(new V3(plant.pos.x, plant.pos.y + plant.height * 0.5, plant.pos.z), M.IdentityReadOnly, transform, viewport);
      const d = Math.hypot(sp.x - 800, sp.y - 450);
      if (d < min) min = d;
    }
  }
  return { minDist: min, camTarget: ed.camera.target.asArray(), camRadius: ed.camera.radius, plantPos: p.pos };
});
console.log(JSON.stringify(r));
await browser.close();
