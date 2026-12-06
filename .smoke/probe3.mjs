import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const ed = window.__editor;
  const pop = ed.pops[1]; // f2
  const m = pop.meshes[0];
  const md = m._thinInstanceDataStorage?.matrixData;
  return {
    plant0: pop.plants[0].pos,
    terrainAtPlant0: ed.terrain.sample(pop.plants[0].pos.x, pop.plants[0].pos.z),
    tpl: pop.templatePlants.map((l) => l.length),
    thin0: m._thinInstanceDataStorage?.instancesCount,
    firstMatrix: md ? Array.from(md.slice(12, 15)) : null, // translation part
    meshPos: m.position.asArray(),
    meshEnabled: m.isEnabled(),
    alwaysActive: m.alwaysSelectAsActiveMesh,
    matAlpha: m.material?.alpha,
    matVisibility: m.visibility,
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
