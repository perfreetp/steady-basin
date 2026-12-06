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
  const ray = ed.scene.createPickingRay(cx, cy, null, ed.camera);
  const world = m.computeWorldMatrix(false, ed.camera);
  const M = world.constructor;
  // 阶段1：整网格包围盒检测（ray 转到 mesh 局部空间）
  const inv = M.Identity();
  world.invertToRef(inv);
  const localRay = ray.constructor.Transform(ray, inv);
  const bi = m.getBoundingInfo();
  const broadSphere = localRay.intersectsSphere(bi.boundingSphere, 0);
  const broadBox = localRay.intersectsBox(bi.boundingBox, 0);
  // 阶段2：逐实例（tmpMatrix = instance * world）
  const wm = m.thinInstanceGetWorldMatrices();
  const tmp = M.Identity();
  wm[0].multiplyToRef(world, tmp);
  const inv2 = M.Identity();
  tmp.invertToRef(inv2);
  const localRay2 = ray.constructor.Transform(ray, inv2);
  const tri = m.intersects(localRay2, true, undefined, false, tmp, true);
  return {
    rayOrigin: ray.origin.asArray().map((v) => +v.toFixed(1)),
    rayDir: ray.direction.asArray().map((v) => +v.toFixed(2)),
    broadSphere, broadBox,
    localRay2Origin: localRay2.origin.asArray().map((v) => +v.toFixed(2)),
    triHit: tri.hit,
    positions: m._positions ? m._positions.length : null,
    indices: m.getIndices()?.length,
    totalVerts: m.getTotalVertices(),
    genPoints: m._generatePointsArray(),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
