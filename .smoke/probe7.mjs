import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
await page.evaluate(() => {
  const ed = window.__editor;
  ed.camera.target.set(33, 0, -32);
  ed.camera.beta = 0.5; ed.camera.radius = 90;
});
await page.waitForTimeout(500);
await page.screenshot({ path: '.smoke/f2-before.png' });
// 实验1：重新生成 f2
await page.evaluate(() => { window.__editor.pops[1].regenerate(); });
await page.waitForTimeout(500);
await page.screenshot({ path: '.smoke/f2-regen.png' });
await browser.close();
