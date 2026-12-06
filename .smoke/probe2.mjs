import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const ed = window.__editor;
  return ed.pops.map((pop) => pop.meshes.map((m) => ({
    name: m.name,
    thin: m._thinInstanceDataStorage?.instancesCount,
    hasMat: !!m._thinInstanceDataStorage?.matrixData,
    enabled: m.isEnabled(),
    inFrustum: m.isInFrustum ? 'n/a' : 'n/a',
    bounding: m.getBoundingInfo ? m.getBoundingInfo().boundingSphere.centerWorld.asArray().map(v=>v.toFixed(1)) : null,
  })));
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
