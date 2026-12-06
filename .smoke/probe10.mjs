import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const ed = window.__editor;
  const pop = ed.pops[2];
  const m = pop.meshes[0];
  const p = pop.plants.find((x) => x.alive && x.template === 0);
  ed.camera.target.set(p.pos.x, p.pos.y, p.pos.z);
  ed.camera.radius = 12;
  ed.scene.render();
  const cx = Math.floor(ed.engine.getRenderWidth() / 2);
  const cy = Math.floor(ed.engine.getRenderHeight() / 2);
  const wm = m.thinInstanceGetWorldMatrices();
  return {
    hasThin: m.hasThinInstances,
    thinPick: m.thinInstanceEnablePicking,
    wmLen: wm.length,
    wm0: wm.length ? Array.from(wm[0].m.slice(12, 15)) : null,
    // 直接走一遍 pick，带详细结果
    pick: (() => {
      const hit = ed.scene.pick(cx, cy, (mm) => mm === m);
      return { hit: hit.hit, thin: hit.thinInstanceIndex, mesh: hit.pickedMesh?.name, dist: hit.distance };
    })(),
    pickAll: (() => {
      const hit = ed.scene.pick(cx, cy);
      return { hit: hit.hit, mesh: hit.pickedMesh?.name, thin: hit.thinInstanceIndex };
    })(),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
