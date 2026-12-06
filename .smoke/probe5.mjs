import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const ed = window.__editor;
  const nan = (arr) => { let n = 0; for (let i = 0; i < arr.length; i++) if (!isFinite(arr[i])) n++; return n; };
  const pop = ed.pops[1];
  const m0 = pop.meshes[0];
  const md = m0._thinInstanceDataStorage.matrixData;
  const heights = ed.terrain.heights;
  // 每株植物的数值检查
  let badPlants = 0;
  for (const p of pop.plants) {
    if (!isFinite(p.pos.x) || !isFinite(p.pos.y) || !isFinite(p.pos.z) || !isFinite(p.height) || !isFinite(p.rot)) badPlants++;
  }
  // 三个田块分别检查
  const perPop = ed.pops.map((pp) => {
    let bad = 0;
    for (const p of pp.plants) if (!isFinite(p.pos.y)) bad++;
    return { id: pp.config.id, bad, total: pp.plants.length };
  });
  return {
    nanInF2Matrix: nan(md),
    matrixLen: md.length,
    nanInHeights: nan(heights),
    badPlantsF2: badPlants,
    perPop,
    f2plant0height: pop.plants[0].height,
    f2heights: pop.plants.slice(0, 5).map((p) => p.height.toFixed(3)),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
