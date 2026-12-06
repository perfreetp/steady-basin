import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const ed = window.__editor;
  let activeNames = null;
  ed.scene.onAfterActiveMeshesEvaluationObservable.addOnce(() => {
    activeNames = ed.scene._activeMeshes.data.map((m) => m.name);
  });
  ed.scene.render();
  const f2 = ed.pops[1].meshes.map((m) => ({
    name: m.name,
    verts: m.getTotalVertices(),
    submeshes: m.subMeshes?.length,
    thin: m._thinInstanceDataStorage?.instancesCount,
    isReady: m.isReady(true),
    matReady: m.material?.isReady(m),
  }));
  return { activeNames, f2 };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
