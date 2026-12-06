import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const ed = window.__editor;
  const pop = ed.pops[0];
  const mesh = pop.meshes[0];
  return {
    plants: pop.plants.length,
    alive: pop.plants.filter((p) => p.alive).length,
    tpl0: pop.templatePlants.map((l) => l.length),
    thinCount: mesh._thinInstanceDataStorage?.instancesCount,
    hasMatrix: !!mesh._thinInstanceDataStorage?.matrixData,
    enabled: mesh.isEnabled(),
    visible: mesh.isVisible,
    meshPos: mesh.position.asArray(),
    sample0: pop.plants[0],
    inScene: ed.scene.meshes.length,
    camBeta: ed.camera.beta,
    camRadius: ed.camera.radius,
  };
});
console.log(JSON.stringify(info, null, 1), 'ERRORS:', JSON.stringify(errors));
await browser.close();
