import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const ed = window.__editor;
  const m = ed.pops[2].meshes[0];
  const bi = m.getBoundingInfo();
  return {
    pickable: m.isPickable,
    thinPick: m.thinInstanceEnablePicking,
    bMin: bi.boundingBox.minimumWorld.asArray().map((v) => +v.toFixed(1)),
    bMax: bi.boundingBox.maximumWorld.asArray().map((v) => +v.toFixed(1)),
    sphere: bi.boundingSphere.centerWorld.asArray().map((v) => +v.toFixed(1)).concat([+bi.boundingSphere.radiusWorld.toFixed(1)]),
    storageBB: m._thinInstanceDataStorage?.boundingBox ? {
      min: m._thinInstanceDataStorage.boundingBox.minimum.asArray().map((v) => +v.toFixed(1)),
      max: m._thinInstanceDataStorage.boundingBox.maximum.asArray().map((v) => +v.toFixed(1)),
    } : null,
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
