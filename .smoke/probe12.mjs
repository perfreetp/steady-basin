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
  const world = m.computeWorldMatrix(false, ed.camera);
  const M = world.constructor;
  const wm = m.thinInstanceGetWorldMatrices();
  const tmp = M.Identity();
  wm[0].multiplyToRef(world, tmp);
  const inv2 = M.Identity();
  tmp.invertToRef(inv2);
  // 从植株正上方向下射
  const RayCtor = ed.scene.createPickingRay(0, 0, null, ed.camera).constructor;
  const V = ray0 => ray0;
  const down = new RayCtor(new p.pos.constructor(p.pos.x, p.pos.y + 5, p.pos.z), new p.pos.constructor(0, -1, 0));
  const localDown = RayCtor.Transform(down, inv2);
  const hitDown = m.intersects(localDown, true, undefined, false, tmp, true);
  // 水平穿过植株中部
  const across = new RayCtor(new p.pos.constructor(p.pos.x - 5, p.pos.y + 0.4, p.pos.z), new p.pos.constructor(1, 0, 0));
  const localAcross = RayCtor.Transform(across, inv2);
  const hitAcross = m.intersects(localAcross, true, undefined, false, tmp, true);
  return { hitDown: hitDown.hit, hitAcross: hitAcross.hit };
});
console.log(JSON.stringify(info));
await browser.close();
