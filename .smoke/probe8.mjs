import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const ed = window.__editor;
  const p = ed.pops[2].plants.find((x) => x.alive);
  ed.camera.target.set(p.pos.x, p.pos.y, p.pos.z);
  ed.camera.radius = 12;
  ed.scene.render();
  const cx = Math.floor(ed.engine.getRenderWidth() / 2);
  const cy = Math.floor(ed.engine.getRenderHeight() / 2);
  const hitAny = ed.scene.pick(cx, cy);
  const hitPop = ed.scene.pick(cx, cy, (m) => !!m.metadata?.pop);
  return {
    cx, cy,
    any: hitAny ? { hit: hitAny.hit, mesh: hitAny.pickedMesh?.name, thin: hitAny.thinInstanceIndex, dist: hitAny.distance } : null,
    pop: hitPop ? { hit: hitPop.hit, mesh: hitPop.pickedMesh?.name, thin: hitPop.thinInstanceIndex, dist: hitPop.distance } : null,
    plantPos: p.pos,
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
